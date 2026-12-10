import Dexie, { type Table as DexieTable } from 'dexie'
import { TABLES, type AnyRow, type Table } from '../domain/types'
/** Outbox: rows that still need to reach the server. */
export interface Pending {
  key: string
  table: Table
  id: string
  error: string | null
}
export interface Meta {
  key: string
  value: unknown
}
/** Time from a timer that lost a sync conflict. Stays on this device only. */
export interface TimerDraft {
  id: string
  subject_id: string | null
  started_at: string
  ms: number
}
export class DB extends Dexie {
  outbox!: DexieTable<Pending, string>
  meta!: DexieTable<Meta, string>
  drafts!: DexieTable<TimerDraft, string>
  constructor(name = 'painel-estudos') {
    super(name)
    // Schema change? Add this.version(2)... and never edit version 1. The DB name stays for existing installs.
    this.version(1).stores({
      ...Object.fromEntries(TABLES.map(t => [t, t === 'study_sessions' ? 'id, study_day' : 'id'])),
      outbox: 'key, table',
      meta: 'key',
      drafts: 'id',
    })
  }
  rows(t: Table) {
    return this.table(t) as DexieTable<AnyRow, string>
  }
  async get<T>(key: string): Promise<T | undefined> {
    return (await this.meta.get(key))?.value as T | undefined
  }
  async set(key: string, value: unknown) {
    await this.meta.put({ key, value })
  }
  /** Every write uses this: the row and its outbox entry land together or not at all. */
  atomic<T>(fn: () => Promise<T>) {
    return this.transaction('rw', this.tables, fn)
  }
}
