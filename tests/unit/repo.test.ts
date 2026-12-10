import { describe, expect, it } from 'vitest'
import { device, DT, EC, Q_TAG, T_TAG, TOPIC_GROUP } from './helpers'
import { newId, SAMPLE_EXAM } from '../../src/db/repo'
import { checkDump } from '../../src/domain/validate'
import { dump, importCsv, parseCsv, restore, toCsv } from '../../src/db/backup'
import { DB } from '../../src/db/db'
import { Repo } from '../../src/db/repo'
import { TABLES } from '../../src/domain/types'
const live = async (db: DB, t: string) => (await db.table(t).toArray()).filter(x => !x.deleted_at)

describe('writes', () => {
  it('first run creates only settings and timer, once', async () => {
    const { db, repo } = await device(undefined, true)
    expect(await db.table('subjects').count()).toBe(0)
    await repo.init()
    expect(await db.table('settings').count()).toBe(1)
    expect(await db.table('active_timer').count()).toBe(1)
    expect(await db.outbox.count()).toBe(2)
    expect((await repo.settings()).active_exam_id).toBeNull()
  })
  it('sample data links subjects to a project and can load twice', async () => {
    const { db, repo } = await device(undefined, true)
    await repo.loadSample()
    await repo.loadSample()
    expect(await db.table('subjects').count()).toBe(6)
    expect((await repo.settings()).active_exam_id).toBe(SAMPLE_EXAM)
    expect((await db.table('exam_subjects').toArray()).length).toBe(6)
  })
  it('an error halfway writes nothing', async () => {
    const { db, repo } = await device(),
      before = await db.outbox.count()
    await expect(
      repo.addQuestions(
        '2026-11-10',
        [
          { subject_id: DT, questions: 5, correct: 4 },
          { subject_id: EC, questions: 5, correct: 9 },
        ],
        [],
      ),
    ).rejects.toThrow('Correct answers')
    expect(await db.table('study_sessions').count()).toBe(0)
    expect(await db.outbox.count()).toBe(before)
  })
  it('data survives closing and reopening the database', async () => {
    const { db, repo, clock } = await device()
    await repo.play(DT)
    db.close()
    clock.add(5 * 3600_000)
    const r2 = new Repo(new DB(db.name), clock.now)
    await r2.saveTimer({})
    expect((await live(r2.db, 'study_sessions'))[0].duration_ms).toBe(5 * 3600_000)
  })
  it('updated_at always grows, even if the clock goes back', async () => {
    const { repo, clock } = await device(),
      a = await repo.addSubject('X')
    clock.add(-9e8)
    const b = await repo.editSubject(a.id, 'Y', '#112233')
    expect(b.updated_at > a.updated_at).toBe(true)
  })
})
describe('stored timer', () => {
  it('play, pause, save and reset', async () => {
    const { db, repo, clock } = await device()
    await repo.play(DT)
    clock.add(60000)
    await repo.pause()
    clock.add(9e6)
    await repo.play(DT)
    clock.add(30000)
    const id = await repo.saveTimer({ questions: 4, correct: 3, tags: [Q_TAG] })
    const s = await db.table('study_sessions').get(id)
    expect([s.duration_ms, s.questions, s.correct, s.study_day]).toEqual([90000, 4, 3, '2026-11-10'])
    const t = await repo.timer()
    expect([t.accumulated_ms, t.running_since, t.session_id === id]).toEqual([0, null, false])
    expect(await live(db, 'session_tags')).toHaveLength(1)
  })
  it('saving an empty timer is refused', async () => {
    const { repo } = await device()
    await expect(repo.saveTimer({})).rejects.toThrow('empty')
  })
  it('a failed save keeps the time on the clock', async () => {
    const { repo, clock } = await device()
    await repo.play(DT)
    clock.add(60000)
    await expect(repo.saveTimer({ questions: 1, correct: 2 })).rejects.toThrow()
    expect((await repo.timer()).started_at).not.toBeNull()
  })
  it('switching subject saves the current one and keeps counting', async () => {
    const { db, repo, clock } = await device()
    await repo.play(DT)
    clock.add(60000)
    expect(await repo.switchSubject(EC)).toBe(true)
    const t = await repo.timer()
    expect([t.subject_id, !!t.running_since]).toEqual([EC, true])
    expect((await live(db, 'study_sessions'))[0].subject_id).toBe(DT)
  })
  it('switching while paused with no time creates no session', async () => {
    const { db, repo } = await device()
    expect(await repo.switchSubject(EC)).toBe(false)
    expect(await live(db, 'study_sessions')).toHaveLength(0)
    await repo.play(EC)
    expect((await repo.timer()).subject_id).toBe(EC)
  })
  it('discard and undo brings the time back', async () => {
    const { db, repo, clock } = await device()
    await repo.play(DT)
    clock.add(60000)
    const old = (await repo.discardTimer())!
    expect(await live(db, 'study_sessions')).toHaveLength(0)
    await repo.undoDiscard(old)
    expect((await repo.timer()).accumulated_ms).toBe(60000)
    await repo.saveTimer({})
    expect((await live(db, 'study_sessions'))[0].duration_ms).toBe(60000)
  })
  it('a session past midnight stays on its start day', async () => {
    const { db, repo, clock } = await device()
    clock.t = new Date('2026-11-10T23:30:00').getTime()
    await repo.play(DT)
    clock.add(3600_000)
    await repo.saveTimer({})
    expect((await live(db, 'study_sessions'))[0].study_day).toBe('2026-11-10')
  })
})
describe('subjects and projects', () => {
  it('duplicate names are refused, ignoring case', async () => {
    const { repo } = await device()
    await expect(repo.addSubject(' ECONOMICS ')).rejects.toThrow('already exists')
    await expect(repo.addSubject('  ')).rejects.toThrow('name')
  })
  it('archiving keeps sessions and can be undone', async () => {
    const { db, repo } = await device()
    await repo.addQuestions('2026-11-10', [{ subject_id: EC, questions: 5, correct: 4 }], [])
    await repo.archiveSubject(EC)
    expect((await db.table('subjects').get(EC)).archived).toBe(true)
    expect(await live(db, 'study_sessions')).toHaveLength(1)
    await repo.restoreSubject(EC)
    expect((await db.table('subjects').get(EC)).archived).toBe(false)
  })
  it('cannot archive with the timer running, nor the last subject', async () => {
    const { db, repo, clock } = await device()
    await repo.play(EC)
    clock.add(1000)
    await expect(repo.archiveSubject(EC)).rejects.toThrow('timer')
    await repo.discardTimer()
    const ids = (await db.table('subjects').toArray()).map(s => s.id)
    for (const id of ids.slice(1)) await repo.archiveSubject(id)
    await expect(repo.archiveSubject(ids[0])).rejects.toThrow('at least one')
  })
  it('editing a session swaps tags without duplicates', async () => {
    const { db, repo } = await device(),
      id = newId(),
      b = T_TAG,
      s = { id, subject_id: DT, study_day: '2026-11-10', duration_ms: 1000, questions: 0, correct: 0, note: '' }
    await repo.saveSession(s, [Q_TAG])
    await repo.saveSession(s, [b])
    await repo.saveSession(s, [Q_TAG, b])
    expect((await live(db, 'session_tags')).map(x => x.tag_id).sort()).toEqual([Q_TAG, b].sort())
    expect(await db.table('session_tags').count()).toBe(2)
  })
  it('a new subject starts outside every project', async () => {
    const { db, repo } = await device(),
      s = await repo.addSubject('English')
    expect((await live(db, 'exam_subjects')).filter(x => x.subject_id === s.id)).toHaveLength(0)
  })
  it('deleting a project removes its links and picks another', async () => {
    const { db, repo } = await device(),
      e = await repo.addExam('English')
    await repo.setSettings({ active_exam_id: e.id })
    await repo.setWeight(e.id, DT, 3)
    await repo.removeExam(e.id)
    expect((await live(db, 'exam_subjects')).filter(x => x.exam_id === e.id)).toHaveLength(0)
    const s = await repo.settings()
    expect(s.active_exam_id).not.toBe(e.id)
    expect(s.active_exam_id).not.toBeNull()
  })
  it('weights are per project and can be removed', async () => {
    const { db, repo } = await device(),
      e = await repo.addExam('Other')
    await repo.setWeight(e.id, DT, 9)
    expect(
      (await live(db, 'exam_subjects'))
        .filter(x => x.subject_id === DT)
        .map(x => x.weight)
        .sort(),
    ).toEqual([1, 5, 9])
    await repo.setWeight(e.id, DT, null)
    expect((await live(db, 'exam_subjects')).filter(x => x.subject_id === DT)).toHaveLength(2)
  })
})
it('mock exam: editing drops removed subjects; delete and undo', async () => {
  const { db, repo } = await device(),
    m = { id: newId(), exam_id: null, date: '2026-11-10', name: 'S1', board: '', duration_min: 180 }
  await repo.saveMock(m, [
    { subject_id: DT, questions: 10, correct: 7 },
    { subject_id: EC, questions: 5, correct: 5 },
  ])
  await repo.saveMock(m, [{ subject_id: DT, questions: 10, correct: 8 }])
  expect((await live(db, 'mock_exam_results')).map(x => x.correct)).toEqual([8])
  await repo.removeMock(m.id)
  expect(await live(db, 'mock_exam_results')).toHaveLength(0)
  await repo.saveMock(m, [{ subject_id: DT, questions: 10, correct: 8 }])
  expect(await live(db, 'mock_exams')).toHaveLength(1)
  expect(await live(db, 'study_sessions')).toHaveLength(0)
})
async function full() {
  const d = await device()
  const { repo, clock } = d
  await repo.play(DT)
  clock.add(3600_000)
  await repo.saveTimer({ questions: 10, correct: 7, tags: [Q_TAG], note: 'with "quotes"; and ; semicolons\nnewline' })
  await repo.saveMock(
    { id: newId(), exam_id: null, date: '2026-11-10', name: 'S1', board: 'FURB', duration_min: 180 },
    [{ subject_id: EC, questions: 5, correct: 3 }],
  )
  await repo.saveCards([{ subject_id: DT, front: 'P', back: 'R', initial_level: 0 }], [Q_TAG])
  const c = (await d.db.table('flashcards').toArray())[0]
  await repo.review(c.id, 3, 'fsrs', 0.9)
  await repo.addQuestions('2026-11-09', [{ subject_id: EC, questions: 3, correct: 0 }], [])
  await repo.archiveSubject(EC)
  await repo.addTag(TOPIC_GROUP, 'Interest')
  await repo.play(DT)
  clock.add(5000)
  return d
}
const bare = (d: Awaited<ReturnType<typeof dump>>) =>
  TABLES.map(t => [
    t,
    d.tables[t].map(r => ({ ...r, updated_at: 0, device_id: 0 })).sort((a, b) => (a.id < b.id ? -1 : 1)),
  ])
