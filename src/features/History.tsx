import { useState } from 'react'
import { useData } from '../ui/data'
import { Seg, Select, SubjectName } from '../ui/kit'
import { SessionRows } from '../ui/SessionRows'
import { SessionEditor } from '../ui/SessionEditor'
import { useSubjectOptions } from './Dashboard'
import { groupBy, hm, inRange, pct, totals, type Entry } from '../domain/stats'
import {
  addDays,
  addMonths,
  daysBetween,
  DOW,
  longDay,
  monday,
  monthEnd,
  monthName,
  monthOf,
  monthStart,
  today,
  weekday,
} from '../domain/dates'

export function History({ go }: { go: (h: string) => void }) {
  const d = useData(),
    [v, setV] = useState<'list' | 'week' | 'month'>('week'),
    [ref, setRef] = useState(today()),
    [day, setDay] = useState(today()),
    [s, setS] = useState(''),
    [n, setN] = useState(30),
    [add, setAdd] = useState(false),
    subOpts = useSubjectOptions()
  const all = s ? d.entries.filter(e => e.subject_id === s) : d.entries
  const from = v === 'week' ? monday(ref) : monthStart(monthOf(ref)),
    to = v === 'week' ? addDays(from, 6) : monthEnd(monthOf(ref)),
    L = v === 'list' ? all : inRange(all, from, to),
    days = daysBetween(from, to),
    on = (x: string) => L.filter(e => e.study_day === x)
  const subj = (a: Entry[]) =>
      [...groupBy(a, 'subject', d.groupOf)]
        .map(([k, x]) => ({ id: k.slice(2), a: x, t: totals(x) }))
        .sort((x, y) => y.t.ms - x.t.ms || y.t.q - x.t.q),
    G = subj(L),
    color = (id: string) => ({ ['--c' as string]: d.subj.get(id)!.color })
  const move = (k: number) => {
    const r = k === 0 ? today() : v === 'week' ? addDays(ref, 7 * k) : monthStart(addMonths(monthOf(ref), k))
    setRef(r)
    setDay(r)
  }
  return (
    <>
      <div className="row sp">
        <h1>History</h1>
        <div className="row">
          <button onClick={() => setAdd(true)}>New session</button>
          <button onClick={() => go('settings')}>Backup</button>
        </div>
      </div>
      <div className="row">
        <Seg
          label="View"
          value={v}
          options={[
            ['list', 'List'],
            ['week', 'Week'],
            ['month', 'Month'],
          ]}
          onChange={setV}
        />
        <Select label="Subject" value={s} onChange={setS} options={subOpts} />
      </div>
      {v !== 'list' && (
        <div className="row mt">
          <button aria-label="Previous period" onClick={() => move(-1)}>
            ‹
          </button>
          <b aria-live="polite">{v === 'week' ? longDay(from) + ' – ' + longDay(to) : monthName(monthOf(ref))}</b>
          <button aria-label="Next period" onClick={() => move(1)}>
            ›
          </button>
          <button onClick={() => move(0)}>Today</button>
        </div>
      )}
      {v === 'list' && (
        <>
          <p className="mut mt">
            {L.length} sessions, showing {Math.min(n, L.length)}
          </p>
          <section className={'box' + (L.length ? '' : ' empty')}>
            {L.length ? (
              <SessionRows list={L.slice(0, n)} />
            ) : (
              <>
                <h2>No sessions yet</h2>
                <p className="mut">
                  {s
                    ? 'Nothing logged for this subject. Pick another subject or log a session by hand.'
                    : 'Sessions you save from the timer show up here. Studied away from the app? Log it by hand.'}
                </p>
                <button className="pri" onClick={() => setAdd(true)}>
                  New session
                </button>
              </>
            )}
            {L.length > n && (
              <p className="mt">
                <button onClick={() => setN(n + 50)}>Show more</button>
              </p>
            )}
          </section>
        </>
      )}
      {v === 'week' && (
        <section className="box wk">
          <table className="hide">
            <thead>
              <tr>
                <th>Subject</th>
                {days.map((x, i) => (
                  <th className="n" key={x}>
                    {DOW[i]} {Number(x.slice(8))}
                  </th>
                ))}
                <th className="n">Total</th>
              </tr>
            </thead>
            <tbody>
              {G.map(g => (
                <tr key={g.id}>
                  <td>
                    <SubjectName id={g.id} />
                  </td>
                  {days.map(x => {
                    const t = totals(g.a.filter(e => e.study_day === x))
                    return (
                      <td className="n" key={x}>
                        {t.n > 0 && (
                          <span className="cell" style={color(g.id)}>
                            {hm(t.ms)}
                            {t.q > 0 && (
                              <>
                                <br />
                                <small>{pct(t.acc)}</small>
                              </>
                            )}
                          </span>
                        )}
                      </td>
                    )
                  })}
                  <td className="n">
                    <b>{hm(g.t.ms)}</b>
                    <br />
                    <small>{pct(g.t.acc)}</small>
                  </td>
                </tr>
              ))}
              <tr className="total">
                <td>Day total</td>
                {days.map(x => {
                  const t = totals(on(x))
                  return (
                    <td className="n" key={x}>
                      {hm(t.ms)}
                      <br />
                      <small>{pct(t.acc)}</small>
                    </td>
                  )
                })}
                <td className="n">
                  {hm(totals(L).ms)}
                  <br />
                  <small>{pct(totals(L).acc)}</small>
                </td>
              </tr>
            </tbody>
          </table>
          <div className="only">
            {days.map((x, i) => (
              <div key={x}>
                <div className="row sp mt">
                  <b>
                    {DOW[i]}, {longDay(x)}
                  </b>
                  <span>{hm(totals(on(x)).ms)}</span>
                </div>
                {subj(on(x)).map(g => (
                  <div className="row sp" style={{ flexWrap: 'nowrap' }} key={g.id}>
                    <span>
                      <SubjectName id={g.id} />
                    </span>
                    <span className="n">
                      {hm(g.t.ms)}
                      {g.t.q ? `, ${g.t.correct}/${g.t.q}` : ''}
                    </span>
                  </div>
                ))}
                {!on(x).length && <span className="mut">No study</span>}
              </div>
            ))}
          </div>
        </section>
      )}
      {v === 'month' && (
        <>
          <section className="box">
            <div className="cal">
              {DOW.map(x => (
                <span key={x}>{x}</span>
              ))}
              {Array.from({ length: weekday(from) }, (_, i) => (
                <span key={'v' + i} />
              ))}
              {days.map(x => {
                const g = subj(on(x)),
                  t = totals(on(x))
                return (
                  <button
                    key={x}
                    aria-pressed={x === day}
                    aria-label={
                      longDay(x) +
                      ': ' +
                      (g.map(y => d.subj.get(y.id)!.name + ' ' + hm(y.t.ms)).join(', ') || 'no study')
                    }
                    onClick={() => setDay(x)}
                  >
                    <em>
                      <b>{Number(x.slice(8))}</b>
                      <span className="hide">{t.n ? hm(t.ms) : ''}</span>
                    </em>
                    <span className="hide">{t.q ? pct(t.acc) + ' correct' : ''}</span>
                    {g.slice(0, 3).map(y => (
                      <i key={y.id} style={color(y.id)}>
                        {d.subj.get(y.id)!.name}
                      </i>
                    ))}
                    {g.length > 3 && <span className="hide">+{g.length - 3}</span>}
                  </button>
                )
              })}
            </div>
          </section>
          {day >= from && day <= to && (
            <section className="box">
              <h2>{longDay(day)}</h2>
              {on(day).length ? <SessionRows list={on(day)} /> : <p className="mut">No study on this day.</p>}
            </section>
          )}
        </>
      )}
      {v !== 'list' && (
        <section className="box">
          <h2>Subjects in this period</h2>
          {G.length ? (
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th className="n">Days</th>
                  <th className="n hide">Sessions</th>
                  <th className="n">Hours</th>
                  <th className="n">Done</th>
                  <th className="n">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {G.map(g => (
                  <tr key={g.id}>
                    <td>
                      <SubjectName id={g.id} />
                    </td>
                    <td className="n">{g.t.days}</td>
                    <td className="n hide">{g.t.n}</td>
                    <td className="n">{hm(g.t.ms)}</td>
                    <td className="n">{g.t.q}</td>
                    <td className="n">{pct(g.t.acc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mut">No sessions in this period.</p>
          )}
          {!s && G.length > 0 && (
            <p className="mut mt">
              Not studied:{' '}
              {d.active
                .filter(x => !G.some(g => g.id === x.id))
                .map(x => x.name)
                .join(', ') || 'none'}
              .
            </p>
          )}
        </section>
      )}
      {add && <SessionEditor onClose={() => setAdd(false)} />}
    </>
  )
}
