import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../core'
import { SETTINGS_ID, TIMER_ID } from '../db/repo'
import { TABLES, type Rows, type Subject, type Table, type Tag } from '../domain/types'
import type { Entry } from '../domain/stats'
import { replay, type CardView } from '../domain/srs'
type All = { [T in Table]: Rows[T][] }
function build(a: All) {
  const live = <T extends { deleted_at: string | null }>(x: T[]) => x.filter(r => !r.deleted_at)
  const subjects = live(a.subjects).sort((x, y) => x.sort - y.sort || (x.name < y.name ? -1 : 1)), all = subjects.filter(s => !s.archived)
  const subj = new Map(subjects.map(s => [s.id, s])), tags = live(a.tags).sort((x, y) => x.name.localeCompare(y.name, 'pt-BR')), tag = new Map(tags.map(t => [t.id, t]))
  const groups = live(a.tag_groups).sort((x, y) => x.sort - y.sort), settings = a.settings.find(s => s.id === SETTINGS_ID)!, timer = a.active_timer.find(t => t.id === TIMER_ID)!
  const join = <R extends { tag_id: string; deleted_at: string | null }>(rows: R[], key: keyof R) => {
    const m = new Map<string, string[]>()
    for (const r of live(rows)) if (tag.has(r.tag_id)) m.set(String(r[key]), [...(m.get(String(r[key])) ?? []), r.tag_id])
    return m
  }
  const st = join(a.session_tags, 'session_id'), ft = join(a.flashcard_tags, 'flashcard_id')
  const entries: Entry[] = live(a.study_sessions).filter(s => subj.has(s.subject_id)).map(s => ({ ...s, tags: st.get(s.id) ?? [] })).sort((x, y) => x.started_at < y.started_at ? 1 : -1)
  const rev = new Map<string, Rows['flashcard_reviews'][]>()
  for (const r of live(a.flashcard_reviews)) rev.get(r.flashcard_id)?.push(r) ?? rev.set(r.flashcard_id, [r])
  const cards: CardView[] = live(a.flashcards).filter(c => subj.has(c.subject_id) && !subj.get(c.subject_id)!.archived).map(card => ({ card, tags: ft.get(card.id) ?? [], state: replay(rev.get(card.id) ?? []) }))
  // Projeto = tabela exams; pesos em exam_subjects. O projeto escolhido define as matérias que aparecem.
  const exams = live(a.exams).sort((x, y) => x.name.localeCompare(y.name, 'pt-BR')), examIds = new Set(exams.map(e => e.id))
  const links = live(a.exam_subjects).filter(e => examIds.has(e.exam_id) && subj.has(e.subject_id) && !subj.get(e.subject_id)!.archived)
  const weights = new Map(links.filter(e => e.exam_id === settings.active_exam_id).map(e => [e.subject_id, e.weight]))
  const project = exams.find(e => e.id === settings.active_exam_id) ?? null
  /** Matérias do projeto escolhido. Sem projeto ou projeto vazio: todas. */
  const active = weights.size ? all.filter(s => weights.has(s.id)) : all
  const mocks = live(a.mock_exams).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : x.id < y.id ? -1 : 1), results = live(a.mock_exam_results)
  return { subjects, all, active, subj, tags, tag, groups, settings, timer, entries, cards, weights, links, project, exams, mocks, results, groupOf: (id: string) => tag.get(id)?.group_id }
}
export type Data = ReturnType<typeof build>
const Ctx = createContext<Data | null>(null)
export function DataProvider({ children }: { children: ReactNode }) {
  const all = useLiveQuery(async () => Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await db.rows(t).toArray()]))) as unknown as All, [])
  const data = useMemo(() => all && all.settings.length ? build(all) : null, [all])
  return data ? <Ctx.Provider value={data}>{children}</Ctx.Provider> : <main>Abrindo…</main>
}
export const useData = () => useContext(Ctx)!
export type { Subject, Tag }
