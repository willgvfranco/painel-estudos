import { useState } from 'react'
import { SubjectName, Tags } from './kit'
import { SessionEditor } from './SessionEditor'
import { hm, type Entry } from '../domain/stats'
import { br, timeOf } from '../domain/dates'
export function SessionRows({ list }: { list: Entry[] }) {
  const [ed, setEd] = useState<Entry | null>(null)
  return <><table><thead><tr><th>Data</th><th>Matéria</th><th className="hide">Tags</th><th className="n">Tempo</th><th className="n">Acertos</th><th /></tr></thead><tbody>{list.map(x => <tr key={x.id}><td>{br(x.study_day)} <span className="hide">{x.duration_ms ? timeOf(x.started_at) : ''}</span></td><td><SubjectName id={x.subject_id} /></td><td className="hide"><Tags ids={x.tags} /></td><td className="n">{x.duration_ms ? hm(x.duration_ms) : ''}</td><td className="n">{x.questions ? x.correct + '/' + x.questions : ''}</td><td className="n"><button onClick={() => setEd(x)}>Editar</button></td></tr>)}</tbody></table>{ed && <SessionEditor entry={ed} onClose={() => setEd(null)} />}</>
}
