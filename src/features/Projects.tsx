import { useState } from 'react'
import { useData, type Subject } from '../ui/data'
import { attempt, Dot, Modal, NameModal, Select, toast } from '../ui/kit'
import { repo } from '../core'
import { hm, pct, sum, totals } from '../domain/stats'
import { isDay, short } from '../domain/dates'

const WEIGHT = /^[1-9]\d{0,2}$/,
  BAD_WEIGHT = 'Weight must be a whole number from 1 to 999.'

/** A project picks subjects and gives each a weight. Hours belong to the subject and show up in every project that uses it. */
export function Projects() {
  const d = useData(),
    id = d.settings.active_exam_id ?? '',
    p = d.exams.find(e => e.id === id),
    [dlg, setDlg] = useState<'new' | 'edit' | 'rm' | null>(null)
  const W = sum([...d.weights.values()], x => x),
    inP = d.all.filter(s => d.weights.has(s.id)),
    out = d.all.filter(s => !d.weights.has(s.id))
  const hours = (s: Subject) => totals(d.entries.filter(e => e.subject_id === s.id))
  return (
    <>
      <div className="row sp">
        <h1>Projects</h1>
        <div className="row">
          {d.exams.length > 0 && (
            <Select
              label="Project"
              value={id}
              options={d.exams.map(e => [e.id, e.name])}
              onChange={v => void attempt(() => repo.setSettings({ active_exam_id: v }))}
            />
          )}
          <button className="pri" onClick={() => setDlg('new')}>
            New project
          </button>
        </div>
      </div>
      <p className="mut">
        A project groups subjects and gives each one a weight. Hours belong to the subject: if it is in two projects, it
        counts in both. The project selected here sets the subjects on Study and the targets on the Dashboard.
      </p>
      {!p ? (
        <section className="box empty">
          <h2>No project yet</h2>
          <p className="mut">Create one for an exam, a language or any goal, then add subjects with weights.</p>
          <button className="pri" onClick={() => setDlg('new')}>
            New project
          </button>
        </section>
      ) : (
        <>
          <section className="box">
            <div className="row sp">
              <div>
                <h2>{p.name}</h2>
                <p className="mut">
                  {p.exam_date ? 'Exam on ' + short(p.exam_date) + ' ' + p.exam_date.slice(0, 4) : 'No exam date'} ·{' '}
                  {inP.length} subjects · {hm(sum(inP, s => hours(s).ms))} studied
                </p>
              </div>
              <div className="row">
                <button onClick={() => setDlg('edit')}>Edit</button>
                <button onClick={() => setDlg('rm')}>Delete</button>
              </div>
            </div>
            {inP.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th className="n">Weight</th>
                    <th className="n">Target</th>
                    <th className="n">Hours</th>
                    <th className="n hide">Accuracy</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {inP.map(s => {
                    const t = hours(s)
                    return (
                      <tr key={s.id}>
                        <td>
                          <Dot s={s} />
                          {s.name}
                        </td>
                        <td className="n">
                          <Weight key={id + s.id + d.weights.get(s.id)} s={s} exam={id} value={d.weights.get(s.id)!} />
                        </td>
                        <td className="n">{pct(d.weights.get(s.id)! / W)}</td>
                        <td className="n">{hm(t.ms)}</td>
                        <td className="n hide">{pct(t.acc)}</td>
                        <td className="n">
                          <button
                            aria-label={'Remove ' + s.name + ' from project'}
                            onClick={() =>
                              attempt(
                                () => repo.setWeight(id, s.id, null),
                                s.name + ' left the project. Its hours stay with the subject.',
                              )
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              <p className="mut">No subjects in this project yet. Add some below.</p>
            )}
          </section>
          {out.length > 0 && (
            <section className="box">
              <h2>Add subjects</h2>
              <p className="mut">They join with weight 1 and bring the hours you already studied.</p>
              <table>
                <tbody>
                  {out.map(s => (
                    <tr key={s.id}>
                      <td>
                        <Dot s={s} />
                        {s.name}
                      </td>
                      <td className="n">{hm(hours(s).ms)}</td>
                      <td className="n">
                        <button
                          aria-label={'Add ' + s.name + ' to project'}
                          onClick={() => attempt(() => repo.setWeight(id, s.id, 1))}
                        >
                          Add
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
      {dlg === 'new' && (
        <NameModal
          title="New project"
          save={async n => {
            const e = await repo.addExam(n)
            await repo.setSettings({ active_exam_id: e.id })
            toast('Project created. Now add subjects.')
          }}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg === 'edit' && p && <ProjectEditor id={p.id} name={p.name} date={p.exam_date} onClose={() => setDlg(null)} />}
      {dlg === 'rm' && p && (
        <Modal title={`Delete ${p.name}?`} onClose={() => setDlg(null)}>
          <p>Only the project and its weights go away. Subjects and all hours stay.</p>
          <div className="row">
            <button
              className="pri"
              onClick={async () => {
                if (await attempt(() => repo.removeExam(p.id), 'Project deleted')) setDlg(null)
              }}
            >
              Delete
            </button>
            <button onClick={() => setDlg(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </>
  )
}
function Weight({ s, exam, value }: { s: Subject; exam: string; value: number }) {
  const old = String(value),
    [v, set] = useState(old)
  const save = () => {
    const t = v.trim()
    if (t === old) return
    if (!WEIGHT.test(t)) {
      set(old)
      return toast(BAD_WEIGHT)
    }
    void attempt(() => repo.setWeight(exam, s.id, Number(t)))
  }
  return (
    <input
      className="qi"
      inputMode="numeric"
      aria-label={'Weight of ' + s.name}
      value={v}
      onChange={e => set(e.target.value)}
      onBlur={save}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}
function ProjectEditor({
  id,
  name,
  date,
  onClose,
}: {
  id: string
  name: string
  date: string | null
  onClose: () => void
}) {
  const [n, setN] = useState(name),
    [dt, setDt] = useState(date ?? ''),
    [err, setErr] = useState('')
  const save = async () => {
    try {
      if (dt && !isDay(dt)) throw Error('Invalid date.')
      await repo.editExam(id, n, dt || null)
      toast('Project saved')
      onClose()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <Modal title="Edit project" onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          void save()
        }}
      >
        <label>
          Name
          <input autoFocus maxLength={80} value={n} onChange={e => setN(e.target.value)} />
        </label>
        <label>
          Exam date (optional)
          <input type="date" value={dt} onChange={e => setDt(e.target.value)} />
        </label>
        <p className="alert" role="alert">
          {err}
        </p>
        <div className="row">
          <button className="pri">Save</button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  )
}
