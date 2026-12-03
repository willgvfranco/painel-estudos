import { createEmptyCard, fsrs, FSRS6_DEFAULT_DECAY, type Card, type Grade } from 'ts-fsrs'
import type { Flashcard, Rating, Review } from './types'
import { addDays, dayOf, diffDays } from './dates'
/** Único arquivo que conhece o algoritmo. Para trocar, mude só aqui. */
const engines = new Map<number, ReturnType<typeof fsrs>>()
const engine = (r: number) => {
  let e = engines.get(r)
  if (!e) engines.set(r, e = fsrs({ request_retention: r, enable_fuzz: false, enable_short_term: false }))
  return e
}
/** Difícil sempre volta amanhã. */
const interval = (rating: Rating, days: number) => rating === 1 ? 1 : Math.max(1, days)
export interface CardState { card: Card | null; due: string | null; last: Rating | null; hist: Rating[] }
/** A data sai do histórico; assim revisões feitas em dois aparelhos se somam. */
export function replay(reviews: Review[]): CardState {
  const list = reviews.filter(r => !r.deleted_at && r.kind === 'fsrs')
    .sort((a, b) => a.reviewed_at < b.reviewed_at ? -1 : a.reviewed_at > b.reviewed_at ? 1 : a.id < b.id ? -1 : 1)
  let card: Card | null = null
  for (const r of list) {
    const at = new Date(r.reviewed_at)
    card = engine(r.retention).next(card ?? createEmptyCard(at), at, r.rating as unknown as Grade).card
  }
  const last = list.at(-1)
  return { card, last: last?.rating ?? null, hist: list.map(r => r.rating), due: card && last ? addDays(dayOf(last.reviewed_at), interval(last.rating, card.scheduled_days)) : null }
}
export function preview(s: CardState, rating: Rating, retention: number, now: Date) {
  return interval(rating, engine(retention).next(s.card ?? createEmptyCard(now), now, rating as unknown as Grade).card.scheduled_days)
}
/** Chance estimada de lembrar agora (curva do FSRS-6). Card novo fica por último. */
const DECAY = Math.abs(FSRS6_DEFAULT_DECAY), FACTOR = Math.pow(0.9, -1 / DECAY) - 1
export const recall = (s: CardState, now: Date) => {
  if (!s.card?.last_review) return 1
  const days = Math.max(0, (now.getTime() - new Date(s.card.last_review).getTime()) / 864e5)
  return Math.pow(1 + FACTOR * days / s.card.stability, -DECAY)
}
export const dueIn = (s: CardState, day: string) => s.due === null ? 0 : Math.max(0, diffDays(day, s.due))

export type Pick = 'due' | 'new' | 'hard' | 'all'
export interface CardView { card: Flashcard; tags: string[]; state: CardState }
export interface CardFilter { subjects: Set<string>; tags: Set<string>; mode: 'any' | 'all'; pick: Pick }
export function selectCards(all: CardView[], f: CardFilter, day: string) {
  return all.filter(v => (!f.subjects.size || f.subjects.has(v.card.subject_id)) &&
    (!f.tags.size || (f.mode === 'all' ? [...f.tags].every(t => v.tags.includes(t)) : [...f.tags].some(t => v.tags.includes(t)))) &&
    (f.pick === 'all' || (f.pick === 'due' ? dueIn(v.state, day) === 0 : f.pick === 'new' ? !v.state.card : v.state.last === 1)))
}
/** Primeiro o que está mais perto de ser esquecido; novos no fim, difíceis antes. */
export function smartOrder(a: CardView[], now: Date) {
  return [...a].sort((x, y) => recall(x.state, now) - recall(y.state, now) || x.card.initial_level - y.card.initial_level || (x.card.id < y.card.id ? -1 : 1))
}
export function shuffle<T>(a: T[], rnd = Math.random) {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[r[i], r[j]] = [r[j]!, r[i]!] }
  return r
}
export function parseBulk(text: string) {
  const ok: { front: string; back: string }[] = [], bad: number[] = []
  text.split(/\r?\n/).forEach((l, i) => {
    if (!l.trim()) return
    const p = l.indexOf(';'), front = l.slice(0, p).trim(), back = l.slice(p + 1).trim()
    if (p < 0 || !front || !back) bad.push(i + 1); else ok.push({ front, back })
  })
  return { ok, bad }
}
