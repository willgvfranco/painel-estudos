import { useState } from 'react'
import { useData } from '../ui/data'
import type { Exam } from '../domain/types'
import { Bar, Dot, LineChart, Seg, Select, SubjectChips, SubjectName, Tiles } from '../ui/kit'
import {
  accDelta,
  balance,
  groupBy,
  hm,
  inRange,
  lastNotes,
  matches,
  metricOf,
  noFilter,
  pct,
  prevRange,
  series,
  sum,
  totals,
  type Filter,
  type Metric,
  type Totals,
} from '../domain/stats'
import {
  addDays,
  addMonths,
  daysBetween,
  DOW,
  hourOf,
  isDay,
  longDay,
  monthEnd,
  monthName,
  monthOf,
  monthStart,
  short,
  today,
  weekday,
} from '../domain/dates'

/** What the dashboard looks at: one project (its subjects and weights) or everything. */
interface Scope {
  project: Exam | null
  /** Subject ids of the project; null = every subject. */
  ids: Set<string> | null
  weights: Map<string, number>
}
function useScope(id: string): Scope {
  const d = useData(),
    project = d.exams.find(e => e.id === id) ?? null
  const links = project ? d.links.filter(l => l.exam_id === project.id) : []
  // Same rule as data.tsx: a project without subjects shows everything.
  return {
    project,
    ids: links.length ? new Set(links.map(l => l.subject_id)) : null,
    weights: new Map(links.map(l => [l.subject_id, l.weight])),
  }
}

export function Dashboard() {
  const d = useData(),
    [v, set] = useState<'s' | 't'>('s'),
    [p, setP] = useState(d.project?.id ?? ''),
    scope = useScope(p)
  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <Seg
          label="View"
          value={v}
          options={[
            ['s', 'Summary'],
            ['t', 'Trends'],
          ]}
          onChange={set}
        />
        {d.exams.length > 0 && (
          <Select
            label="Project"
            value={p}
            onChange={setP}
            options={[['', 'All projects'], ...d.exams.map(e => [e.id, e.name] as [string, string])]}
          />
        )}
      </div>
      {v === 's' ? <Summary key={p} scope={scope} /> : <Trends key={p} scope={scope} />}
    </>
  )
}
export const useSubjectOptions = (): [string, string][] => [
  ['', 'All subjects'],
  ...useData().subjects.map(x => [x.id, x.name + (x.archived ? ' (archived)' : '')] as [string, string]),
]
const nice = (v: number, s: number) => Math.max(s, Math.ceil(v / s) * s)

const inScope = (sc: Scope) => (e: { subject_id: string }) => !sc.ids || sc.ids.has(e.subject_id)

