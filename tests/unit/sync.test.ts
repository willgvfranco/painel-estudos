import { beforeEach, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, Clock, device, DT, EC, EXAM, PgRemote, postgres, T_TAG, U1, U2 } from './helpers'
import { normalize, Sync } from '../../src/sync/engine'
import { newId } from '../../src/db/repo'
import { TABLES } from '../../src/domain/types'
import { dump } from '../../src/db/backup'
let pg: PGlite, clock: Clock
beforeEach(async () => {
  pg = await postgres()
  clock = new Clock()
}, 60000)
async function client(uid = U1) {
  const d = await device(clock),
    remote = new PgRemote(pg, uid)
  return { ...d, remote, sync: new Sync(d.db, remote, clock.now) }
}
type C = Awaited<ReturnType<typeof client>>
const state = async (c: C) => {
  const d = await dump(c.db)
  return TABLES.map(t => [t, d.tables[t].sort((a, b) => (a.id < b.id ? -1 : 1))])
}
const same = async (a: C, b: C) => expect(await state(a)).toEqual(await state(b))
const add = (c: C, min = 10) =>
  c.repo.saveSession(
    {
      id: newId(),
      subject_id: DT,
      study_day: '2026-11-10',
      duration_ms: min * 60000,
      questions: 0,
      correct: 0,
      note: '',
    },
    [],
  )
const n = async (c: C) => (await c.db.table('study_sessions').toArray()).filter(x => !x.deleted_at).length

