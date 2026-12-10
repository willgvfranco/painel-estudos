import { useCallback, useRef, useState } from 'react'
import { useData, type Subject } from '../ui/data'
import { Bar, Dot, Seg, Tiles } from '../ui/kit'
import { hm, inRange, pct, streak, sum, totals, type Entry } from '../domain/stats'
import {
  addDays,
  addMonths,
  daysBetween,
  diffDays,
  longDay,
  monday,
  monthEnd,
  monthName,
  monthOf,
  monthStart,
  short,
  today,
} from '../domain/dates'

type View = 'd' | 'w' | 'm'
interface Bucket {
  label: string
  title: string
  from: string
  to: string
  days: number
}
/** Chart periods. Weeks and months use the average per day, so they compare with the daily goal. */
function buckets(v: View, day: string): Bucket[] {
  if (v === 'd')
    return daysBetween(addDays(day, -29), day).map(x => ({
      label: short(x),
      title: longDay(x),
      from: x,
      to: x,
      days: 1,
    }))
  if (v === 'w')
    return Array.from({ length: 12 }, (_, i) => {
      const f = addDays(monday(day), (i - 11) * 7),
        t = addDays(f, 6) < day ? addDays(f, 6) : day
      return { label: short(f), title: 'Week of ' + short(f), from: f, to: t, days: diffDays(f, t) + 1 }
    })
  return Array.from({ length: 12 }, (_, i) => {
    const m = addMonths(monthOf(day), i - 11),
      f = monthStart(m),
      t = monthEnd(m) < day ? monthEnd(m) : day
    return { label: monthName(m).split(' ')[0]!, title: monthName(m), from: f, to: t, days: diffDays(f, t) + 1 }
  })
}

/** Bars stacked by subject, in hours per day, with the goal line and the 7-day average. */
function StackChart({ v, list, subjects, goalH }: { v: View; list: Entry[]; subjects: Subject[]; goalH: number }) {
  const [W, setW] = useState(600),
    H = 240,
    L = 40,
    B = 24,
    day = today(),
    ro = useRef<ResizeObserver | null>(null)
  // Callback ref: measures again even if the div is recreated. The viewBox keeps the chart inside the screen before the first measure.
  const ref = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect()
    if (!el) return
    setW(el.clientWidth || 600)
    ro.current = new ResizeObserver(e => {
      const w = Math.round(e[0]!.contentRect.width)
      if (w) setW(w)
    })
    ro.current.observe(el)
  }, [])
  const bs = buckets(v, day).map(b => {
    const a = inRange(list, b.from, b.to)
    return {
      ...b,
      parts: subjects
        .map(s => ({
          s,
          h:
            sum(
              a.filter(e => e.subject_id === s.id),
              e => e.duration_ms,
            ) /
            36e5 /
            b.days,
        }))
        .filter(p => p.h > 0),
    }
  })
  const tot = bs.map(b => sum(b.parts, p => p.h))
  const avg = v === 'd' ? bs.map((_, i) => (i < 6 ? null : sum(tot.slice(i - 6, i + 1), x => x) / 7)) : []
  const top = Math.max(1, goalH, ...tot) * 1.12,
    step = top > 6 ? 2 : 1
  const y = (h: number) => H - B - (h / top) * (H - B - 10),
    bw = (W - L - 4) / bs.length,
    x = (i: number) => L + i * bw
  const every = Math.ceil(bs.length / Math.max(2, Math.floor((W - L) / 56)))
  return (
    <div ref={ref} className="fig" style={{ height: H }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        preserveAspectRatio="none"
        role="img"
        aria-label={'Net hours per day: ' + bs.map((b, i) => b.title + ' ' + hm(tot[i]! * 36e5)).join(', ')}
      >
        {Array.from({ length: Math.floor(top / step) + 1 }, (_, k) => k * step).map(h => (
          <g key={h}>
            <line x1={L} x2={W} y1={y(h)} y2={y(h)} stroke="var(--line)" />
            <text x={0} y={y(h) + 4}>
              {h}h
            </text>
          </g>
        ))}
        {bs.map((b, i) => {
          let acc = 0
          return (
            <g key={b.from}>
              {b.parts.map(p => {
                const y0 = y(acc),
                  y1 = y((acc += p.h))
                return (
                  <rect
                    key={p.s.id}
                    x={x(i) + bw * 0.14}
                    width={bw * 0.72}
                    y={y1}
                    height={Math.max(0, y0 - y1 - 1)}
                    rx={2}
                    fill={p.s.color}
                  />
                )
              })}
              <rect x={x(i)} width={bw} y={0} height={H - B} fill="transparent">
                <title>
                  {b.title}: {hm(tot[i]! * 36e5)}
                  {v === 'd' ? '' : ' per day'}
                  {b.parts.map(p => '\n' + p.s.name + ' ' + hm(p.h * 36e5))}
                </title>
              </rect>
              {i % every === (bs.length - 1) % every && (
                <text
                  x={i === bs.length - 1 ? W - 2 : x(i) + bw / 2}
                  y={H - 6}
                  textAnchor={i === bs.length - 1 ? 'end' : 'middle'}
                >
                  {b.label}
                </text>
              )}
            </g>
          )
        })}
        {goalH > 0 && (
          <>
            <line
              x1={L}
              x2={W}
              y1={y(goalH)}
              y2={y(goalH)}
              stroke="var(--ink)"
              strokeDasharray="6 5"
              strokeWidth={1.5}
            />
            <text x={W - 4} y={y(goalH) - 6} textAnchor="end" style={{ fill: 'var(--ink)' }}>
              goal {hm(goalH * 36e5)}
            </text>
          </>
        )}
        {avg.some(a => a !== null) && (
          <path
            d={avg
              .map((a, i) =>
                a === null ? '' : `${avg.slice(0, i).some(z => z !== null) ? 'L' : 'M'}${x(i) + bw / 2} ${y(a)}`,
              )
              .join('')}
            fill="none"
            stroke="var(--avg)"
            strokeWidth={2.5}
          />
        )}
      </svg>
    </div>
  )
}