describe('backup', () => {
  it('JSON restores everything on a new device', async () => {
    const a = await full(),
      b = await device(a.clock),
      j = JSON.stringify(await dump(a.db))
    await restore(b.repo, JSON.parse(j))
    expect(bare(await dump(b.db))).toEqual(bare(await dump(a.db)))
  })
  it('restoring twice neither duplicates nor queues again', async () => {
    const a = await full(),
      j = await dump(a.db)
    const b = await device(a.clock)
    await restore(b.repo, j)
    const one = bare(await dump(b.db))
    await b.db.outbox.clear()
    await restore(b.repo, j)
    expect(bare(await dump(b.db))).toEqual(one)
    expect(await b.db.outbox.count()).toBe(0)
  })
  it('brings back deleted items', async () => {
    const a = await full(),
      j = await dump(a.db),
      s = (await live(a.db, 'study_sessions'))[0]
    await a.repo.remove('study_sessions', s.id)
    await restore(a.repo, j)
    expect((await a.db.table('study_sessions').get(s.id)).deleted_at).toBeNull()
  })
  it('does not stop a running timer', async () => {
    const a = await full(),
      j = await dump(a.db),
      b = await device(a.clock)
    await b.repo.play(EC)
    a.clock.add(60000)
    const t = await b.repo.timer()
    await restore(b.repo, j)
    expect((await b.repo.timer()).session_id).toBe(t.session_id)
  })
  it.each([
    ['empty', {}],
    ['other app', { app: 'x' }],
    ['null', null],
  ])('refuses a %s file', (_n, f) => {
    expect(() => checkDump(f)).toThrow('not a backup')
  })
  it.each([
    ['null', null],
    ['a string', 'x'],
    ['an array', []],
    ['a number', 1],
  ])('refuses a backup whose item is %s', (_n, item) => {
    expect(() => checkDump({ app: 'painel-estudos', version: 1, tables: { subjects: [item] } })).toThrow(
      'invalid item in subjects',
    )
  })
  it('a broken file changes nothing', async () => {
    const a = await full(),
      b = await device(a.clock),
      j = JSON.parse(JSON.stringify(await dump(a.db))),
      before = await dump(b.db)
    j.tables.study_sessions[0].correct = 99
    await expect(restore(b.repo, j)).rejects.toThrow()
    expect((await dump(b.db)).tables).toEqual(before.tables)
    j.tables.study_sessions[0].correct = 0
    j.tables.subjects = []
    await expect(restore(b.repo, j)).rejects.toThrow('Incomplete')
  })
  it('CSV round-trips quotes and newlines without duplicates', async () => {
    const a = await full(),
      csv = await toCsv(a.db),
      b = await device(a.clock)
    expect(await importCsv(b.repo, csv)).toBe(2)
    expect(await importCsv(b.repo, csv)).toBe(0)
    expect(parseCsv(await toCsv(b.db))).toEqual(parseCsv(csv))
  })
  it('a CSV with an error writes nothing', async () => {
    const b = await device()
    await expect(
      importCsv(b.repo, 'day;subject;minutes;questions;correct;note\n2026-11-10;New;30;0;0;\n2026-02-30;New;30;0;0;'),
    ).rejects.toThrow('line 3')
    expect(await live(b.db, 'study_sessions')).toHaveLength(0)
    expect(await b.db.table('subjects').count()).toBe(8)
  })
  it('CSV import accepts the old Portuguese header', async () => {
    const b = await device()
    expect(await importCsv(b.repo, 'dia;materia;minutos;questoes;acertos;nota\n2026-11-10;Tax Law;30;0;0;')).toBe(1)
  })
  it('CSV export neutralizes spreadsheet formulas', async () => {
    const b = await device()
    await b.repo.saveSession(
      {
        id: newId(),
        subject_id: DT,
        study_day: '2026-11-10',
        duration_ms: 60000,
        questions: 0,
        correct: 0,
        note: '=HYPERLINK("x")',
      },
      [],
    )
    expect(await toCsv(b.db)).toContain("'=HYPERLINK")
  })
})
