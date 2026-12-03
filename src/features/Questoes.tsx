import { useState } from 'react'
import { useData } from '../ui/data'
import { attempt, useOnce, checkQA, Dot, TagPicker } from '../ui/kit'
import { SessionRows } from '../ui/SessionRows'
import { defaultQuestionTags } from '../ui/SessionEditor'
import { repo } from '../core'
import { pct } from '../domain/stats'
import { isDay, today } from '../domain/dates'

type Line = { q: string; c: string }
export function Questoes() {
  const d = useData(), [day, setDay] = useState(today()), [v, setV] = useState<Record<string, Line>>({}), [tags, setTags] = useState(defaultQuestionTags), [err, setErr] = useState(''), once = useOnce()
  const lines = d.active.map(s => ({ s, l: v[s.id] ?? { q: '', c: '' }, r: checkQA(v[s.id]?.q ?? '', v[s.id]?.c ?? '') }))
  const q = lines.reduce((t, x) => t + x.r.q, 0), c = lines.reduce((t, x) => t + x.r.c, 0)
  const set = (id: string, k: keyof Line, x: string) => setV(o => ({ ...o, [id]: { ...(o[id] ?? { q: '', c: '' }), [k]: x } }))
  const save = async () => {
    const bad = lines.find(x => x.r.error)
    if (bad) return setErr(bad.s.name + ': ' + bad.r.error)
    if (!q) return setErr('Preencha pelo menos uma matéria.')
    if (!isDay(day) || day > today()) return setErr('Escolha uma data até hoje.')
    setErr('')
    if (await attempt(() => repo.addQuestions(day, lines.filter(x => x.r.q).map(x => ({ subject_id: x.s.id, questions: x.r.q, correct: x.r.c })), [...tags]), 'Questões salvas')) setV({})
  }
  const td = d.entries.filter(e => e.questions && e.study_day === today())
  return <><h1>Questões respondidas</h1>
    <label style={{ width: 180 }}>Data<input type="date" max={today()} value={day} onChange={e => setDay(e.target.value)} /></label>
    <section className="box" style={{ marginTop: 0 }}><table><thead><tr><th>Matéria</th><th className="n">Feitas</th><th className="n">Acertos</th><th className="n">Acerto</th></tr></thead><tbody>
      {lines.map(({ s, l, r }) => <tr key={s.id}><td><Dot s={s} />{s.name}</td>
        <td className="n"><input className="qi" inputMode="numeric" aria-label={'Feitas em ' + s.name} value={l.q} onChange={e => set(s.id, 'q', e.target.value)} /></td>
        <td className="n"><input className="qi" inputMode="numeric" aria-label={'Acertos em ' + s.name} value={l.c} onChange={e => set(s.id, 'c', e.target.value)} /></td>
        <td className="n">{r.q && !r.error ? pct(r.c / r.q) : ''}</td></tr>)}
      <tr><td><b>Total</b></td><td className="n">{q}</td><td className="n">{c}</td><td className="n" data-testid="total-acc">{q && c <= q ? pct(c / q) : ''}</td></tr></tbody></table>
      <details className="mt"><summary>Tags, para todas as linhas preenchidas</summary><TagPicker value={tags} onChange={setTags} create /></details>
      <p className="alert" role="alert">{err}</p><button className="pri" onClick={once(save)}>Salvar questões</button>
      <p className="mut mt">Já informou ao salvar a sessão? Não repita aqui.</p></section>
    <section className="box"><h2>Lançadas hoje</h2>{td.length ? <SessionRows list={td} /> : <p>Nenhuma questão hoje.</p>}</section></>
}
