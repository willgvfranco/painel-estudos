import { DB } from './db/db'
import { Repo } from './db/repo'
/** Um banco e um repositório para o app inteiro. */
export const db = new DB()
export const repo = new Repo(db)
/** O que a bandeja do Windows mostra do cronômetro. */
export interface TrayState { subject: string; running_since: string | null; accumulated_ms: number }
export interface Desktop {
  saveBackup(json: string): Promise<string>; openBackups(): Promise<void>
  trayState?(s: TrayState): void; onTrayToggle?(cb: () => void): void
}
declare global { interface Window { desktop?: Desktop } }
