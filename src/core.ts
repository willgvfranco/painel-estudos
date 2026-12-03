import { DB } from './db/db'
import { Repo } from './db/repo'
/** Um banco e um repositório para o app inteiro. */
export const db = new DB()
export const repo = new Repo(db)
export interface Desktop { saveBackup(json: string): Promise<string>; openBackups(): Promise<void> }
declare global { interface Window { desktop?: Desktop } }