describe('sync against real Postgres', () => {
  it('phone and laptop converge without duplicating starting data', async () => {
    const a = await client(),
      b = await client()
    await add(a)
    await add(b)
    const r = await a.sync.run()
    expect(r.failed).toBe(0)
    await b.sync.run()
    await a.sync.run()
    expect(await n(a)).toBe(2)
    expect(await b.db.table('subjects').count()).toBe(8)
    await same(a, b)
    expect((await a.db.outbox.count()) + (await b.db.outbox.count())).toBe(0)
  })
  it('every table goes through the server', async () => {
    const a = await client(),
      b = await client()
    await a.repo.play(DT)
    clock.add(60000)
    await a.repo.saveTimer({ questions: 3, correct: 2, tags: [T_TAG] })
    await a.repo.saveMock({ id: newId(), exam_id: null, date: '2026-11-10', name: 'S', board: '', duration_min: 0 }, [
      { subject_id: EC, questions: 4, correct: 1 },
    ])
    await a.repo.saveCards([{ subject_id: EC, front: 'P', back: 'R', initial_level: 2 }], [T_TAG])
    await a.repo.review((await a.db.table('flashcards').toArray())[0].id, 4, 'fsrs', 0.9)
    await a.repo.play(DT)
    expect((await a.sync.run()).failed).toBe(0)
    await b.sync.run()
    await same(a, b)
    for (const t of TABLES) expect(await b.db.table(t).count(), t).toBeGreaterThan(0)
  })
  it('offline keeps everything and sends it when back online', async () => {
    const a = await client(),
      b = await client()
    a.remote.online = false
    await add(a)
    await add(a)
    await expect(a.sync.run()).rejects.toThrow('fetch')
    expect(await n(a)).toBe(2)
    a.remote.online = true
    await a.sync.run()
    await b.sync.run()
    expect(await n(b)).toBe(2)
  })
  it('lost reply: resending does not duplicate', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await add(a)
    a.remote.loseReply = true
    await expect(a.sync.run()).rejects.toThrow()
    expect(await a.db.outbox.count()).toBeGreaterThan(0)
    await a.sync.run()
    expect(await a.db.outbox.count()).toBe(0)
    await b.sync.run()
    expect(await n(b)).toBe(1)
  })
  it('last write wins, in any push order', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await b.sync.run()
    await a.repo.editSubject(DT, 'Old', '#111111')
    clock.add(1000)
    await b.repo.editSubject(DT, 'New', '#222222')
    await b.sync.run()
    await a.sync.run()
    await b.sync.run()
    expect((await a.db.table('subjects').get(DT)).name).toBe('New')
    await same(a, b)
  })
  it('an old change sent late still reaches others', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await b.sync.run()
    await add(a)
    clock.add(9e7)
    await add(b)
    await b.sync.run()
    await a.sync.run()
    await b.sync.run()
    expect(await n(b)).toBe(2)
  })
  it('deletes spread; a later edit brings it back', async () => {
    const a = await client(),
      b = await client()
    await add(a)
    await a.sync.run()
    await b.sync.run()
    const id = (await a.db.table('study_sessions').toArray())[0].id
    await a.repo.remove('study_sessions', id)
    await a.sync.run()
    await b.sync.run()
    expect(await n(b)).toBe(0)
    clock.add(1000)
    await b.repo.patch('study_sessions', id, { deleted_at: null })
    await b.sync.run()
    await a.sync.run()
    expect(await n(a)).toBe(1)
  })
  it('editing during a push keeps the edit', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await a.repo.editSubject(DT, 'One', '#111111')
    a.remote.beforePush = async () => {
      clock.add(10)
      await a.repo.editSubject(DT, 'Two', '#111111')
    }
    await a.sync.run()
    expect((await a.db.table('subjects').get(DT)).name).toBe('Two')
    await a.sync.run()
    await b.sync.run()
    expect((await b.db.table('subjects').get(DT)).name).toBe('Two')
  })
  it('another device writes between pull and push: all converge', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await b.sync.run()
    await a.repo.editSubject(DT, 'A', '#111111')
    clock.add(10)
    await b.repo.editSubject(DT, 'B', '#111111')
    a.remote.beforePush = async () => {
      await b.sync.run()
    }
    await a.sync.run()
    await b.sync.run()
    await same(a, b)
    expect((await a.db.table('subjects').get(DT)).name).toBe('B')
  })
  it('timer started on the phone runs on the laptop and can be saved there', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await b.sync.run()
    await a.repo.play(DT)
    await a.sync.run()
    clock.add(600000)
    await b.sync.run()
    expect((await b.repo.timer()).running_since).not.toBeNull()
    await b.repo.saveTimer({})
    await b.sync.run()
    await a.sync.run()
    expect((await a.db.table('study_sessions').toArray())[0].duration_ms).toBe(600000)
    expect((await a.repo.timer()).running_since).toBeNull()
    await same(a, b)
  })
  it('both devices save the same timer: one session', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await a.repo.play(DT)
    await a.sync.run()
    await b.sync.run()
    clock.add(60000)
    await a.repo.saveTimer({})
    clock.add(1000)
    await b.repo.saveTimer({})
    await a.sync.run()
    await b.sync.run()
    await a.sync.run()
    expect(await n(a)).toBe(1)
    await same(a, b)
    expect((await a.db.drafts.count()) + (await b.db.drafts.count())).toBe(0)
  })
  it.each([[0], [1]])('two offline plays: the loser becomes a draft (push %i)', async first => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await b.sync.run()
    await a.repo.play(DT)
    clock.add(60000)
    await b.repo.play(EC)
    clock.add(60000)
    const o = first ? [b, a] : [a, b]
    await o[0]!.sync.run()
    await o[1]!.sync.run()
    await o[0]!.sync.run()
    const dr = [...(await a.db.drafts.toArray()), ...(await b.db.drafts.toArray())]
    expect(dr.length).toBeGreaterThan(0)
    expect(dr.every(x => x.subject_id === DT && x.ms >= 120000)).toBe(true)
    expect((await a.repo.timer()).subject_id).toBe(EC)
    const c = (await a.db.drafts.count()) ? a : b
    await c.repo.recoverDraft(dr[0]!.id)
    expect((await c.db.table('study_sessions').get(dr[0]!.id)).duration_ms).toBe(dr[0]!.ms)
  })
  it('a discarded timer does not come back as a draft', async () => {
    const a = await client(),
      b = await client()
    await a.sync.run()
    await a.repo.play(DT)
    await a.sync.run()
    await b.sync.run()
    clock.add(60000)
    await b.repo.discardTimer()
    await b.sync.run()
    await a.sync.run()
    await b.sync.run()
    expect((await a.db.drafts.count()) + (await b.db.drafts.count())).toBe(0)
  })
  it('a clock one year ahead does not block other edits', async () => {
    const a = await client(),
      b = await client()
    clock.t = Date.now()
    await a.sync.run()
    await b.sync.run()
    clock.add(365 * 864e5)
    await a.repo.editSubject(DT, 'Future', '#111111')
    await a.sync.run()
    clock.t = Date.now()
    await b.sync.run()
    await b.repo.editSubject(DT, 'Right', '#111111')
    await b.sync.run()
    await a.sync.run()
    expect((await a.db.table('subjects').get(DT)).name).toBe('Right')
    await same(a, b)
  })
  it('more than 1200 rows, paged', async () => {
    const a = await client(),
      b = await client()
    await a.repo.addQuestions(
      '2026-11-10',
      Array.from({ length: 1200 }, () => ({ subject_id: DT, questions: 2, correct: 1 })),
      [],
    )
    expect((await a.sync.run()).failed).toBe(0)
    await b.sync.run()
    expect(await n(b)).toBe(1200)
    await same(a, b)
  }, 120000)
  it('one rejected row does not block the rest', async () => {
    const a = await client(),
      b = await client()
    await add(a)
    const id = newId()
    await a.db
      .table('study_sessions')
      .put({ ...(await a.db.table('study_sessions').toArray())[0], id, subject_id: newId() })
    await a.db.outbox.put({ key: 'study_sessions:' + id, table: 'study_sessions', id, error: null })
    expect((await a.sync.run()).failed).toBe(1)
    expect((await a.db.outbox.toArray()).map(x => x.id)).toEqual([id])
    await b.sync.run()
    expect(await n(b)).toBe(1)
  })
  it('one account data never goes to another', async () => {
    const a = await client()
    await add(a)
    await a.sync.run()
    a.remote.uid = U2
    await expect(a.sync.run()).rejects.toThrow('another account')
    const b = await client(U2)
    await b.sync.run()
    expect(await n(b)).toBe(0)
  })
  it('100 random actions on 3 devices converge', async () => {
    const cs = [await client(), await client(), await client()]
    let s = 7
    const R = (k: number) => (s = (s * 16807) % 2147483647) % k
    for (let i = 0; i < 100; i++) {
      const c = cs[R(3)]!
      clock.add(R(5000))
      const all = await c.db.table('study_sessions').toArray(),
        x = all.length ? all[R(all.length)] : null
      const k = R(6)
      if (k === 0 || !x) await add(c, 1 + R(50))
      else if (k === 1) await c.repo.remove('study_sessions', x.id)
      else if (k === 2) await c.repo.patch('study_sessions', x.id, { deleted_at: null, note: 'n' + i })
      else if (k === 3) await c.repo.editSubject(DT, 'N' + i, '#123456')
      else if (k === 4) await c.repo.setWeight(EXAM, DT, 1 + R(9))
      else await c.sync.run()
    }
    for (let i = 0; i < 2; i++) for (const c of cs) await c.sync.run()
    await same(cs[0]!, cs[1]!)
    await same(cs[1]!, cs[2]!)
  }, 120000)
})
describe('database security', () => {
  it('each user reads only their own rows', async () => {
    const a = await client()
    await add(a)
    await a.sync.run()
    for (const t of TABLES) {
      expect(await as(pg, U2, `select * from ${t}`), t).toHaveLength(0)
    }
    expect(await as(pg, U1, 'select * from subjects')).toHaveLength(8)
  })
  it('nobody writes to tables directly', async () => {
    for (const t of TABLES) {
      await expect(as(pg, U1, `delete from ${t}`), t).rejects.toThrow('permission')
      await expect(as(pg, U1, `update ${t} set device_id='x'`), t).rejects.toThrow('permission')
    }
    await expect(as(pg, U1, 'update sync_counters set rev = 0')).rejects.toThrow('permission')
  })
  it('anonymous users can read or call nothing', async () => {
    await expect(as(pg, null, 'select * from subjects')).rejects.toThrow('permission')
    await expect(as(pg, null, "select sync_push('[]')")).rejects.toThrow('permission')
    await expect(as(pg, null, 'select sync_pull(0,10)')).rejects.toThrow('permission')
  })
  it('cannot impersonate another user or target another table', async () => {
    const row = {
      id: newId(),
      user_id: U1,
      name: 'X',
      color: '#112233',
      archived: false,
      sort: 0,
      updated_at: new Date().toISOString(),
      deleted_at: null,
      device_id: 'x',
    }
    await as(pg, U2, 'select sync_push($1::jsonb)', [JSON.stringify([{ table: 'subjects', row }])])
    expect(await as(pg, U1, 'select * from subjects')).toHaveLength(0)
    for (const table of ['sync_counters', 'users; drop table subjects', null]) {
      const r = await as<{ r: { status: string }[] }>(pg, U2, 'select sync_push($1::jsonb) r', [
        JSON.stringify([{ table, row }]),
      ])
      expect(r[0]!.r[0]!.status).toBe('error')
    }
  })
  it('the database refuses correct > questions and empty sessions', async () => {
    const a = await client()
    await a.sync.run()
    const base = {
      id: newId(),
      subject_id: DT,
      started_at: '2026-11-10T15:00:00Z',
      study_day: '2026-11-10',
      duration_ms: 0,
      questions: 2,
      correct: 3,
      note: '',
      updated_at: '2026-11-10T15:00:00Z',
      deleted_at: null,
      device_id: 'x',
    }
    for (const row of [base, { ...base, questions: 0, correct: 0 }, { ...base, correct: -1 }]) {
      const r = await as<{ r: { status: string }[] }>(pg, U1, 'select sync_push($1::jsonb) r', [
        JSON.stringify([{ table: 'study_sessions', row }]),
      ])
      expect(r[0]!.r[0]!.status).toBe('error')
    }
  })
  it('the database enforces the same limits as the app', async () => {
    const a = await client()
    await a.sync.run()
    const meta = { updated_at: '2026-11-10T15:00:00Z', deleted_at: null, device_id: 'x' }
    const bad: [string, Record<string, unknown>][] = [
      ['exams', { id: newId(), name: 'E', board: 'b'.repeat(61), exam_date: null }],
      ['exam_subjects', { id: newId(), exam_id: EXAM, subject_id: DT, weight: 1001 }],
      ['subjects', { id: newId(), name: 'S', color: '#112233', archived: false, sort: -1 }],
      ['settings', { id: newId(), active_exam_id: null, daily_goal_min: 5000, pomodoro_min: 25, retention: 0.9 }],
      ['mock_exams', { id: newId(), exam_id: null, date: '2026-11-10', name: 'M', board: '', duration_min: 20000 }],
    ]
    for (const [table, row] of bad) {
      const r = await as<{ r: { status: string }[] }>(pg, U1, 'select sync_push($1::jsonb) r', [
        JSON.stringify([{ table, row: { ...row, ...meta } }]),
      ])
      expect(r[0]!.r[0]!.status, table).toBe('error')
    }
  })
  it('malformed server data is refused before it reaches the device', async () => {
    const row = {
      id: newId(),
      name: 'X',
      color: '#112233',
      archived: false,
      sort: 0,
      updated_at: '2026-11-10T15:00:00Z',
      deleted_at: null,
      device_id: 'x',
    }
    for (const t of ['__proto__', 'toString', 'outbox', 'users'])
      expect(() => normalize(t as never, row), t).toThrow('invalid data')
    expect(() => normalize('subjects', null as never)).toThrow('invalid data')
    expect(() => normalize('subjects', { ...row, updated_at: 'nope' })).toThrow('invalid data')
    const a = await client()
    a.remote.pull = async () => [{ table: 'subjects', row, rev: NaN }] as never
    await expect(a.sync.run()).rejects.toThrow('invalid data')
    expect(await a.db.get('cursor')).toBeUndefined()
  })
  it('future updated_at is clamped to 5 minutes', async () => {
    const row = {
      id: newId(),
      name: 'X',
      color: '#112233',
      archived: false,
      sort: 0,
      updated_at: '2090-01-01T00:00:00Z',
      deleted_at: null,
      device_id: 'x',
    }
    await as(pg, U1, 'select sync_push($1::jsonb)', [JSON.stringify([{ table: 'subjects', row }])])
    const [r] = await as<{ updated_at: Date }>(pg, U1, 'select updated_at from subjects')
    expect(r!.updated_at.getTime()).toBeLessThan(Date.now() + 6 * 60000)
  })
})
