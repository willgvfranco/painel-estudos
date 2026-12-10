import { describe, expect, it } from 'vitest'
import { device, DT, EC, EXAM, Q_TAG, TOPIC_GROUP } from './helpers'
import { fixedId, newId, TIMER_ID } from '../../src/db/repo'
import { normalize, Sync, wins, type Change, type Pulled, type PushResult, type Remote } from '../../src/sync/engine'
import { checkDump, clean, problem } from '../../src/domain/validate'
import { TABLES, type AnyRow, type Table } from '../../src/domain/types'

/** In-memory server: records what it gets and replies with whatever the test scripts. */
class FakeRemote implements Remote {
  uid: string | null = '11111111-1111-4111-8111-111111111111'
  inbox: Pulled[] = []
  pushed: Change[][] = []
  reply: (c: Change[]) => PushResult[] = c => c.map(x => ({ table: x.table, id: x.row.id, status: 'ok' }))
  async userId() {
    return this.uid
  }
  async pull(since: number, limit: number) {
    return this.inbox.filter(x => x.rev > since).slice(0, limit)
  }
  async push(c: Change[]) {
    this.pushed.push(c)
    return this.reply(c)
  }
}
async function client() {
  const d = await device(),
    remote = new FakeRemote()
  return { ...d, remote, sync: new Sync(d.db, remote, d.clock.now) }
}
const subject = (o: Partial<AnyRow> = {}) =>
  ({
    id: DT,
    name: 'Server',
    color: '#123456',
    archived: false,
    sort: 0,
    updated_at: '2030-01-01T00:00:00.000Z',
    deleted_at: null,
    device_id: 'srv',
    ...o,
  }) as AnyRow

