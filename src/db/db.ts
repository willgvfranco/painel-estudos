import Dexie, { type Table as DexieTable } from 'dexie'
import { TABLES, type AnyRow, type Table } from '../domain/types'
/** Fila de envio. `rev` = updated_at que precisa chegar ao servidor. */
export interface Pending { key: string; table: Table; id: string; error: string | null }
export interface Meta { key: string; value: unknown }
/** Tempo salvo de um cronômetro que perdeu um conflito. Fica só neste aparelho. */
export interface TimerDraft { id: string; subject_id: string | null; started_at: string; ms: number }
export class DB extends Dexie {
  outbox!: DexieTable<Pending, string>
  meta!: DexieTable<Meta, string>
  drafts!: DexieTable<TimerDraft, string>
  constructor(name = 'painel-estudos') {
    super(name)
    // Mudou a estrutura? Acrescente this.version(2)... e nunca edite a versão 1.
    this.version(1).stores({
      ...Object.fromEntries(TABLES.map(t => [t, t === 'study_sessions' ? 'id, study_day' : 'id'])),
      outbox: 'key, table', meta: 'key', drafts: 'id',
    })
  }
  rows(t: Table) { return this.table(t) as DexieTable<AnyRow, string> }
  async get<T>(key: string): Promise<T | undefined> { return (await this.meta.get(key))?.value as T | undefined }
  async set(key: string, value: unknown) { await this.meta.put({ key, value }) }
  /** Toda gravação usa isto: dado e fila entram juntos ou não entra nada. */
  atomic<T>(fn: () => Promise<T>) { return this.transaction('rw', this.tables, fn) }
}
