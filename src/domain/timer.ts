import type { ActiveTimer } from './types'
/** Cronômetro: só horários gravados, nunca um contador em memória. Funções puras. */
export type TimerState = Pick<ActiveTimer, 'session_id' | 'subject_id' | 'running_since' | 'accumulated_ms' | 'started_at'>
export const emptyTimer = (session_id: string, subject_id: string | null): TimerState =>
  ({ session_id, subject_id, running_since: null, accumulated_ms: 0, started_at: null })
export const elapsed = (t: TimerState, now: number) =>
  t.accumulated_ms + (t.running_since ? Math.max(0, now - Date.parse(t.running_since)) : 0)
export const play = (t: TimerState, now: number): TimerState => t.running_since ? t :
  { ...t, running_since: new Date(now).toISOString(), started_at: t.started_at ?? new Date(now).toISOString() }
export const pause = (t: TimerState, now: number): TimerState => ({ ...t, accumulated_ms: elapsed(t, now), running_since: null })
/** Quantos blocos de pomodoro já passaram. 0 minutos = desligado. */
export const blocks = (ms: number, min: number) => min > 0 ? Math.floor(ms / (min * 60000)) : 0
export const FORGOTTEN_MS = 3 * 3600_000
export const maybeForgotten = (t: TimerState, now: number) => !!t.running_since && now - Date.parse(t.running_since) > FORGOTTEN_MS
