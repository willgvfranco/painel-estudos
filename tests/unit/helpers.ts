import 'fake-indexeddb/auto'
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { DB } from '../../src/db/db'
import { COLORS, fixedId, Repo, SETTINGS_ID } from '../../src/db/repo'
import type { Table } from '../../src/domain/types'
import type { Remote } from '../../src/sync/engine'
let n = 0
export class Clock {
  constructor(public t = Date.parse('2026-11-10T15:00:00.000Z')) {}
  now = () => this.t
  add(ms: number) {
    this.t += ms
  }
}
/** Test world: 8 subjects in two projects and a few tags, with fixed ids so every device starts the same. */
export const DT = fixedId('subject', 'tax-law'),
  EC = fixedId('subject', 'economics'),
  EXAM = fixedId('exam', 'auditor'),
  EXAM2 = fixedId('exam', 'economist')
export const TOPIC_GROUP = fixedId('group', 'topic'),
  Q_TAG = fixedId('tag', 'type', 'questions'),
  T_TAG = fixedId('tag', 'type', 'theory')
const SUBJECTS: [string, string, number][] = [
  ['tax-law', 'Tax Law', 5],
  ['accounting', 'Accounting', 4],
  ['writing', 'Writing', 3],
  ['logic', 'Logic', 2],
  ['const-law', 'Constitutional Law', 2],
  ['admin-law', 'Administrative Law', 2],
  ['local-law', 'Local Law', 3],
  ['economics', 'Economics', 4],
]
export function fixture(): [Table, Record<string, unknown>][] {
  const rows: [Table, Record<string, unknown>][] = [
    ['exams', { id: EXAM, name: 'Tax Auditor', board: 'Board', exam_date: null }],
    ['exams', { id: EXAM2, name: 'Economist', board: 'Board', exam_date: null }],
    ['settings', { id: SETTINGS_ID, active_exam_id: EXAM, daily_goal_min: 360, pomodoro_min: 25, retention: 0.9 }],
  ]
  SUBJECTS.forEach(([key, name, weight], i) => {
    const id = fixedId('subject', key)
    rows.push(
      ['subjects', { id, name, color: COLORS[i], archived: false, sort: i }],
      ['exam_subjects', { id: fixedId('es', EXAM, id), exam_id: EXAM, subject_id: id, weight }],
      ['exam_subjects', { id: fixedId('es', EXAM2, id), exam_id: EXAM2, subject_id: id, weight: 1 }],
    )
  })
  rows.push(
    ['tag_groups', { id: fixedId('group', 'type'), name: 'Type', sort: 0 }],
    ['tag_groups', { id: TOPIC_GROUP, name: 'Topic', sort: 1 }],
    ['tags', { id: Q_TAG, group_id: fixedId('group', 'type'), name: 'Questions', archived: false }],
    ['tags', { id: T_TAG, group_id: fixedId('group', 'type'), name: 'Theory', archived: false }],
  )
  return rows
}
export async function device(clock = new Clock(), empty = false) {
  const db = new DB('t' + n++),
    repo = new Repo(db, clock.now)
  if (!empty) await repo.seed(fixture())
  await repo.init()
  return { db, repo, clock }
}
export const U1 = '11111111-1111-4111-8111-111111111111',
  U2 = '22222222-2222-4222-8222-222222222222'
/** Real Postgres (WebAssembly) with the minimum of Supabase. */
export async function postgres() {
  const pg = new PGlite()
  await pg.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${U1}'),('${U2}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$; grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`)
  for (const f of readdirSync('supabase/migrations')
    .filter(f => f.endsWith('.sql'))
    .sort())
    await pg.exec(readFileSync('supabase/migrations/' + f, 'utf8'))
  return pg
}
export const as = <T>(pg: PGlite, uid: string | null, sql: string, args: unknown[] = []) =>
  pg.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid ?? ''])
    await tx.exec('set local role ' + (uid ? 'authenticated' : 'anon'))
    return (await tx.query<T>(sql, args)).rows
  })
export class PgRemote implements Remote {
  online = true
  calls = 0
  beforePush?: () => Promise<void>
  loseReply = false
  constructor(
    private pg: PGlite,
    public uid: string,
  ) {}
  async userId() {
    return this.uid
  }
  private net() {
    this.calls++
    if (!this.online) throw Error('fetch failed')
  }
  async pull(since: number, limit: number) {
    this.net()
    return (await as<{ r: never }>(this.pg, this.uid, 'select sync_pull($1,$2) r', [since, limit]))[0]!.r
  }
  async push(changes: unknown[]) {
    this.net()
    const b = this.beforePush
    this.beforePush = undefined
    await b?.()
    const r = (
      await as<{ r: never }>(this.pg, this.uid, 'select sync_push($1::jsonb) r', [JSON.stringify(changes)])
    )[0]!.r
    if (this.loseReply) {
      this.loseReply = false
      throw Error('fetch failed')
    }
    return r
  }
}
