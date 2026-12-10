import type { Session } from './types'
import { addDays, addMonths, daysBetween, diffDays, monday, monthOf, monthName, short } from './dates'

/** A session with its tag ids joined in. Every calculation works on this. */
export type Entry = Session & { tags: string[] }
export const sum = <T>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + f(x), 0)
export interface Totals {
  ms: number
  days: number
  perDay: number
  q: number
  correct: number
  acc: number | null
  n: number
}
export function totals(a: Entry[]): Totals {
  const ms = sum(a, x => x.duration_ms),
    q = sum(a, x => x.questions),
    correct = sum(a, x => x.correct)
  const days = new Set(a.filter(x => x.duration_ms > 0).map(x => x.study_day)).size
  return { ms, days, perDay: days ? ms / days : 0, q, correct, acc: q ? correct / q : null, n: a.length }
}
export const inRange = (a: Entry[], from: string, to: string) => a.filter(x => x.study_day >= from && x.study_day <= to)
/** Consecutive days with study time. If today is still empty, counts up to yesterday. */
export function streak(a: Entry[], day: string) {
  const has = new Set(a.filter(e => e.duration_ms > 0).map(e => e.study_day))
  let d = has.has(day) ? day : addDays(day, -1),
    n = 0
  while (has.has(d)) {
    n++
    d = addDays(d, -1)
  }
  return n
}

/** Latest session with a note, per subject: "where I stopped" for the next pick-up. */
export function lastNotes(a: Entry[]) {
  const m = new Map<string, Entry>()
  for (const x of a) {
    if (!x.note.trim()) continue
    const old = m.get(x.subject_id)
    if (!old || x.started_at > old.started_at) m.set(x.subject_id, x)
  }
  return m
}

export interface Balance {
  subject_id: string
  weight: number
  goal: number
  real: number
  late: boolean
  t: Totals
}
/** Target share (by weight) vs. real share of time. Only subjects in the project count. */
export function balance(a: Entry[], weights: Map<string, number>): Balance[] {
  const W = sum([...weights.values()], x => x)
  const T = sum(
    a.filter(x => weights.has(x.subject_id)),
    x => x.duration_ms,
  )
  const ids = new Set([...weights.keys(), ...a.map(x => x.subject_id)])
  return [...ids].map(id => {
    const weight = weights.get(id) ?? 0,
      t = totals(a.filter(x => x.subject_id === id))
    const goal = W ? weight / W : 0,
      real = T && weight ? t.ms / T : 0
    return { subject_id: id, weight, goal, real, t, late: T > 0 && weight > 0 && goal - real > 0.05 + 1e-9 }
  })
}

export interface Filter {
  subjects: Set<string>
  tags: Set<string>
  mode: 'any' | 'all'
  onlyQuestions: boolean
}
export const noFilter = (): Filter => ({ subjects: new Set(), tags: new Set(), mode: 'any', onlyQuestions: false })
/** AND across tag groups; ANY or ALL inside the same group. */
export function matches(x: Entry, f: Filter, groupOf: (tag: string) => string | undefined) {
  if (f.subjects.size && !f.subjects.has(x.subject_id)) return false
  if (f.onlyQuestions && !x.questions) return false
  const by = new Map<string, string[]>()
  for (const t of f.tags) {
    const g = groupOf(t) ?? ''
    by.set(g, [...(by.get(g) ?? []), t])
  }
  for (const ids of by.values()) {
    const ok = f.mode === 'all' ? ids.every(t => x.tags.includes(t)) : ids.some(t => x.tags.includes(t))
    if (!ok) return false
  }
  return true
}

/** subject | week | month | subject+<group> | <group> */
export function groupKeys(x: Entry, by: string, groupOf: (tag: string) => string | undefined): string[] {
  if (by === 'subject') return ['s:' + x.subject_id]
  if (by === 'week') return ['w:' + monday(x.study_day)]
  if (by === 'month') return ['m:' + monthOf(x.study_day)]
  const plus = by.startsWith('subject+'),
    g = plus ? by.slice(8) : by
  const tags = x.tags.filter(t => groupOf(t) === g)
  return (tags.length ? tags : ['']).map(t => (plus ? `s:${x.subject_id}|t:${t}` : 't:' + t))
}
export function groupBy(a: Entry[], by: string, groupOf: (tag: string) => string | undefined) {
  const m = new Map<string, Entry[]>()
  for (const x of a)
    for (const k of groupKeys(x, by, groupOf)) {
      const list = m.get(k)
      if (list) list.push(x)
      else m.set(k, [x])
    }
  return m
}
export const prevRange = (from: string, to: string) => {
  const n = diffDays(from, to) + 1
  return { from: addDays(from, -n), to: addDays(from, -1) }
}
/** Accuracy difference in percentage points, summing questions. */
export const accDelta = (a: Totals, b: Totals) =>
  a.acc === null || b.acc === null ? null : Math.round((a.acc - b.acc) * 100)

export type Metric = 'acc' | 'h' | 'q'
export const metricOf = (t: Totals, m: Metric): number | null => (m === 'h' ? t.ms / 3600_000 : m === 'q' ? t.q : t.acc)
export function series(a: Entry[], from: string, to: string, m: Metric) {
  const n = diffDays(from, to) + 1,
    unit = n <= 14 ? 'day' : n <= 150 ? 'week' : 'month'
  const keyOf = (d: string) => (unit === 'day' ? d : unit === 'week' ? monday(d) : monthOf(d))
  const map = new Map<string, Entry[]>()
  if (unit === 'month') for (let k = monthOf(from); k <= monthOf(to); k = addMonths(k, 1)) map.set(k, [])
  else for (const d of daysBetween(from, to)) if (!map.has(keyOf(d))) map.set(keyOf(d), [])
  for (const x of a) map.get(keyOf(x.study_day))?.push(x)
  return {
    unit,
    points: [...map].map(([k, v]) => ({
      key: k,
      label: unit === 'month' ? monthName(k) : short(k),
      value: metricOf(totals(v), m),
    })),
  }
}
export const hm = (ms: number) => {
  const m = Math.round(ms / 60000)
  return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0')
}
export const pct = (x: number | null) => (x === null || !isFinite(x) ? '–' : Math.round(x * 100) + '%')
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':')
}
