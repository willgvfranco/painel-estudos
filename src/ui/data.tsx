import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../core'
import { SETTINGS_ID, TIMER_ID } from '../db/repo'
import { TABLES, type Rows, type Subject, type Table, type Tag } from '../domain/types'
import type { Entry } from '../domain/stats'
type All = { [T in Table]: Rows[T][] }
function build(a: All) {
  const live = <T extends { deleted_at: string | null }>(x: T[]) => x.filter(r => !r.deleted_at)
  const subjects = live(a.subjects).sort((x, y) => x.sort - y.sort || (x.name < y.name ? -1 : 1)),
    all = subjects.filter(s => !s.archived)
  const subj = new Map(subjects.map(s => [s.id, s])),
    tags = live(a.tags).sort((x, y) => x.name.localeCompare(y.name)),
    tag = new Map(tags.map(t => [t.id, t]))
  const groups = live(a.tag_groups).sort((x, y) => x.sort - y.sort),
    settings = a.settings.find(s => s.id === SETTINGS_ID)!,
    timer = a.active_timer.find(t => t.id === TIMER_ID)!
  const join = <R extends { tag_id: string; deleted_at: string | null }>(rows: R[], key: keyof R) => {
    const m = new Map<string, string[]>()
    for (const r of live(rows))
      if (tag.has(r.tag_id)) m.set(String(r[key]), [...(m.get(String(r[key])) ?? []), r.tag_id])
    return m
  }
  // Tags have no screen for now. Session tags are still read so editing a session keeps them.
  const st = join(a.session_tags, 'session_id')
  const entries: Entry[] = live(a.study_sessions)
    .filter(s => subj.has(s.subject_id))
    .map(s => ({ ...s, tags: st.get(s.id) ?? [] }))
    .sort((x, y) => (x.started_at < y.started_at ? 1 : -1))
  // Project = table `exams`; weights live in `exam_subjects`. The selected project decides which subjects show up.
  const exams = live(a.exams).sort((x, y) => x.name.localeCompare(y.name)),
    examIds = new Set(exams.map(e => e.id))
  const links = live(a.exam_subjects).filter(
    e => examIds.has(e.exam_id) && subj.has(e.subject_id) && !subj.get(e.subject_id)!.archived,
  )
  const weights = new Map(links.filter(e => e.exam_id === settings.active_exam_id).map(e => [e.subject_id, e.weight]))
  const project = exams.find(e => e.id === settings.active_exam_id) ?? null
  /** Subjects of the selected project. No project, or an empty one: all subjects. */
  const active = weights.size ? all.filter(s => weights.has(s.id)) : all
  const mocks = live(a.mock_exams).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.id < y.id ? -1 : 1)),
    results = live(a.mock_exam_results)
  return {
    subjects,
    all,
    active,
    subj,
    tags,
    tag,
    groups,
    settings,
    timer,
    entries,
    weights,
    links,
    project,
    exams,
    mocks,
    results,
    groupOf: (id: string) => tag.get(id)?.group_id,
  }
}
export type Data = ReturnType<typeof build>
const Ctx = createContext<Data | null>(null)
export function DataProvider({ children }: { children: ReactNode }) {
  const all = useLiveQuery(
    async () =>
      Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await db.rows(t).toArray()]))) as unknown as All,
    [],
  )
  const data = useMemo(() => (all && all.settings.length ? build(all) : null), [all])
  return data ? (
    <Ctx.Provider value={data}>{children}</Ctx.Provider>
  ) : (
    <main className="loading" role="status" aria-busy="true">
      <span className="spinner" aria-hidden="true" />
      Loading your data…
    </main>
  )
}
export const useData = () => useContext(Ctx)!
export type { Subject, Tag }
