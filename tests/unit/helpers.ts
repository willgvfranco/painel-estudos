import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { DB } from '../../src/db/db'
import { Repo } from '../../src/db/repo'
import type { Remote } from '../../src/sync/engine'
let n = 0
export class Clock { constructor(public t = Date.parse('2026-11-10T15:00:00.000Z')) {} now = () => this.t; add(ms: number) { this.t += ms } }
export async function device(clock = new Clock()) { const db = new DB('t' + n++), repo = new Repo(db, clock.now); await repo.init(); return { db, repo, clock } }
export const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222'
/** Postgres de verdade (em WebAssembly) com o mínimo do Supabase. */
export async function postgres() {
  const pg = new PGlite()
  await pg.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${U1}'),('${U2}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$; grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`)
  await pg.exec(readFileSync('supabase/migrations/001_inicial.sql', 'utf8'))
  return pg
}
export const as = <T>(pg: PGlite, uid: string | null, sql: string, args: unknown[] = []) => pg.transaction(async tx => {
  await tx.query(`select set_config('request.uid', $1, true)`, [uid ?? ''])
  await tx.exec('set local role ' + (uid ? 'authenticated' : 'anon'))
  return (await tx.query<T>(sql, args)).rows
})
export class PgRemote implements Remote {
  online = true; calls = 0; beforePush?: () => Promise<void>; loseReply = false
  constructor(private pg: PGlite, public uid: string) {}
  async userId() { return this.uid }
  private net() { this.calls++; if (!this.online) throw Error('fetch failed') }
  async pull(since: number, limit: number) { this.net(); return (await as<{ r: never }>(this.pg, this.uid, 'select sync_pull($1,$2) r', [since, limit]))[0]!.r }
  async push(changes: unknown[]) {
    this.net(); const b = this.beforePush; this.beforePush = undefined; await b?.()
    const r = (await as<{ r: never }>(this.pg, this.uid, 'select sync_push($1::jsonb) r', [JSON.stringify(changes)]))[0]!.r
    if (this.loseReply) { this.loseReply = false; throw Error('fetch failed') }
    return r
  }
}
