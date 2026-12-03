import { useState } from 'react'
import { useData } from '../ui/data'
import { attempt, useOnce, checkQA, LineChart, Modal, Select, SubjectName, toast } from '../ui/kit'
import { repo } from '../core'
import { newId } from '../db/repo'
import type { MockExam } from '../domain/types'
import { pct, sum } from '../domain/stats'
import { br, isDay, today } from '../domain/dates'

export function Simulados() {
  const d = useData(), [ed, setEd] = useState<MockExam | 'new' | null>(null), [id, setId] = useState(''), [s, setS] = useState(d.active[0]!.id)
  const list = d.mocks.map(m => { const r = d.results.filter(x => x.mock_exam_id === m.id), q = sum(r, x => x.questions), c = sum(r, x => x.correct); return { m, r, q, c, acc: q ? c / q : null } })
  const cur = list.find(x => x.m.id === id) ?? list.at(-1), scored = list.filter(x => x.acc !== null)
  const worst = cur ? [...cur.r].sort((a, b) => a.correct / a.questions - b.correct / b.questions) : []
  return <><div className="row sp"><h1>{scored.length > 1 ? `Nota foi de ${pct(scored[0]!.acc)} para ${pct(scored.at(-1)!.acc)}` : 'Simulados'}</h1><button className="pri" onClick={() => setEd('new')}>Novo simulado</button></div>
    {!cur ? <p>Nenhum simulado ainda.</p> : <>
      <div className="two"><section className="box"><h2>Nota total</h2><LineChart label="Nota total" points={list.map(x => ({ label: br(x.m.date), value: x.acc }))} max={1} format={pct} color="#338ced" /></section>
        <section className="box"><h2>Evolução por matéria</h2><Select label="Matéria" value={s} onChange={setS} options={d.subjects.map(x => [x.id, x.name])} /><LineChart label="Evolução da matéria" points={list.map(x => { const r = x.r.find(y => y.subject_id === s); return { label: br(x.m.date), value: r ? r.correct / r.questions : null } })} max={1} format={pct} color={d.subj.get(s)?.color ?? '#338ced'} /></section></div>
      <div className="two"><section className="box"><h2>Lista</h2><table><tbody>{[...list].reverse().map(x => <tr key={x.m.id}><td><button aria-pressed={x.m.id === cur.m.id} onClick={() => setId(x.m.id)}>{x.m.name}</button></td><td className="hide">{br(x.m.date)}</td><td className="n">{x.c}/{x.q}</td><td className="n">{pct(x.acc)}</td></tr>)}</tbody></table></section>
        <section className="box" data-testid="mock-detail"><div className="row sp"><h2>{cur.m.name}</h2><button onClick={() => setEd(cur.m)}>Editar</button></div><p className="mut">Da pior matéria para a melhor.{cur.m.board && ' ' + cur.m.board + '.'}{cur.m.duration_min ? ` Prova de ${cur.m.duration_min} min.` : ''}</p><table><tbody>{worst.map((r, i) => { const low = i < 2 && r.correct < r.questions; return <tr key={r.id}><td><SubjectName id={r.subject_id} /></td><td className="n">{r.correct}/{r.questions}</td><td className={'n' + (low ? ' alert' : '')}>{low ? '▼ ' : ''}{pct(r.correct / r.questions)}</td></tr> })}</tbody></table></section></div></>}
    {ed && <Editor mock={ed === 'new' ? undefined : ed} onClose={() => setEd(null)} />}</>
}
function Editor({ mock, onClose }: { mock?: MockExam; onClose: () => void }) {
  const d = useData(), old = d.results.filter(r => r.mock_exam_id === mock?.id)
  const [name, setName] = useState(mock?.name ?? ''), [date, setDate] = useState(mock?.date ?? today()), [board, setBoard] = useState(mock?.board ?? ''), [min, setMin] = useState(mock ? String(mock.duration_min) : ''), [err, setErr] = useState(''), once = useOnce()
  const [v, setV] = useState<Record<string, { q: string; c: string }>>(() => Object.fromEntries(old.map(r => [r.subject_id, { q: String(r.questions), c: String(r.correct) }])))
  const lines = d.subjects.filter(s => !s.archived || v[s.id]).map(s => ({ s, ...(v[s.id] ?? { q: '', c: '' }), r: checkQA(v[s.id]?.q ?? '', v[s.id]?.c ?? '') })), q = sum(lines, x => x.r.q), c = sum(lines, x => x.r.c)
  const save = async () => {
    const bad = lines.find(x => x.r.error)
    if (!name.trim()) return setErr('Informe o nome.')
    if (!isDay(date)) return setErr('Informe a data.')
    if (!/^\d{0,4}$/.test(min.trim())) return setErr('Tempo de prova em minutos.')
    if (bad) return setErr(bad.s.name + ': ' + bad.r.error)
    if (!q) return setErr('Preencha pelo menos uma matéria.')
    const m = { id: mock?.id ?? newId(), exam_id: mock ? mock.exam_id : d.settings.active_exam_id, name: name.trim(), date, board: board.trim(), duration_min: Number(min || 0) }
    if (await attempt(() => repo.saveMock(m, lines.map(x => ({ subject_id: x.s.id, questions: x.r.q, correct: x.r.c }))), 'Simulado salvo')) onClose()
  }
  const remove = async () => {
    if (!mock || !await attempt(() => repo.removeMock(mock.id))) return
    onClose(); toast('Simulado apagado', { label: 'Desfazer', run: () => void attempt(() => repo.saveMock({ ...mock, deleted_at: null }, old.map(r => ({ subject_id: r.subject_id, questions: r.questions, correct: r.correct })))) })
  }
  return <Modal title={mock ? 'Editar simulado' : 'Novo simulado'} onClose={onClose}><label>Nome<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
    <div className="row"><label className="field">Data<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label className="field">Minutos de prova<input inputMode="numeric" value={min} onChange={e => setMin(e.target.value)} /></label></div><label>Banca (opcional)<input value={board} maxLength={60} onChange={e => setBoard(e.target.value)} /></label>
    <table><thead><tr><th>Matéria</th><th className="n">Questões</th><th className="n">Acertos</th></tr></thead><tbody>{lines.map(x => <tr key={x.s.id}><td>{x.s.name}</td>{(['q', 'c'] as const).map(k => <td className="n" key={k}><input className="qi" inputMode="numeric" aria-label={(k === 'q' ? 'Questões de ' : 'Acertos de ') + x.s.name} value={x[k]} onChange={e => setV(o => ({ ...o, [x.s.id]: { ...(o[x.s.id] ?? { q: '', c: '' }), [k]: e.target.value } }))} /></td>)}</tr>)}</tbody></table>
    <p><b>Total: {c}/{q}{q ? ', ' + pct(c / q) : ''}</b></p><p className="alert" role="alert">{err}</p><div className="row"><button className="pri" onClick={once(save)}>Salvar</button>{mock && <button onClick={remove}>Apagar</button>}<button onClick={onClose}>Cancelar</button></div></Modal>
}
