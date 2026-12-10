import type { DB } from './db'
import type { Repo } from './repo'
import { newId, TIMER_ID } from './repo'
import { TABLES, type AnyRow, type Table, type Draft } from '../domain/types'
import { checkDump, type Dump } from '../domain/validate'
import { elapsed } from '../domain/timer'
import type { Rows } from '../domain/types'
import { isDay } from '../domain/dates'

export async function dump(db: DB): Promise<Dump> {
  return db.transaction('r', db.tables, async () => {
    const tables = {} as Record<Table, AnyRow[]>
    for (const t of TABLES) tables[t] = await db.rows(t).toArray()
    return { app: 'painel-estudos', version: 1, exported_at: new Date().toISOString(), tables }
  })
}
export const countDump = (d: Dump) => ({
  sessions: d.tables.study_sessions.filter(x => !x.deleted_at).length,
  subjects: d.tables.subjects.filter(x => !x.deleted_at).length,
  mocks: d.tables.mock_exams.filter(x => !x.deleted_at).length,
  cards: d.tables.flashcards.filter(x => !x.deleted_at).length,
})
/** Restores the file's items. Items that only exist here stay. All or nothing. */
export async function restore(repo: Repo, raw: unknown) {
  const d = checkDump(raw)
  await repo.db.atomic(async () => {
    const t = await repo.timer(),
      busy = elapsed(t, repo.now()) > 0
    for (const table of TABLES)
      for (const r of d.tables[table]) {
        if (table === 'active_timer' && (busy || r.id !== TIMER_ID)) continue
        const old = await repo.db.rows(table).get(r.id)
        if (
          old &&
          JSON.stringify({ ...old, updated_at: 0, device_id: 0 }) ===
            JSON.stringify({ ...r, updated_at: 0, device_id: 0 })
        )
          continue
        await repo.put(table, r as unknown as Draft<typeof table>)
      }
  })
  return countDump(d)
}

// ---- CSV (sessions only)
const cell = (v: unknown) => {
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}
const HEAD = ['day', 'subject', 'minutes', 'questions', 'correct', 'note'],
  OLD_HEAD = ['dia', 'materia', 'minutos', 'questoes', 'acertos', 'nota']
export async function toCsv(db: DB) {
  const subj = new Map((await db.rows('subjects').toArray()).map(s => [s.id, s.name as string]))
  const rows = ((await db.rows('study_sessions').toArray()) as unknown as Rows['study_sessions'][])
    .filter(s => !s.deleted_at)
    .sort((a, b) => (a.started_at < b.started_at ? -1 : 1))
  return (
    '﻿' +
    [
      HEAD.join(';'),
      ...rows.map(s =>
        [
          s.study_day,
          subj.get(s.subject_id) ?? '',
          Math.round(s.duration_ms / 6000) / 10,
          s.questions,
          s.correct,
          s.note,
        ]
          .map(cell)
          .join(';'),
      ),
    ].join('\r\n')
  )
}
export function parseCsv(text: string): string[][] {
  const out: string[][] = []
  let row: string[] = [],
    c = '',
    q = false
  const s = text.replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          c += '"'
          i++
        } else q = false
      } else c += ch
    } else if (ch === '"') q = true
    else if (ch === ';') {
      row.push(c)
      c = ''
    } else if (ch === '\n') {
      row.push(c)
      out.push(row)
      row = []
      c = ''
    } else if (ch !== '\r') c += ch
  }
  if (c || row.length) {
    row.push(c)
    out.push(row)
  }
  return out.filter(r => r.some(x => x.trim()))
}
/** Adds sessions from a CSV. Creates missing subjects. Importing the same file twice does not duplicate rows. */
export async function importCsv(repo: Repo, text: string) {
  const [head, ...lines] = parseCsv(text)
  const h = head?.map(x => x.trim().toLowerCase()).join()
  if (h !== HEAD.join() && h !== OLD_HEAD.join()) throw Error('The CSV needs these columns: ' + HEAD.join(';'))
  const parsed = lines.map((l, i) => {
    const un = (x = '') => x.replace(/^'(?=[=+\-@])/, ''),
      [day = '', name = '', min = '', q = '', c = '', note = ''] = l
    const r = {
      day: day.trim(),
      name: un(name).trim(),
      ms: Math.round(Number(min.replace(',', '.')) * 60000),
      q: Number(q),
      c: Number(c),
      note: un(note),
    }
    if (
      !isDay(r.day) ||
      !r.name ||
      !(r.ms >= 0) ||
      !Number.isInteger(r.q) ||
      !Number.isInteger(r.c) ||
      r.q < 0 ||
      r.c < 0 ||
      r.c > r.q ||
      (!r.ms && !r.q)
    )
      throw Error('CSV error on line ' + (i + 2) + '.')
    return r
  })
  let added = 0
  await repo.db.atomic(async () => {
    const subj = new Map(
      (await repo.db.rows('subjects').toArray())
        .filter(s => !s.deleted_at)
        .map(s => [(s.name as string).toLocaleLowerCase(), s.id]),
    )
    const key = (a: unknown[]) => a.join('|'),
      have = new Map<string, number>()
    for (const s of (await repo.db.rows('study_sessions').toArray()) as unknown as Rows['study_sessions'][])
      if (!s.deleted_at) {
        const k = key([s.study_day, s.subject_id, Math.round(s.duration_ms / 6000), s.questions, s.correct, s.note])
        have.set(k, (have.get(k) ?? 0) + 1)
      }
    for (const r of parsed) {
      let id = subj.get(r.name.toLocaleLowerCase())
      if (!id) {
        id = (await repo.addSubject(r.name)).id
        subj.set(r.name.toLocaleLowerCase(), id)
      }
      const k = key([r.day, id, Math.round(r.ms / 6000), r.q, r.c, r.note]),
        n = have.get(k) ?? 0
      if (n > 0) {
        have.set(k, n - 1)
        continue
      }
      await repo.saveSession(
        {
          id: newId(),
          subject_id: id,
          study_day: r.day,
          duration_ms: r.ms,
          questions: r.q,
          correct: r.c,
          note: r.note,
        },
        [],
      )
      added++
    }
  })
  return added
}