function Summary({ scope }: { scope: Scope }) {
  const d = useData(),
    [m, setM] = useState(monthOf(today())),
    [s, setS] = useState(''),
    subOpts = useSubjectOptions().filter(([id]) => !id || inScope(scope)({ subject_id: id }))
  const first = d.entries.reduce((x, e) => (e.study_day < x ? e.study_day : x), today()),
    months: string[] = []
  for (let k = monthOf(today()); k >= monthOf(first); k = addMonths(k, -1)) months.push(k)
  const f: Filter = { ...noFilter(), subjects: new Set(s ? [s] : []) }
  const all = d.entries.filter(inScope(scope)).filter(e => matches(e, f, d.groupOf)),
    L = inRange(all, monthStart(m), monthEnd(m)),
    t = totals(L)
  const notes = lastNotes(all),
    left = d.subjects.filter(x => !x.archived && notes.has(x.id))
  const bal = balance(L, scope.weights).sort((a, b) => d.subj.get(a.subject_id)!.sort - d.subj.get(b.subject_id)!.sort)
  const late = bal.filter(b => b.late).sort((a, b) => b.goal - b.real - (a.goal - a.real)),
    mx = Math.max(0.3, ...bal.map(b => Math.max(b.goal, b.real)))
  const days = daysBetween(monthStart(m), monthEnd(m)),
    per = days.map(x => L.filter(e => e.study_day === x)),
    top = Math.max(1, ...per.map(a => sum(a, e => e.duration_ms)))
  const heat = [0, 1, 2, 3, 4, 5].map(b =>
      DOW.map((_, w) =>
        sum(
          L.filter(e => weekday(e.study_day) === w && Math.floor(hourOf(e.started_at) / 4) === b),
          e => e.duration_ms,
        ),
      ),
    ),
    hx = Math.max(1, ...heat.flat())
  const from = addDays(today(), -69),
    week = (k: Metric) => series(inRange(all, from, today()), from, today(), k).points,
    H = week('h')
  const title = s
    ? d.subj.get(s)!.name
    : late.length
      ? 'Behind on ' +
        late
          .slice(0, 2)
          .map(b => d.subj.get(b.subject_id)!.name)
          .join(' and ')
      : t.ms
        ? 'On track this month'
        : 'No study time this month'
  return (
    <>
      <h1>{title}</h1>
      <div className="row">
        <Select label="Month" value={m} onChange={setM} options={months.map(k => [k, monthName(k)])} />
        <Select label="Subject" value={s} onChange={setS} options={subOpts} />
        <button onClick={() => setS('')}>Clear</button>
      </div>
      <Tiles
        items={[
          [hm(t.ms), 'net hours'],
          [String(t.days), 'days studied'],
          [hm(t.perDay), 'average per study day'],
          [String(t.q), 'questions'],
          [pct(t.acc), 'overall accuracy'],
        ]}
      />
      <section className="box">
        <h2>Where you left off</h2>
        {left.length ? (
          <ul className="notes">
            {left.map(x => {
              const e = notes.get(x.id)!
              return (
                <li key={x.id}>
                  <span className="nm">
                    <Dot s={x} />
                    {x.name}
                  </span>
                  <span className="tx" title={e.note}>
                    {e.note}
                  </span>
                  <span className="mut">{short(e.study_day)}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="hint">
            When you save a session, write where you stopped (e.g. “PDF summary, page 4”). The latest note of each
            subject shows up here.
          </p>
        )}
      </section>
      {s ? (
        <p className="mut mt">Target vs. real compares all subjects. Clear the subject filter to see the balance.</p>
      ) : (
        <section className="box">
          <h2>{scope.project ? 'Balance between subjects: ' + scope.project.name : 'Hours by subject'}</h2>
          <p className="mut">
            {scope.weights.size
              ? 'Bar: real time. White mark: target from the project weight. Subjects outside the project show –.'
              : 'Pick a project to compare each subject with its target.'}
          </p>
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th className="hide wide">Target vs. real</th>
                <th className="n">Hours</th>
                <th className="n">Target</th>
                <th className="n">Real</th>
                <th className="n hide">Questions</th>
                <th className="n">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {bal.map(b => (
                <tr key={b.subject_id}>
                  <td>
                    <SubjectName id={b.subject_id} />
                  </td>
                  <td className="hide wide">
                    <Bar value={b.real / mx} mark={b.goal / mx} color={d.subj.get(b.subject_id)!.color} />
                  </td>
                  <td className="n">{hm(b.t.ms)}</td>
                  <td className="n">{b.weight ? pct(b.goal) : '–'}</td>
                  <td className={'n' + (b.late ? ' alert' : '')}>
                    {b.late ? '▼ ' : ''}
                    {b.weight ? pct(b.real) : '–'}
                  </td>
                  <td className="n hide">{b.t.q}</td>
                  <td className="n">{pct(b.t.acc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="box">
        <h2>Hours per day</h2>
        {!t.ms && (
          <p className="hint">
            No study time in {monthName(m)}
            {s ? ' for this subject' : ''} yet. <a href="#study">Start the timer</a> and your days show up here.
          </p>
        )}
        <div
          className="days"
          role="img"
          aria-label={`Hours per day in ${monthName(m)}: ${hm(t.ms)} over ${t.days} days studied`}
        >
          {per.map((a, i) => {
            const g = d.subjects
              .map(x => ({
                x,
                ms: sum(
                  a.filter(e => e.subject_id === x.id),
                  e => e.duration_ms,
                ),
              }))
              .filter(y => y.ms)
            return (
              <div
                key={days[i]}
                title={
                  longDay(days[i]!) +
                  ': ' +
                  hm(sum(a, e => e.duration_ms)) +
                  g.map(y => '\n' + y.x.name + ' ' + hm(y.ms)).join('')
                }
              >
                {g.map(y => (
                  <i key={y.x.id} style={{ height: (y.ms / top) * 90 + '%', background: y.x.color }} />
                ))}
              </div>
            )
          })}
        </div>
        <div className="dl" aria-hidden="true">
          {days.map((x, i) => (
            <span key={x}>{i % 5 ? '' : i + 1}</span>
          ))}
        </div>
        <div className="leg">
          {d.subjects
            .filter(x => L.some(e => e.subject_id === x.id))
            .map(x => (
              <span key={x.id}>
                <Dot s={x} />
                {x.name}
              </span>
            ))}
        </div>
      </section>
      <div className="two">
        <section className="box">
          <h2>Hours per week</h2>
          <p className="mut">Last 10 weeks. The current week may be incomplete.</p>
          <LineChart
            label="Hours per week"
            points={H}
            max={nice(Math.max(0, ...H.map(p => p.value ?? 0)), 4)}
            format={v => Math.round(v * 10) / 10 + 'h'}
            color="var(--chart-1)"
          />
        </section>
        <section className="box">
          <h2>Accuracy per week</h2>
          <p className="mut">Weeks without questions are left out.</p>
          <LineChart label="Accuracy per week" points={week('acc')} max={1} format={pct} color="var(--chart-2)" />
        </section>
      </div>
      <div className="two">
        <section className="box" style={{ gridColumn: '1 / -1' }}>
          <h2>When you study</h2>
          <p className="mut">Brighter means more hours.</p>
          <div
            className="heat"
            role="img"
            aria-label={'Study hours by weekday and time of day, ' + monthName(m) + (t.ms ? '' : ': no data')}
          >
            <span />
            {DOW.map(x => (
              <span key={x}>{x[0]}</span>
            ))}
            {heat.flatMap((r, b) => [
              <span key={b}>{b * 4}h</span>,
              ...r.map((v, i) => (
                <i
                  key={b + '-' + i}
                  title={hm(v)}
                  style={{ background: `color-mix(in srgb,var(--heat) ${Math.round((v / hx) * 100)}%,var(--heat-0))` }}
                />
              )),
            ])}
          </div>
        </section>
      </div>
    </>
  )
}

function Trends({ scope }: { scope: Scope }) {
  const d = useData(),
    now = today(),
    [preset, setPreset] = useState('30'),
    [from, setFrom] = useState(addDays(now, -29)),
    [to, setTo] = useState(now),
    [f, setF] = useState<Filter>(noFilter()),
    [by, setBy] = useState('subject'),
    [met, setMet] = useState<Metric>('acc'),
    [row, setRow] = useState('')
  const firstDay = d.entries.reduce((x, e) => (e.study_day < x ? e.study_day : x), now)
  const period = (p: string) => {
    const m = monthOf(now),
      last = addMonths(m, -1)
    setPreset(p)
    setTo(p === 'prev' ? monthEnd(last) : now)
    setFrom(
      p === '7'
        ? addDays(now, -6)
        : p === '30'
          ? addDays(now, -29)
          : p === 'month'
            ? monthStart(m)
            : p === 'prev'
              ? monthStart(last)
              : firstDay,
    )
  }
  const ok = d.entries.filter(inScope(scope)).filter(e => matches(e, f, d.groupOf)),
    L = inRange(ok, from, to),
    pr = prevRange(from, to),
    full = pr.from >= firstDay,
    P = full ? inRange(ok, pr.from, pr.to) : [],
    t = totals(L),
    pt = totals(P)
  const G = groupBy(L, by, d.groupOf),
    PG = groupBy(P, by, d.groupOf),
    time = by === 'week' || by === 'month',
    MN = { acc: 'Accuracy', h: 'Hours', q: 'Questions' }[met]
  const rows = [...G]
      .map(([k, a]) => ({ k, t: totals(a) }))
      .sort((x, y) => (time ? (x.k < y.k ? -1 : 1) : (metricOf(x.t, met) ?? 1e15) - (metricOf(y.t, met) ?? 1e15))),
    sel = G.has(row) ? row : ''
  const name = (k: string) =>
    k
      .split('|')
      .map(p => {
        const id = p.slice(2)
        return p[0] === 's'
          ? d.subj.get(id)?.name
          : p[0] === 't'
            ? (d.tag.get(id)?.name ?? 'No tag')
            : p[0] === 'w'
              ? 'Week of ' + short(id)
              : monthName(id)
      })
      .join(', ')
  const subjOf = (k: string) => d.subj.get(k.slice(2).split('|')[0]!)
  const ser = series(sel ? G.get(sel)! : L, from, to, met),
    mx = Math.max(0, ...ser.points.map(p => p.value ?? 0)),
    color = sel.startsWith('s:') ? subjOf(sel)!.color : 'var(--chart-1)'
  const delta = (a: Totals, b: Totals) => {
    const x = full ? accDelta(a, b) : null
    return x === null ? (
      '–'
    ) : (
      <span className={x > 0 ? 'good' : x < 0 ? 'alert' : ''}>
        {x > 0 ? '▲ +' : x < 0 ? '▼ ' : ''}
        {x} pts
      </span>
    )
  }
  const BY: [string, string][] = [
    ['subject', 'Subject'],
    ['week', 'Week'],
    ['month', 'Month'],
  ]
  const active = f.subjects.size + (f.onlyQuestions ? 1 : 0)
  return (
    <>
      <h1>Trends</h1>
      <section className="box">
        <div className="row">
          <Seg
            label="Period"
            value={preset}
            options={[
              ['7', '7 days'],
              ['30', '30 days'],
              ['month', 'This month'],
              ['prev', 'Last month'],
              ['all', 'All time'],
            ]}
            onChange={period}
          />
          <input
            type="date"
            aria-label="From"
            value={from}
            onChange={e => {
              const v = e.target.value
              if (!isDay(v)) return
              setFrom(v)
              if (v > to) setTo(v)
              setPreset('')
            }}
          />
          <input
            type="date"
            aria-label="To"
            value={to}
            onChange={e => {
              const v = e.target.value
              if (!isDay(v)) return
              setTo(v)
              if (v < from) setFrom(v)
              setPreset('')
            }}
          />
        </div>
        <details className="mt">
          <summary>Filter subjects ({active} active)</summary>
          <SubjectChips value={f.subjects} onChange={subjects => setF({ ...f, subjects })} />
          <div className="row mt">
            <button aria-pressed={f.onlyQuestions} onClick={() => setF({ ...f, onlyQuestions: !f.onlyQuestions })}>
              Only sessions with questions
            </button>
          </div>
        </details>
        <div className="row mt">
          <label>
            Group by
            <select
              value={by}
              onChange={e => {
                setBy(e.target.value)
                setRow('')
              }}
            >
              {BY.map(([v, x]) => (
                <option key={v} value={v}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label>
            Chart and order
            <select value={met} onChange={e => setMet(e.target.value as Metric)}>
              <option value="acc">Accuracy</option>
              <option value="h">Hours</option>
              <option value="q">Questions</option>
            </select>
          </label>
          <button
            onClick={() => {
              setF(noFilter())
              setRow('')
            }}
          >
            Clear filters
          </button>
        </div>
      </section>
      <Tiles
        items={[
          [pct(t.acc), <>accuracy {delta(t, pt)}</>],
          [String(t.q), `questions, ${t.q - t.correct} wrong`],
          [hm(t.ms), 'hours ' + (full ? (t.ms >= pt.ms ? '+' : '-') + hm(Math.abs(t.ms - pt.ms)) : '')],
          [
            t.ms ? (t.q / (t.ms / 36e5)).toLocaleString('en', { maximumFractionDigits: 1 }) : '–',
            'questions per study hour',
          ],
          [String(t.days), 'days studied'],
        ]}
      />
      <p className="mut mt">
        {full ? `Compared with ${short(pr.from)} – ${short(pr.to)}.` : 'No complete previous period to compare.'}
      </p>
      <section className="box">
        <div className="row sp">
          <h2>
            {MN}: {sel ? name(sel) : 'filtered total'}
          </h2>
          {sel && <button onClick={() => setRow('')}>Show total</button>}
        </div>
        <LineChart
          label={MN}
          points={ser.points}
          max={met === 'acc' ? 1 : nice(mx, met === 'h' ? 4 : 20)}
          format={met === 'acc' ? pct : v => String(Math.round(v * 10) / 10) + (met === 'h' ? 'h' : '')}
          color={color}
        />
      </section>
      <section className="box">
        <h2>By {BY.find(x => x[0] === by)?.[1].toLowerCase()}</h2>
        <p className="mut">{time ? 'In date order.' : 'Lowest first.'} Tap a row to chart it.</p>
        {rows.length ? (
          <table className="ev">
            <thead>
              <tr>
                <th>Group</th>
                <th className="n">Hours</th>
                <th className="n">Done</th>
                <th className="n hide">Correct</th>
                <th className="n">Accuracy</th>
                {!time && <th className="n">Change</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.k} style={r.k === sel ? { background: 'var(--s2)' } : undefined}>
                  <td>
                    <button
                      className="rowbtn"
                      aria-pressed={r.k === sel}
                      onClick={() => setRow(r.k === sel ? '' : r.k)}
                    >
                      {r.k[0] === 's' && <Dot s={subjOf(r.k)} />}
                      {name(r.k)}
                    </button>
                  </td>
                  <td className="n">{hm(r.t.ms)}</td>
                  <td className="n">{r.t.q}</td>
                  <td className="n hide">{r.t.correct}</td>
                  <td className="n">
                    {pct(r.t.acc)}
                    {r.t.q > 0 && r.t.q < 20 ? ' *' : ''}
                  </td>
                  {!time && <td className="n">{delta(r.t, totals(PG.get(r.k) ?? []))}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="hint">No sessions match these filters. Try a longer period or clear the filters.</p>
        )}
        <p className="mut mt">* Fewer than 20 questions: the percentage is not reliable.</p>
      </section>
    </>
  )
}
