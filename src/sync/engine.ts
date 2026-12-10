import type { DB } from '../db/db'
import { TABLES, type AnyRow, type Table } from '../domain/types'
import { clean, problem } from '../domain/validate'
import { elapsed, type TimerState } from '../domain/timer'

export interface Change {
  table: Table
  row: AnyRow
}
export interface Pulled extends Change {
  rev: number
}
export interface PushResult {
  table: Table
  id: string
  status: 'ok' | 'stale' | 'error'
  row?: AnyRow
  message?: string
}
/** The engine does not know about Supabase. Another backend = another implementation of this. */
export interface Remote {
  userId(): Promise<string | null>
  pull(since: number, limit: number): Promise<Pulled[]>
  push(changes: Change[]): Promise<PushResult[]>
}
export interface SyncReport {
  sent: number
  received: number
  failed: number
}

/** true if `a` beats `b`: newer wins; ties broken by device id. */
export const wins = (a: AnyRow, b: AnyRow) =>
  a.updated_at !== b.updated_at ? a.updated_at > b.updated_at : a.device_id > b.device_id
const TS = ['updated_at', 'deleted_at', 'started_at', 'running_since', 'reviewed_at']
/** Postgres returns timestamps in another format; normalize everything to ISO with Z. */
export function normalize(table: Table, r: Record<string, unknown>) {
  // Never trust the server's table name or row shape: an unknown table would skip validation.
  if (!TABLES.includes(table) || !r || typeof r !== 'object' || Array.isArray(r))
    throw Error('Server sent invalid data.')
  const row = clean(table, r) as Record<string, unknown>
  for (const k of TS)
    if (typeof row[k] === 'string' && !isNaN(Date.parse(row[k] as string)))
      row[k] = new Date(row[k] as string).toISOString()
  const p = problem(table, row as AnyRow)
  if (p) throw Error('Server sent invalid data: ' + p)
  return row as AnyRow
}

const PAGE = 500,
  BATCH = 200
export class Sync {
  private running: Promise<SyncReport> | null = null
  constructor(
    private db: DB,
    private remote: Remote,
    private now: () => number = Date.now,
  ) {}
  run() {
    return (this.running ??= this.once().finally(() => {
      this.running = null
    }))
  }

  private async once(): Promise<SyncReport> {
    const user = await this.remote.userId()
    if (!user) throw Error('Sign in to sync.')
    const owner = await this.db.get<string>('owner')
    if (owner && owner !== user)
      throw Error('This data belongs to another account. Sign out and use the right account.')
    const r = { sent: 0, received: 0, failed: 0 }
    r.received += await this.pull()
    if (!owner) await this.db.set('owner', user)
    Object.assign(r, await this.push())
    r.received += await this.pull()
    return r
  }

  private async pull() {
    let n = 0
    for (;;) {
      const since = (await this.db.get<number>('cursor')) ?? 0
      const list = await this.remote.pull(since, PAGE)
      if (!Array.isArray(list) || list.some(x => !x || !Number.isSafeInteger(x.rev) || x.rev < 0))
        throw Error('Server sent invalid data.')
      if (!list.length) return n
      const rows = list.map(x => ({ table: x.table, row: normalize(x.table, x.row) }))
      await this.db.atomic(async () => {
        for (const c of rows) await this.apply(c)
        await this.db.set('cursor', Math.max(...list.map(x => x.rev)))
      })
      n += list.length
      if (list.length < PAGE) return n
    }
  }

  /** The server wins, unless there is a newer local change not sent yet. */
  private async apply({ table, row }: Change) {
    const key = table + ':' + row.id,
      mine = await this.db.rows(table).get(row.id),
      pending = await this.db.outbox.get(key)
    const keepMine = !!(mine && pending && wins(mine, row))
    if (table === 'active_timer' && mine && pending) await this.keepLoser(keepMine ? row : mine, keepMine ? mine : row)
    if (keepMine) return
    await this.db.rows(table).put(row)
    if (pending) await this.db.outbox.delete(key)
  }
  /** Two devices timed offline: the losing timer becomes a draft instead of vanishing. */
  private async keepLoser(loser: AnyRow, winner: AnyRow) {
    const t = loser as unknown as TimerState,
      ms = elapsed(t, this.now())
    if (!t.started_at || ms < 1000 || t.session_id === (winner as unknown as TimerState).session_id) return
    if (await this.db.rows('study_sessions').get(t.session_id)) return
    await this.db.drafts.put({ id: t.session_id, subject_id: t.subject_id, started_at: t.started_at, ms })
  }

  private async push() {
    let sent = 0,
      failed = 0
    const all = await this.db.outbox.toArray()
    all.sort((a, b) => TABLES.indexOf(a.table) - TABLES.indexOf(b.table))
    for (let i = 0; i < all.length; i += BATCH) {
      const batch: Change[] = []
      for (const p of all.slice(i, i + BATCH)) {
        const row = await this.db.rows(p.table).get(p.id)
        if (row) batch.push({ table: p.table, row })
        else await this.db.outbox.delete(p.key)
      }
      if (!batch.length) continue
      const results = await this.remote.push(batch)
      await this.db.atomic(async () => {
        for (const c of batch) {
          const r = results.find(x => x.table === c.table && x.id === c.row.id),
            key = c.table + ':' + c.row.id
          if (!r || r.status === 'error') {
            failed++
            if (await this.db.outbox.get(key))
              await this.db.outbox.update(key, { error: r?.message ?? 'No reply from the server' })
            continue
          }
          if (r.status === 'stale' && r.row) {
            await this.apply({ table: c.table, row: normalize(c.table, r.row) })
            continue
          }
          // Only clear it if nobody touched the row while it was in flight.
          const now = await this.db.rows(c.table).get(c.row.id)
          if (now?.updated_at === c.row.updated_at) {
            await this.db.outbox.delete(key)
          }
          sent++
        }
      })
    }
    return { sent, failed }
  }
}
