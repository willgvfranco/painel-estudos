import { useState } from 'react'
import { useData, type Subject } from '../ui/data'
import { attempt, Dot, Modal, toast } from '../ui/kit'
import { repo } from '../core'
import { COLORS } from '../db/repo'
import { hm, pct, totals } from '../domain/stats'

export function Subjects() {
  const d = useData(),
    [name, setName] = useState(''),
    [ed, setEd] = useState<Subject | null>(null),
    [rm, setRm] = useState<Subject | null>(null)
  const archived = d.subjects.filter(s => s.archived)
  const projectsOf = (s: Subject) =>
    d.exams
      .filter(e => d.links.some(l => l.exam_id === e.id && l.subject_id === s.id))
      .map(e => e.name)
      .join(', ') || 'None'
  return (
    <>
      <h1>Subjects</h1>
      <p className="mut">
        A subject has just a name and a color. Weights and targets live in each project, on the Projects tab.
      </p>
      <form
        className="row"
        onSubmit={async e => {
          e.preventDefault()
          if (await attempt(() => repo.addSubject(name), 'Subject added. Link it to a project on the Projects tab.'))
            setName('')
        }}
      >
        <input
          style={{ flex: '1 1 200px' }}
          aria-label="New subject name"
          placeholder="New subject"
          maxLength={60}
          value={name}
          onChange={e => setName(e.target.value)}
        />
        <button className="pri">Add</button>
      </form>
      <section className="box">
        {d.all.length ? (
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th className="hide">Projects</th>
                <th className="n">Hours</th>
                <th className="n hide">Accuracy</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.all.map(s => {
                const t = totals(d.entries.filter(e => e.subject_id === s.id))
                return (
                  <tr key={s.id}>
                    <td>
                      <Dot s={s} />
                      {s.name}
                    </td>
                    <td className="hide mut">{projectsOf(s)}</td>
                    <td className="n">{hm(t.ms)}</td>
                    <td className="n hide">{pct(t.acc)}</td>
                    <td className="n">
                      <button onClick={() => setEd(s)} aria-label={'Edit ' + s.name}>
                        Edit
                      </button>{' '}
                      <button onClick={() => setRm(s)} aria-label={'Archive ' + s.name}>
                        Archive
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <p className="mut">No subjects yet. Add your first one above.</p>
        )}
      </section>
      {archived.length > 0 && (
        <section className="box">
          <h2>Archived</h2>
          <p className="mut">Hidden from pickers. Their hours stay in your history.</p>
          <table>
            <tbody>
              {archived.map(s => (
                <tr key={s.id}>
                  <td>
                    <Dot s={s} />
                    {s.name}
                  </td>
                  <td className="n">
                    <button onClick={() => attempt(() => repo.restoreSubject(s.id), 'Subject restored')}>
                      Restore
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {ed && <SubjectEditor subject={ed} onClose={() => setEd(null)} />}
      {rm && (
        <Modal title={`Archive ${rm.name}?`} onClose={() => setRm(null)}>
          <p>
            It leaves the pickers and targets. Its {d.entries.filter(e => e.subject_id === rm.id).length} sessions stay
            in your history. You can restore it later.
          </p>
          <div className="row">
            <button
              className="pri"
              onClick={async () => {
                if (await attempt(() => repo.archiveSubject(rm.id), 'Subject archived')) setRm(null)
              }}
            >
              Archive
            </button>
            <button onClick={() => setRm(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </>
  )
}
/** inProject: when created from Study, the subject joins the selected project with weight 1 so it shows up in the picker. */
export function SubjectEditor({
  subject,
  inProject,
  onClose,
  onSaved,
}: {
  subject?: Subject
  inProject?: string | null
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const d = useData(),
    [n, setN] = useState(subject?.name ?? ''),
    [c, setC] = useState(subject?.color ?? COLORS[d.subjects.length % COLORS.length]!),
    [err, setErr] = useState('')
  const save = async () => {
    try {
      const s = subject ? await repo.editSubject(subject.id, n, c) : await repo.addSubject(n, c)
      if (!subject && inProject) await repo.setWeight(inProject, s.id, 1)
      toast('Subject saved')
      onSaved?.(s.id)
      onClose()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <Modal title={subject ? 'Edit subject' : 'New subject'} onClose={onClose}>
      <label>
        Name
        <input maxLength={60} value={n} onChange={e => setN(e.target.value)} />
      </label>
      {!subject && inProject && <p className="mut">It joins {d.project?.name} with weight 1.</p>}
      <p className="mut">Color</p>
      <div className="row colors">
        {COLORS.map((x, i) => (
          <button
            key={x}
            aria-label={'Color ' + (i + 1)}
            aria-pressed={x === c}
            style={{ background: x }}
            onClick={() => setC(x)}
          />
        ))}
      </div>
      <p className="alert" role="alert">
        {err}
      </p>
      <div className="row">
        <button className="pri" onClick={save}>
          Save
        </button>
        <button onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  )
}