describe('sync engine edge cases', () => {
  it('refuses to sync without a signed-in user', async () => {
    const c = await client()
    c.remote.uid = null
    await expect(c.sync.run()).rejects.toThrow('Sign in')
    expect(c.remote.pushed).toHaveLength(0)
  })
  it('concurrent run() calls share one pass', async () => {
    const c = await client(),
      a = c.sync.run(),
      b = c.sync.run()
    expect(a).toBe(b)
    await a
    expect(c.remote.pushed).toHaveLength(1)
  })
  it('invalid server data writes nothing and keeps the cursor', async () => {
    const c = await client()
    c.remote.inbox = [{ table: 'subjects', row: subject({ color: 'red' }), rev: 1 }]
    await expect(c.sync.run()).rejects.toThrow('Server sent invalid data')
    expect(await c.db.get('cursor')).toBeUndefined()
    expect((await c.db.table('subjects').get(DT)).name).toBe('Tax Law')
  })
  it('a pulled row that beats the local one replaces it and clears the outbox', async () => {
    const c = await client()
    c.remote.inbox = [{ table: 'subjects', row: subject(), rev: 7 }]
    c.remote.reply = () => []
    await c.sync.run()
    expect((await c.db.table('subjects').get(DT)).name).toBe('Server')
    expect(await c.db.outbox.get('subjects:' + DT)).toBeUndefined()
    expect(await c.db.get('cursor')).toBe(7)
  })
  it('an outbox entry whose row is gone is dropped without sending', async () => {
    const c = await client(),
      id = newId()
    await c.db.outbox.clear()
    await c.db.outbox.put({ key: 'subjects:' + id, table: 'subjects', id, error: null })
    const r = await c.sync.run()
    expect(r).toEqual({ sent: 0, received: 0, failed: 0 })
    expect(c.remote.pushed).toHaveLength(0)
    expect(await c.db.outbox.count()).toBe(0)
  })
  it('missing or error replies keep the row queued with a reason', async () => {
    const c = await client()
    await c.db.outbox.clear()
    await c.repo.editSubject(DT, 'A', '#111111')
    await c.repo.editSubject(EC, 'B', '#111111')
    c.remote.reply = () => [{ table: 'subjects', id: EC, status: 'error', message: 'nope' }]
    const r = await c.sync.run()
    expect(r.failed).toBe(2)
    expect(r.sent).toBe(0)
    expect((await c.db.outbox.get('subjects:' + DT))!.error).toBe('No reply from the server')
    expect((await c.db.outbox.get('subjects:' + EC))!.error).toBe('nope')
  })
  it('a stale reply applies the server row', async () => {
    const c = await client()
    await c.db.outbox.clear()
    await c.repo.editSubject(DT, 'Mine', '#111111')
    c.remote.reply = ch =>
      ch.map(x => ({
        table: x.table,
        id: x.row.id,
        status: 'stale',
        row: subject({ updated_at: '2030-01-01T00:00:00+00:00' }),
      }))
    await c.sync.run()
    const s = await c.db.table('subjects').get(DT)
    expect([s.name, s.updated_at]).toEqual(['Server', '2030-01-01T00:00:00.000Z'])
    expect(await c.db.outbox.count()).toBe(0)
  })
  it('pushes parents before children', async () => {
    const c = await client()
    await c.repo.saveSession(
      { id: newId(), subject_id: DT, study_day: '2026-11-10', duration_ms: 60000, questions: 0, correct: 0, note: '' },
      [Q_TAG],
    )
    await c.sync.run()
    const order = c.remote.pushed.flat().map(x => TABLES.indexOf(x.table))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
  it('timer conflict: no draft when the losing session was already saved', async () => {
    for (const saved of [false, true]) {
      const c = await client()
      await c.repo.play(DT)
      c.clock.add(60000)
      const mine = await c.repo.timer()
      if (saved) await c.db.table('study_sessions').put({ id: mine.session_id })
      const theirs = {
        ...mine,
        session_id: newId(),
        subject_id: EC,
        updated_at: '2030-01-01T00:00:00.000Z',
        device_id: 'other',
      } as unknown as AnyRow
      c.remote.inbox = [{ table: 'active_timer', row: theirs, rev: 1 }]
      await c.sync.run()
      expect(await c.db.drafts.count(), 'saved=' + saved).toBe(saved ? 0 : 1)
      expect((await c.repo.timer()).subject_id).toBe(EC)
    }
  })
  it('wins: newer first, then device id; normalize keeps only known fields', () => {
    const a = subject({ updated_at: '2030-01-01T00:00:00.000Z', device_id: 'a' }),
      b = subject({ updated_at: '2030-01-01T00:00:00.000Z', device_id: 'b' })
    expect(wins(b, a)).toBe(true)
    expect(wins(a, b)).toBe(false)
    expect(wins(subject({ updated_at: '2031-01-01T00:00:00.000Z' }), b)).toBe(true)
    const n = normalize('subjects', { ...subject({ updated_at: '2030-01-01 00:00:00+00' }), user_id: 'x' })
    expect(n.updated_at).toBe('2030-01-01T00:00:00.000Z')
    expect('user_id' in n).toBe(false)
  })
})

const row = (t: Table, o: Record<string, unknown>) =>
  clean(t, { id: newId(), updated_at: '2026-11-10T15:00:00.000Z', deleted_at: null, device_id: 'd', ...o })
describe('validation', () => {
  const sess = {
    subject_id: DT,
    started_at: '2026-11-10T15:00:00.000Z',
    study_day: '2026-11-10',
    duration_ms: 0,
    questions: 0,
    correct: 0,
    note: '',
  }
  it('an empty session is refused unless deleted', () => {
    expect(problem('study_sessions', row('study_sessions', sess))).toMatch('Enter time')
    expect(
      problem('study_sessions', row('study_sessions', { ...sess, deleted_at: '2026-11-10T16:00:00.000Z' })),
    ).toBeNull()
  })
  it.each([
    ['subjects', { name: 'x', color: 'red', archived: false, sort: 0 }, 'color'],
    ['subjects', { name: ' ', color: '#123456', archived: false, sort: 0 }, 'name'],
    ['exam_subjects', { exam_id: EXAM, subject_id: 'nope', weight: 1 }, 'subject_id'],
    ['exam_subjects', { exam_id: EXAM, subject_id: DT, weight: 0 }, 'weight'],
    ['study_sessions', { ...sess, study_day: '2026-02-30', duration_ms: 1 }, 'study_day'],
    ['study_sessions', { ...sess, duration_ms: 1.5 }, 'duration_ms'],
    [
      'flashcard_reviews',
      { flashcard_id: DT, rating: 2, reviewed_at: '2026-11-10T15:00:00.000Z', kind: 'fsrs', retention: 0.9 },
      'rating',
    ],
    ['settings', { active_exam_id: null, daily_goal_min: 2000, pomodoro_min: 25, retention: 0.9 }, 'daily_goal_min'],
  ] as [Table, Record<string, unknown>, string][])('%s rejects bad %#', (t, o, field) => {
    expect(problem(t, row(t, o))).toBe(`Invalid ${t}.${field}`)
  })
  it('rejects a bad base field', () => {
    expect(
      problem(
        'tag_groups',
        clean('tag_groups', { id: 'x', name: 'n', sort: 0, updated_at: 'now', deleted_at: null, device_id: 'd' }),
      ),
    ).toBe('Invalid tag_groups.id')
  })
})

const dumpOf = (tables: Partial<Record<Table, unknown>>) => ({
  app: 'painel-estudos',
  version: 1,
  exported_at: 'x',
  tables,
})
describe('checkDump', () => {
  it('missing tables count as empty and unknown fields are dropped', () => {
    const s = row('subjects', { name: 'A', color: '#123456', archived: false, sort: 0 }),
      d = checkDump(dumpOf({ subjects: [{ ...s, evil: 1 }] }))
    expect(d.tables.subjects).toEqual([s])
    expect(d.tables.exams).toEqual([])
    expect(d.exported_at).toBe('x')
  })
  it('refuses a table that is not a list', () => {
    expect(() => checkDump(dumpOf({ subjects: {} }))).toThrow('Invalid table subjects')
  })
  it('refuses duplicate ids', () => {
    const s = row('subjects', { name: 'A', color: '#123456', archived: false, sort: 0 })
    expect(() => checkDump(dumpOf({ subjects: [s, s] }))).toThrow('duplicate')
  })
  it('refuses a wrong version', () => {
    expect(() => checkDump({ ...dumpOf({}), version: 2 })).toThrow('not a backup')
  })
})

describe('repo: less used paths', () => {
  it('editing a project renames it and refuses duplicates', async () => {
    const { repo } = await device(),
      e = await repo.addExam('Bank')
    expect((await repo.editExam(e.id, ' Bank 2 ', '2027-01-10')).name).toBe('Bank 2')
    await expect(repo.editExam(e.id, 'tax auditor', null)).rejects.toThrow('already exists')
  })
  it('tag names are unique per group only', async () => {
    const { repo } = await device(),
      g = await repo.addGroup('Source')
    await expect(repo.addGroup('topic')).rejects.toThrow('already exists')
    const t = await repo.addTag(g.id, 'Questions')
    await expect(repo.addTag(g.id, 'questions')).rejects.toThrow('already exists')
    await repo.addTag(TOPIC_GROUP, 'Books')
    await expect(repo.renameTag(t.id, 'books')).resolves.toMatchObject({ name: 'books' })
    await expect(repo.renameTag(t.id, '')).rejects.toThrow('name')
  })
  it('archived duplicates get a hint to restore', async () => {
    const { repo } = await device()
    await repo.archiveSubject(EC)
    await expect(repo.addSubject('Economics')).rejects.toThrow('Restore it')
  })
  it('patching a missing row fails', async () => {
    const { repo } = await device()
    await expect(repo.remove('subjects', newId())).rejects.toThrow('not found')
  })
  it('enqueueAll queues every row once', async () => {
    const { db, repo } = await device()
    await db.outbox.clear()
    await repo.enqueueAll()
    let rows = 0
    for (const t of TABLES) rows += await db.table(t).count()
    expect(await db.outbox.count()).toBe(rows)
  })
  it('undo discard is refused while another timer has time', async () => {
    const { repo, clock } = await device()
    await repo.play(DT)
    clock.add(60000)
    const old = (await repo.discardTimer())!
    await repo.play(EC)
    clock.add(1000)
    await expect(repo.undoDiscard(old)).rejects.toThrow('already running')
  })
  it('discarding an empty timer does nothing', async () => {
    const { db, repo } = await device(),
      before = await db.outbox.count()
    expect(await repo.discardTimer()).toBeNull()
    expect(await db.outbox.count()).toBe(before)
  })
  it('a draft without time cannot be recovered', async () => {
    const { db, repo } = await device(),
      id = newId()
    await db.drafts.put({ id, subject_id: DT, started_at: '2026-11-10T15:00:00.000Z', ms: 0 })
    await expect(repo.recoverDraft(id)).rejects.toThrow('no subject or time')
    expect(await db.drafts.count()).toBe(1)
  })
  it('same text gives the same id', () => {
    expect(fixedId('a', 'b')).toBe(fixedId('a', 'b'))
    expect(fixedId('a', 'b')).not.toBe(fixedId('a/b', ''))
    expect(TIMER_ID).toMatch(/^[0-9a-f-]{36}$/)
  })
})
