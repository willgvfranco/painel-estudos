import { useState } from 'react'
import { useData } from '../ui/data'
import { attempt, useOnce, checkQA, Dot } from '../ui/kit'
import { SessionRows } from '../ui/SessionRows'
import { repo } from '../core'
import { pct } from '../domain/stats'
import { isDay, today } from '../domain/dates'

type Line = { q: string; c: string }
export function Questions() {
  const d = useData(),
    [day, setDay] = useState(today()),
    [v, setV] = useState<Record<string, Line>>({}),
    [err, setErr] = useState(''),
    once = useOnce()
  const lines = d.active.map(s => ({
    s,
    l: v[s.id] ?? { q: '', c: '' },
    r: checkQA(v[s.id]?.q ?? '', v[s.id]?.c ?? ''),
  }))
  const q = lines.reduce((t, x) => t + x.r.q, 0),
    c = lines.reduce((t, x) => t + x.r.c, 0)
  const set = (id: string, k: keyof Line, x: string) =>
    setV(o => ({ ...o, [id]: { ...(o[id] ?? { q: '', c: '' }), [k]: x } }))
  const save = async () => {
    const bad = lines.find(x => x.r.error)
    if (bad) return setErr(bad.s.name + ': ' + bad.r.error)
    if (!q) return setErr('Fill in at least one subject.')
    if (!isDay(day) || day > today()) return setErr('Pick a date up to today.')
    setErr('')
    if (
      await attempt(
        () =>
          repo.addQuestions(
            day,
            lines.filter(x => x.r.q).map(x => ({ subject_id: x.s.id, questions: x.r.q, correct: x.r.c })),
            [],
          ),
        'Questions saved',
      )
    )
      setV({})
  }
  const td = d.entries.filter(e => e.questions && e.study_day === today())
  return (
    <>
      <h1>Questions answered</h1>
      <label style={{ width: 180 }}>
        Date
        <input type="date" max={today()} value={day} onChange={e => setDay(e.target.value)} />
      </label>
      <section className="box" style={{ marginTop: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th className="n">Done</th>
              <th className="n">Correct</th>
              <th className="n">Accuracy</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(({ s, l, r }) => (
              <tr key={s.id}>
                <td>
                  <Dot s={s} />
                  {s.name}
                </td>
                <td className="n">
                  <input
                    className="qi"
                    inputMode="numeric"
                    aria-label={'Done in ' + s.name}
                    value={l.q}
                    onChange={e => set(s.id, 'q', e.target.value)}
                  />
                </td>
                <td className="n">
                  <input
                    className="qi"
                    inputMode="numeric"
                    aria-label={'Correct in ' + s.name}
                    value={l.c}
                    onChange={e => set(s.id, 'c', e.target.value)}
                  />
                </td>
                <td className="n">{r.q && !r.error ? pct(r.c / r.q) : ''}</td>
              </tr>
            ))}
            <tr className="total">
              <td>Total</td>
              <td className="n">{q}</td>
              <td className="n">{c}</td>
              <td className="n" data-testid="total-acc">
                {q && c <= q ? pct(c / q) : ''}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="alert" role="alert">
          {err}
        </p>
        <button className="pri" onClick={once(save)}>
          Save questions
        </button>
        <p className="mut mt">Already entered them when saving a session? Don't repeat them here.</p>
      </section>
      <section className="box">
        <h2>Logged today</h2>
        {td.length ? <SessionRows list={td} /> : <p className="mut">No questions today.</p>}
      </section>
    </>
  )
}
