import { describe, expect, it } from 'vitest'
import * as D from '../../src/domain/dates'
import * as T from '../../src/domain/timer'
import * as S from '../../src/domain/stats'
import { problem } from '../../src/domain/validate'
import { checkQA } from '../../src/ui/kit'
import { checkConfig } from '../../src/sync/supabase'

const H = 3600_000
let n = 0
const entry = (o: Partial<S.Entry>): S.Entry => ({
  id: String(n++),
  subject_id: 'a',
  started_at: '2026-11-10T15:00:00.000Z',
  study_day: '2026-11-10',
  duration_ms: 0,
  questions: 0,
  correct: 0,
  note: '',
  tags: [],
  updated_at: '',
  deleted_at: null,
  device_id: '',
  ...o,
})

describe('dates', () => {
  it('uses the local day, not UTC', () => {
    expect(D.dayOf(new Date('2026-11-10T23:59:00'))).toBe('2026-11-10')
    expect(D.dayOf(new Date('2026-11-11T00:00:00'))).toBe('2026-11-11')
    expect(D.dayOf(D.noon('2026-11-10'))).toBe('2026-11-10')
  })
  it('short English labels', () => {
    expect(D.short('2026-12-09')).toBe('Dec 9')
    expect(D.monthName('2026-01')).toBe('Jan 2026')
  })
  it('rolls month, year and leap year', () => {
    expect(D.addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(D.monthEnd('2028-02')).toBe('2028-02-29')
    expect(D.addMonths('2026-01', -1)).toBe('2025-12')
  })
  it('weeks start on Monday', () => {
    expect(D.weekday('2026-11-30')).toBe(0)
    expect(D.monday('2026-12-06')).toBe('2026-11-30')
  })
  it('refuses dates that do not exist', () => {
    for (const x of ['2026-02-30', '2026-13-01', 'x', '', null]) expect(D.isDay(x)).toBe(false)
  })
})
describe('timer', () => {
  const t0 = Date.parse('2026-11-10T10:00:00Z')
  it('counts by timestamps, even with the app closed', () => {
    const t = T.play(T.emptyTimer('s', 'a'), t0)
    expect(T.elapsed(JSON.parse(JSON.stringify(t)), t0 + 8 * H)).toBe(8 * H)
  })
  it('pause and resume keep the start time', () => {
    let t = T.play(T.emptyTimer('s', 'a'), t0)
    t = T.pause(t, t0 + 1000)
    expect(T.elapsed(t, t0 + 9e9)).toBe(1000)
    t = T.play(t, t0 + 5000)
    expect(T.elapsed(t, t0 + 7000)).toBe(3000)
    expect(t.started_at).toBe('2026-11-10T10:00:00.000Z')
  })
  it('repeated play does not restart; pausing when paused adds nothing', () => {
    const t = T.play(T.emptyTimer('s', 'a'), t0)
    expect(T.play(t, t0 + 5000)).toEqual(t)
    const p = T.pause(t, t0 + 1000)
    expect(T.pause(p, t0 + 9000)).toEqual(p)
  })
  it('a device clock going back never gives negative time', () =>
    expect(T.elapsed(T.play(T.emptyTimer('s', 'a'), t0), t0 - H)).toBe(0))
  it('pomodoro counts whole blocks', () => {
    expect(T.blocks(49 * 60000, 25)).toBe(1)
    expect(T.blocks(50 * 60000, 25)).toBe(2)
    expect(T.blocks(1e9, 0)).toBe(0)
  })
  it('warns after 3 hours running', () => {
    const t = T.play(T.emptyTimer('s', 'a'), t0)
    expect(T.maybeForgotten(t, t0 + 3 * H)).toBe(false)
    expect(T.maybeForgotten(t, t0 + 3 * H + 1)).toBe(true)
  })
})
describe('dashboard math', () => {
  it('sums questions; never averages percentages', () => {
    const t = S.totals([entry({ questions: 10, correct: 10 }), entry({ questions: 90, correct: 45 })])
    expect(t.acc).toBe(0.55)
    expect(t.q).toBe(100)
  })
  it('questions alone do not count as a study day', () => {
    const t = S.totals([entry({ questions: 5, correct: 1 }), entry({ study_day: '2026-11-11', duration_ms: H })])
    expect(t.days).toBe(1)
    expect(t.perDay).toBe(H)
  })
  it('no questions means empty accuracy, not zero', () => {
    expect(S.totals([entry({ duration_ms: H })]).acc).toBeNull()
    expect(S.pct(null)).toBe('–')
  })
  it('target and real by weight', () => {
    const b = S.balance(
        [entry({ duration_ms: 3 * H }), entry({ subject_id: 'b', duration_ms: H })],
        new Map([
          ['a', 1],
          ['b', 1],
        ]),
      ),
      B = b.find(x => x.subject_id === 'b')!
    expect([B.goal, B.real, B.late]).toEqual([0.5, 0.25, true])
    expect(b.find(x => x.subject_id === 'a')!.late).toBe(false)
  })
  it('exactly 5 points does not alert; more does', () => {
    const w = new Map([
        ['a', 1],
        ['b', 1],
      ]),
      f = (b: number) =>
        S.balance([entry({ duration_ms: (100 - b) * H }), entry({ subject_id: 'b', duration_ms: b * H })], w).find(
          x => x.subject_id === 'b',
        )!.late
    expect(f(45)).toBe(false)
    expect(f(44)).toBe(true)
  })
  it('streak counts up to yesterday if today is empty and stops at a gap', () => {
    const e = (study_day: string, duration_ms = H) => entry({ study_day, duration_ms })
    expect(S.streak([e('2026-12-07'), e('2026-12-08')], '2026-12-09')).toBe(2)
    expect(S.streak([e('2026-12-07'), e('2026-12-09')], '2026-12-09')).toBe(1)
    expect(S.streak([e('2026-12-08', 0)], '2026-12-09')).toBe(0)
  })
  it('last note per subject: newest non-empty note wins', () => {
    const m = S.lastNotes([
      entry({ subject_id: 'a', started_at: '2026-12-01T10:00:00.000Z', note: 'PDF page 4' }),
      entry({ subject_id: 'a', started_at: '2026-12-03T10:00:00.000Z', note: '  ' }),
      entry({ subject_id: 'a', started_at: '2026-12-02T10:00:00.000Z', note: 'PDF page 9' }),
      entry({ subject_id: 'b', started_at: '2026-12-02T10:00:00.000Z', note: '' }),
    ])
    expect(m.get('a')?.note).toBe('PDF page 9')
    expect(m.has('b')).toBe(false)
  })
  it('subjects outside the project do not skew real share', () =>
    expect(
      S.balance([entry({ duration_ms: H }), entry({ subject_id: 'z', duration_ms: 9 * H })], new Map([['a', 2]])).find(
        x => x.subject_id === 'a',
      )!.real,
    ).toBe(1))
  it('a month without study neither alerts nor breaks', () => {
    const b = S.balance([], new Map([['a', 1]]))[0]!
    expect([b.real, b.late]).toEqual([0, false])
  })
  const g = (t: string) => t[0]
  it('filters: AND across groups, ANY/ALL inside', () => {
    const x = entry({ tags: ['x1', 'y1'] }),
      f = (tags: string[], mode: 'any' | 'all' = 'any') =>
        S.matches(x, { ...S.noFilter(), tags: new Set(tags), mode }, g)
    expect(f(['x1', 'y1'])).toBe(true)
    expect(f(['x1', 'x2'])).toBe(true)
    expect(f(['x1', 'x2'], 'all')).toBe(false)
    expect(f(['x1', 'y2'])).toBe(false)
  })
  it('a session with two tags lands in both groups; untagged has its own', () => {
    const m = S.groupBy([entry({ tags: ['x1', 'x2'] }), entry({})], 'x', g)
    expect([...m.keys()]).toEqual(['t:x1', 't:x2', 't:'])
  })
  it('weekly groups add up to the total', () => {
    const a = Array.from({ length: 40 }, (_, i) =>
      entry({ study_day: D.addDays('2026-10-01', i), duration_ms: i * 60000 }),
    )
    expect(S.sum([...S.groupBy(a, 'week', g).values()].flat(), x => x.duration_ms)).toBe(S.totals(a).ms)
  })
  it('the previous period has the same length', () =>
    expect(S.prevRange('2026-11-01', '2026-11-30')).toEqual({ from: '2026-10-02', to: '2026-10-31' }))
  it('difference in percentage points', () =>
    expect(
      S.accDelta(S.totals([entry({ questions: 10, correct: 8 })]), S.totals([entry({ questions: 10, correct: 5 })])),
    ).toBe(30))
  it('series: day, week or month, without gaps', () => {
    expect(S.series([], '2026-11-01', '2026-11-07', 'h').points).toHaveLength(7)
    expect(S.series([], '2026-10-01', '2026-12-03', 'h').unit).toBe('week')
    expect(S.series([], '2025-01-15', '2026-12-03', 'h').points).toHaveLength(24)
  })
  it('formats hours without 1h60', () => {
    expect(S.hm(59.6 * 60000)).toBe('1h00')
    expect(S.hm(0)).toBe('0h00')
    expect(S.clock(3661000)).toBe('01:01:01')
  })
})
describe('questions', () => {
  it.each([
    ['10', '11', true],
    ['10', '', true],
    ['-1', '0', true],
    ['1.5', '1', true],
    ['abc', '', true],
    ['', '3', true],
    ['10', '0', false],
    ['', '', false],
    ['10', '10', false],
  ])('done %s, correct %s: error=%s', (a, b, bad) => expect(!!checkQA(a, b).error).toBe(bad))
})
describe('security', () => {
  it('refuses the Supabase secret key', () => {
    const jwt = (role: string) =>
        'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify({ role })).replace(/=/g, '') + '.signature',
      url = 'https://x.supabase.co'
    expect(() => checkConfig({ url, key: jwt('service_role') })).toThrow('secret key')
    expect(() => checkConfig({ url, key: 'sb_secret_' + 'a'.repeat(30) })).toThrow('secret key')
    expect(checkConfig({ url: url + '/', key: jwt('anon') }).url).toBe(url)
    expect(() => checkConfig({ url: 'http://x.com', key: jwt('anon') })).toThrow('https')
    for (const role of ['supabase_admin', 'authenticated', 'postgres'])
      expect(() => checkConfig({ url, key: jwt(role) }), role).toThrow('secret key')
  })
  it('validates every field', () => {
    const ok = {
      id: '6f1c2a52-7d3e-4b54-9c1b-2f8f7a3d9e10',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
      device_id: 'd',
      name: 'A',
      color: '#112233',
      archived: false,
      sort: 0,
    }
    expect(problem('subjects', ok)).toBeNull()
    for (const bad of [{ name: ' ' }, { color: 'red;' }, { id: '1' }, { sort: 1.5 }, { updated_at: 'yesterday' }])
      expect(problem('subjects', { ...ok, ...bad })).not.toBeNull()
  })
})
