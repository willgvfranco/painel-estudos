import { DB } from './db/db'
import { Repo } from './db/repo'
/** One database and one repository for the whole app. */
export const db = new DB()
export const repo = new Repo(db)
/** What the Windows tray shows about the timer. */
export interface TrayState {
  subject: string
  running_since: string | null
  accumulated_ms: number
}
export interface Desktop {
  saveBackup(json: string): Promise<string>
  openBackups(): Promise<void>
  trayState?(s: TrayState): void
  onTrayToggle?(cb: () => void): void
}
declare global {
  interface Window {
    desktop?: Desktop
  }
}
