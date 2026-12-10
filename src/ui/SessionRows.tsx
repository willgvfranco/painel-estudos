import { useState } from 'react'
import { SubjectName } from './kit'
import { SessionEditor } from './SessionEditor'
import { hm, type Entry } from '../domain/stats'
import { short, timeOf } from '../domain/dates'
export function SessionRows({ list }: { list: Entry[] }) {
  const [ed, setEd] = useState<Entry | null>(null)
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Subject</th>
            <th className="n">Time</th>
            <th className="n">Correct</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map(x => (
            <tr key={x.id}>
              <td>
                {short(x.study_day)} <span className="hide">{x.duration_ms ? timeOf(x.started_at) : ''}</span>
              </td>
              <td>
                <SubjectName id={x.subject_id} />
              </td>
              <td className="n">{x.duration_ms ? hm(x.duration_ms) : ''}</td>
              <td className="n">{x.questions ? x.correct + '/' + x.questions : ''}</td>
              <td className="n">
                <button onClick={() => setEd(x)}>Edit</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ed && <SessionEditor entry={ed} onClose={() => setEd(null)} />}
    </>
  )
}
