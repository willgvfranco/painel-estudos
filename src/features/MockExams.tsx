import { useState } from 'react'
import { useData } from '../ui/data'
import { attempt, useOnce, checkQA, LineChart, Modal, Select, SubjectName, toast } from '../ui/kit'
import { repo } from '../core'
import { newId } from '../db/repo'
import type { MockExam } from '../domain/types'
import { pct, sum } from '../domain/stats'
import { isDay, short, today } from '../domain/dates'

export function MockExams() {
  const d = useData(),
    [ed, setEd] = useState<MockExam | 'new' | null>(null),
    [id, setId] = useState(''),
    [s, setS] = useState(d.active[0]!.id)
  const list = d.mocks.map(m => {
    const r = d.results.filter(x => x.mock_exam_id === m.id),
      q = sum(r, x => x.questions),
      c = sum(r, x => x.correct)
    return { m, r, q, c, acc: q ? c / q : null }
  })
  const cur = list.find(x => x.m.id === id) ?? list.at(-1),
    scored = list.filter(x => x.acc !== null)
  const worst = cur ? [...cur.r].sort((a, b) => a.correct / a.questions - b.correct / b.questions) : []
  return (
    <>
      <div className="row sp">
        <h1>
          {scored.length > 1 ? `Score went from ${pct(scored[0]!.acc)} to ${pct(scored.at(-1)!.acc)}` : 'Mock exams'}
        </h1>
        <button className="pri" onClick={() => setEd('new')}>
          New mock exam
        </button>
      </div>
      {!cur ? (
        <section className="box empty">
          <h2>No mock exams yet</h2>
          <p className="mut">Log a practice test by subject to see your score trend and your weakest subjects.</p>
          <button className="pri" onClick={() => setEd('new')}>
            New mock exam
          </button>
        </section>
      ) : (
        <>
          <div className="two">
            <section className="box">
              <h2>Total score</h2>
              <LineChart
                label="Total score"
                points={list.map(x => ({ label: short(x.m.date), value: x.acc }))}
                max={1}
                format={pct}
                color="var(--chart-1)"
              />
            </section>
            <section className="box">
              <h2>Score by subject</h2>
              <Select label="Subject" value={s} onChange={setS} options={d.subjects.map(x => [x.id, x.name])} />
              <LineChart
                label="Subject score"
                points={list.map(x => {
                  const r = x.r.find(y => y.subject_id === s)
                  return { label: short(x.m.date), value: r ? r.correct / r.questions : null }
                })}
                max={1}
                format={pct}
                color={d.subj.get(s)?.color ?? 'var(--chart-1)'}
              />
            </section>
          </div>
          <div className="two">
            <section className="box">
              <h2>All mock exams</h2>
              <table>
                <tbody>
                  {[...list].reverse().map(x => (
                    <tr key={x.m.id}>
                      <td>
                        <button aria-pressed={x.m.id === cur.m.id} onClick={() => setId(x.m.id)}>
                          {x.m.name}
                        </button>
                      </td>
                      <td className="hide">{short(x.m.date)}</td>
                      <td className="n">
                        {x.c}/{x.q}
                      </td>
                      <td className="n">{pct(x.acc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="box" data-testid="mock-detail">
              <div className="row sp">
                <h2>{cur.m.name}</h2>
                <button onClick={() => setEd(cur.m)}>Edit</button>
              </div>
              <p className="mut">
                From weakest to strongest subject.{cur.m.board && ' ' + cur.m.board + '.'}
                {cur.m.duration_min ? ` ${cur.m.duration_min}-minute exam.` : ''}
              </p>
              <table>
                <tbody>
                  {worst.map((r, i) => {
                    const low = i < 2 && r.correct < r.questions
                    return (
                      <tr key={r.id}>
                        <td>
                          <SubjectName id={r.subject_id} />
                        </td>
                        <td className="n">
                          {r.correct}/{r.questions}
                        </td>
                        <td className={'n' + (low ? ' alert' : '')}>
                          {low ? '▼ ' : ''}
                          {pct(r.correct / r.questions)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
      {ed && <Editor mock={ed === 'new' ? undefined : ed} onClose={() => setEd(null)} />}
    </>
  )
}
function Editor({ mock, onClose }: { mock?: MockExam; onClose: () => void }) {
  const d = useData(),
    old = d.results.filter(r => r.mock_exam_id === mock?.id)
  const [name, setName] = useState(mock?.name ?? ''),
    [date, setDate] = useState(mock?.date ?? today()),
    [board, setBoard] = useState(mock?.board ?? ''),
    [min, setMin] = useState(mock ? String(mock.duration_min) : ''),
    [err, setErr] = useState(''),
    once = useOnce()
  const [v, setV] = useState<Record<string, { q: string; c: string }>>(() =>
    Object.fromEntries(old.map(r => [r.subject_id, { q: String(r.questions), c: String(r.correct) }])),
  )
  const lines = d.subjects
      .filter(s => !s.archived || v[s.id])
      .map(s => ({ s, ...(v[s.id] ?? { q: '', c: '' }), r: checkQA(v[s.id]?.q ?? '', v[s.id]?.c ?? '') })),
    q = sum(lines, x => x.r.q),
    c = sum(lines, x => x.r.c)
  const save = async () => {
    const bad = lines.find(x => x.r.error)
    if (!name.trim()) return setErr('Enter a name.')
    if (!isDay(date)) return setErr('Enter the date.')
    if (!/^\d{0,4}$/.test(min.trim())) return setErr('Exam length in minutes.')
    if (bad) return setErr(bad.s.name + ': ' + bad.r.error)
    if (!q) return setErr('Fill in at least one subject.')
    const m = {
      id: mock?.id ?? newId(),
      exam_id: mock ? mock.exam_id : d.settings.active_exam_id,
      name: name.trim(),
      date,
      board: board.trim(),
      duration_min: Number(min || 0),
    }
    if (
      await attempt(
        () =>
          repo.saveMock(
            m,
            lines.map(x => ({ subject_id: x.s.id, questions: x.r.q, correct: x.r.c })),
          ),
        'Mock exam saved',
      )
    )
      onClose()
  }
  const remove = async () => {
    if (!mock || !(await attempt(() => repo.removeMock(mock.id)))) return
    onClose()
    toast('Mock exam deleted', {
      label: 'Undo',
      run: () =>
        void attempt(() =>
          repo.saveMock(
            { ...mock, deleted_at: null },
            old.map(r => ({ subject_id: r.subject_id, questions: r.questions, correct: r.correct })),
          ),
        ),
    })
  }
  return (
    <Modal title={mock ? 'Edit mock exam' : 'New mock exam'} onClose={onClose}>
      <label>
        Name
        <input value={name} maxLength={80} onChange={e => setName(e.target.value)} />
      </label>
      <div className="row">
        <label className="field">
          Date
          <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        </label>
        <label className="field">
          Exam minutes
          <input inputMode="numeric" value={min} onChange={e => setMin(e.target.value)} />
        </label>
      </div>
      <label>
        Board or source (optional)
        <input value={board} maxLength={60} onChange={e => setBoard(e.target.value)} />
      </label>
      <table>
        <thead>
          <tr>
            <th>Subject</th>
            <th className="n">Questions</th>
            <th className="n">Correct</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(x => (
            <tr key={x.s.id}>
              <td>{x.s.name}</td>
              {(['q', 'c'] as const).map(k => (
                <td className="n" key={k}>
                  <input
                    className="qi"
                    inputMode="numeric"
                    aria-label={(k === 'q' ? 'Questions in ' : 'Correct in ') + x.s.name}
                    value={x[k]}
                    onChange={e =>
                      setV(o => ({ ...o, [x.s.id]: { ...(o[x.s.id] ?? { q: '', c: '' }), [k]: e.target.value } }))
                    }
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <b>
          Total: {c}/{q}
          {q ? ', ' + pct(c / q) : ''}
        </b>
      </p>
      <p className="alert" role="alert">
        {err}
      </p>
      <div className="row">
        <button className="pri" onClick={once(save)}>
          Save
        </button>
        {mock && <button onClick={remove}>Delete</button>}
        <button onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  )
}
