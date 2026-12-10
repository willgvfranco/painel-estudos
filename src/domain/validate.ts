import { TABLES, type AnyRow, type Table } from './types'
import { isDay } from './dates'
/** Single gate: local writes, imports and server data all pass these rules. */
type Check = (v: unknown) => boolean
const str =
  (max: number, min = 0): Check =>
  v =>
    typeof v === 'string' && v.length <= max && v.trim().length >= min
const uuid: Check = v => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
const int =
  (min: number, max = 1e12): Check =>
  v =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const bool: Check = v => typeof v === 'boolean'
const ts: Check = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !isNaN(Date.parse(v))
const opt =
  (c: Check): Check =>
  v =>
    v === null || c(v)
const num =
  (a: number, b: number): Check =>
  v =>
    typeof v === 'number' && v >= a && v <= b
const one =
  (...o: unknown[]): Check =>
  v =>
    o.includes(v)

export const SHAPE: Record<Table, Record<string, Check>> = {
  subjects: {
    name: str(60, 1),
    color: v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
    archived: bool,
    sort: int(0),
  },
  exams: { name: str(80, 1), board: str(60), exam_date: opt(isDay) },
  exam_subjects: { exam_id: uuid, subject_id: uuid, weight: int(1, 1000) },
  tag_groups: { name: str(40, 1), sort: int(0) },
  tags: { group_id: uuid, name: str(40, 1), archived: bool },
  study_sessions: {
    subject_id: uuid,
    started_at: ts,
    study_day: isDay,
    duration_ms: int(0),
    questions: int(0, 1e6),
    correct: int(0, 1e6),
    note: str(2000),
  },
  session_tags: { session_id: uuid, tag_id: uuid },
  mock_exams: { exam_id: opt(uuid), date: isDay, name: str(80, 1), board: str(60), duration_min: int(0, 10000) },
  mock_exam_results: { mock_exam_id: uuid, subject_id: uuid, questions: int(0, 1e6), correct: int(0, 1e6) },
  flashcards: { subject_id: uuid, front: str(4000, 1), back: str(8000, 1), initial_level: int(0, 2) },
  flashcard_tags: { flashcard_id: uuid, tag_id: uuid },
  flashcard_reviews: {
    flashcard_id: uuid,
    rating: one(1, 3, 4),
    reviewed_at: ts,
    kind: one('fsrs', 'repeat', 'free'),
    retention: num(0.7, 0.99),
  },
  active_timer: {
    session_id: uuid,
    subject_id: opt(uuid),
    running_since: opt(ts),
    accumulated_ms: int(0),
    started_at: opt(ts),
  },
  settings: {
    active_exam_id: opt(uuid),
    daily_goal_min: int(0, 1440),
    pomodoro_min: int(0, 240),
    retention: num(0.7, 0.99),
  },
}
const BASE: Record<string, Check> = { id: uuid, updated_at: ts, deleted_at: opt(ts), device_id: str(60, 1) }
export const FIELDS = (t: Table) => [...Object.keys(BASE), ...Object.keys(SHAPE[t])]

export function problem(table: Table, row: AnyRow): string | null {
  for (const [k, c] of Object.entries({ ...BASE, ...SHAPE[table] })) if (!c(row[k])) return `Invalid ${table}.${k}`
  if ('correct' in row && (row.correct as number) > (row.questions as number))
    return 'Correct answers cannot exceed questions.'
  if (table === 'study_sessions' && !row.deleted_at && !row.duration_ms && !row.questions)
    return 'Enter time or questions.'
  return null
}
/** Known fields only: nothing unexpected from a file reaches the database. */
export const clean = (t: Table, row: Record<string, unknown>) =>
  Object.fromEntries(FIELDS(t).map(k => [k, row[k]])) as AnyRow

const REFS: Partial<Record<Table, [string, Table][]>> = {
  exam_subjects: [
    ['exam_id', 'exams'],
    ['subject_id', 'subjects'],
  ],
  tags: [['group_id', 'tag_groups']],
  study_sessions: [['subject_id', 'subjects']],
  session_tags: [
    ['session_id', 'study_sessions'],
    ['tag_id', 'tags'],
  ],
  mock_exams: [['exam_id', 'exams']],
  mock_exam_results: [
    ['mock_exam_id', 'mock_exams'],
    ['subject_id', 'subjects'],
  ],
  flashcards: [['subject_id', 'subjects']],
  flashcard_tags: [
    ['flashcard_id', 'flashcards'],
    ['tag_id', 'tags'],
  ],
  flashcard_reviews: [['flashcard_id', 'flashcards']],
  active_timer: [['subject_id', 'subjects']],
  settings: [['active_exam_id', 'exams']],
}
export type Dump = { app: 'painel-estudos'; version: 1; exported_at: string; tables: Record<Table, AnyRow[]> }
export function checkDump(raw: unknown): Dump {
  const d = raw as Dump
  if (!d || d.app !== 'painel-estudos' || d.version !== 1 || typeof d.tables !== 'object' || !d.tables)
    throw Error('This file is not a backup from this app.')
  const out = {} as Record<Table, AnyRow[]>,
    ids = {} as Record<Table, Set<string>>
  for (const t of TABLES) {
    const list = d.tables[t] ?? []
    if (!Array.isArray(list)) throw Error(`Invalid table ${t} in the backup.`)
    if (list.some(r => !r || typeof r !== 'object' || Array.isArray(r)))
      throw Error(`Backup has an error: invalid item in ${t}.`)
    out[t] = list.map(r => clean(t, r as AnyRow))
    for (const r of out[t]) {
      const p = problem(t, r)
      if (p) throw Error('Backup has an error: ' + p)
    }
    ids[t] = new Set(out[t].map(r => r.id))
    if (ids[t].size !== out[t].length) throw Error(`Backup has duplicate items in ${t}.`)
  }
  for (const t of TABLES)
    for (const [k, ref] of REFS[t] ?? [])
      for (const r of out[t])
        if (r[k] !== null && !ids[ref].has(r[k] as string))
          throw Error(`Incomplete backup: ${t} points to a missing item in ${ref}.`)
  return {
    app: 'painel-estudos',
    version: 1,
    exported_at: typeof d.exported_at === 'string' ? d.exported_at.slice(0, 40) : '',
    tables: out,
  }
}