/** Home screen progress: net hours per day and whether the pace holds. */
export function Progress({ go }: { go: (h: string) => void }) {
  const d = useData(),
    day = today(),
    [v, setV] = useState<View>('d'),
    [scope, setScope] = useState<'p' | 'a'>('p')
  const useProject = scope === 'p' && d.weights.size > 0,
    subjects = useProject ? d.active : d.subjects,
    ids = new Set(subjects.map(s => s.id))
  const all = d.entries.filter(e => ids.has(e.subject_id)),
    T = totals(all),
    goal = d.settings.daily_goal_min * 60000
  const wk = monday(day),
    week = inRange(all, wk, day),
    wms = sum(week, e => e.duration_ms),
    lms = sum(inRange(all, addDays(wk, -7), addDays(wk, -1)), e => e.duration_ms),
    diff = wms - lms
  const last7 = sum(inRange(all, addDays(day, -6), day), e => e.duration_ms) / 7
  const days30 = daysBetween(addDays(day, -29), day),
    hit = goal
      ? days30.filter(
          x =>
            sum(
              all.filter(e => e.study_day === x),
              e => e.duration_ms,
            ) >= goal,
        ).length
      : 0
  const W = sum([...d.weights.values()], x => x)
  const of = (a: Entry[], id: string) =>
      sum(
        a.filter(e => e.subject_id === id),
        e => e.duration_ms,
      ),
    todayL = inRange(all, day, day),
    monthL = inRange(all, monthStart(monthOf(day)), day)
  const rows = subjects
    .map(s => ({ s, t: of(all, s.id), w: of(week, s.id), h: of(todayL, s.id), m: of(monthL, s.id) }))
    .filter(r => r.t || !r.s.archived)
    .sort((a, b) => b.t - a.t)
  const tot = { h: sum(todayL, e => e.duration_ms), w: wms, m: sum(monthL, e => e.duration_ms), t: T.ms }
  const mx = Math.max(1, ...rows.map(r => r.t)),
    shown = subjects.filter(s =>
      all.some(e => e.subject_id === s.id && e.study_day >= addDays(day, v === 'd' ? -29 : v === 'w' ? -83 : -365)),
    )
  return (
    <section className="box" aria-label="Progress">
      <div className="row sp">
        <h2>Your progress</h2>
        <div className="row">
          {d.weights.size > 0 && (
            <Seg
              label="Subjects"
              value={scope}
              options={[
                ['p', d.project?.name ?? 'Project'],
                ['a', 'All'],
              ]}
              onChange={setScope}
            />
          )}
        </div>
      </div>
      <Tiles
        items={[
          [hm(T.ms), 'net hours in total'],
          [hm(last7), <>per day, 7-day average{goal ? <> · goal {hm(goal)}</> : ''}</>],
          [
            hm(wms),
            <>
              this week
              {lms || wms ? (
                <>
                  {' '}
                  ·{' '}
                  <span className={diff >= 0 ? 'good' : 'alert'}>
                    {diff >= 0 ? '▲ +' : '▼ -'}
                    {hm(Math.abs(diff))}
                  </span>
                </>
              ) : (
                ''
              )}
            </>,
          ],
          [goal ? hit + ' of 30' : '–', 'days on goal (last 30)'],
          [String(streak(all, day)), 'day streak'],
        ]}
      />
      <div className="row sp mt">
        <h2>Net hours per day</h2>
        <Seg
          label="Chart period"
          value={v}
          options={[
            ['d', '30 days'],
            ['w', '12 weeks'],
            ['m', '12 months'],
          ]}
          onChange={setV}
        />
      </div>
      <p className="mut">
        {v === 'd'
          ? 'Each bar is one day, colored by subject.'
          : 'Each bar is the average per day in that period, to compare with the goal.'}{' '}
        Dashed line: daily goal.
        {v === 'd' ? ' Yellow line: 7-day average. When it stays near the goal, your pace is holding.' : ''}{' '}
        <button className="link" onClick={() => go('settings')}>
          Change goal
        </button>
      </p>
      <StackChart v={v} list={all} subjects={subjects} goalH={goal / 36e5} />
      <div className="leg">
        {shown.map(x => (
          <span key={x.id}>
            <Dot s={x} />
            {x.name}
          </span>
        ))}
      </div>
      <h2 className="mt">Net hours by subject</h2>
      <table className="mt">
        <thead>
          <tr>
            <th>Subject</th>
            <th className="n">Today</th>
            <th className="n">Week</th>
            <th className="n">Month</th>
            <th className="n">Total</th>
            <th className="hide wide" />
            {useProject && W > 0 && <th className="n hide">Real / target</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.s.id}>
              <td>
                <Dot s={r.s} />
                {r.s.name}
              </td>
              <td className="n">{r.h ? hm(r.h) : '–'}</td>
              <td className="n">{r.w ? hm(r.w) : '–'}</td>
              <td className="n">{r.m ? hm(r.m) : '–'}</td>
              <td className="n">
                <b>{hm(r.t)}</b>
              </td>
              <td className="hide wide">
                <Bar value={r.t / mx} color={r.s.color} />
              </td>
              {useProject && W > 0 && (
                <td className="n hide">
                  {T.ms ? pct(r.t / T.ms) : '–'} / {d.weights.has(r.s.id) ? pct(d.weights.get(r.s.id)! / W) : '–'}
                </td>
              )}
            </tr>
          ))}
          <tr className="total">
            <td>Total</td>
            <td className="n">{hm(tot.h)}</td>
            <td className="n">{hm(tot.w)}</td>
            <td className="n">{hm(tot.m)}</td>
            <td className="n">{hm(tot.t)}</td>
            <td className="hide wide" />
            {useProject && W > 0 && <td className="hide" />}
          </tr>
        </tbody>
      </table>
      <p className="mt">
        <button onClick={() => go('dashboard')}>Open full dashboard</button>
      </p>
    </section>
  )
}
