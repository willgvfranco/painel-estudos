import { useState } from 'react'
import { useData, type Subject } from '../ui/data'
import { attempt, Dot, Modal, NameModal, Select, toast } from '../ui/kit'
import { repo } from '../core'
import { hm, pct, sum, totals } from '../domain/stats'
import { br, isDay } from '../domain/dates'

const WEIGHT = /^[1-9]\d{0,2}$/, BAD_WEIGHT = 'O peso precisa ser um número de 1 a 999.'

/** Projeto: escolhe matérias e dá peso a cada uma. As horas são da matéria e aparecem em todo projeto que a usa. */
export function Projetos() {
  const d = useData(), id = d.settings.active_exam_id ?? '', p = d.exams.find(e => e.id === id), [dlg, setDlg] = useState<'new' | 'edit' | 'rm' | null>(null)
  const W = sum([...d.weights.values()], x => x), inP = d.all.filter(s => d.weights.has(s.id)), out = d.all.filter(s => !d.weights.has(s.id))
  const hours = (s: Subject) => totals(d.entries.filter(e => e.subject_id === s.id))
  return <><div className="row sp"><h1>Projetos</h1><div className="row">{d.exams.length > 0 && <Select label="Projeto" value={id} options={d.exams.map(e => [e.id, e.name])} onChange={v => void attempt(() => repo.setSettings({ active_exam_id: v }))} />}<button className="pri" onClick={() => setDlg('new')}>Novo projeto</button></div></div>
    <p className="mut">Um projeto junta matérias e dá peso a cada uma. As horas são da matéria: se ela estiver em dois projetos, conta nos dois. O projeto escolhido aqui define as matérias que aparecem no Estudar e as metas do Painel.</p>
    {!p ? <section className="box"><p>Nenhum projeto ainda. Crie um para dar peso às matérias.</p></section> : <>
      <section className="box"><div className="row sp"><div><h2>{p.name}</h2><p className="mut">{p.exam_date ? 'Prova em ' + br(p.exam_date) : 'Sem data de prova'} · {inP.length} matérias · {hm(sum(inP, s => hours(s).ms))} estudadas</p></div><div className="row"><button onClick={() => setDlg('edit')}>Editar</button><button onClick={() => setDlg('rm')}>Apagar</button></div></div>
        {inP.length ? <table><thead><tr><th>Matéria</th><th className="n">Peso</th><th className="n">Meta</th><th className="n">Horas</th><th className="n hide">Acerto</th><th /></tr></thead><tbody>
          {inP.map(s => { const t = hours(s); return <tr key={s.id}><td><Dot s={s} />{s.name}</td><td className="n"><Weight key={id + s.id + d.weights.get(s.id)} s={s} exam={id} value={d.weights.get(s.id)!} /></td><td className="n">{pct(d.weights.get(s.id)! / W)}</td><td className="n">{hm(t.ms)}</td><td className="n hide">{pct(t.acc)}</td><td className="n"><button aria-label={'Tirar ' + s.name + ' do projeto'} onClick={() => attempt(() => repo.setWeight(id, s.id, null), s.name + ' saiu do projeto. As horas continuam na matéria.')}>Tirar</button></td></tr> })}</tbody></table>
          : <p>Nenhuma matéria neste projeto. Adicione abaixo.</p>}</section>
      {out.length > 0 && <section className="box"><h2>Adicionar matérias</h2><p className="mut">Entram com peso 1 e já trazem as horas que você estudou nelas.</p><table><tbody>
        {out.map(s => <tr key={s.id}><td><Dot s={s} />{s.name}</td><td className="n">{hm(hours(s).ms)}</td><td className="n"><button aria-label={'Adicionar ' + s.name + ' ao projeto'} onClick={() => attempt(() => repo.setWeight(id, s.id, 1))}>Adicionar</button></td></tr>)}</tbody></table></section>}</>}
    {dlg === 'new' && <NameModal title="Novo projeto" save={async n => { const e = await repo.addExam(n); await repo.setSettings({ active_exam_id: e.id }); toast('Projeto criado. Agora adicione as matérias.') }} onClose={() => setDlg(null)} />}
    {dlg === 'edit' && p && <ProjectEditor id={p.id} name={p.name} date={p.exam_date} onClose={() => setDlg(null)} />}
    {dlg === 'rm' && p && <Modal title={`Apagar ${p.name}?`} onClose={() => setDlg(null)}><p>Só o projeto e os pesos somem. As matérias e todas as horas ficam.</p><div className="row"><button className="pri" onClick={async () => { if (await attempt(() => repo.removeExam(p.id), 'Projeto apagado')) setDlg(null) }}>Apagar</button><button onClick={() => setDlg(null)}>Cancelar</button></div></Modal>}</>
}
function Weight({ s, exam, value }: { s: Subject; exam: string; value: number }) {
  const old = String(value), [v, set] = useState(old)
  const save = () => {
    const t = v.trim()
    if (t === old) return
    if (!WEIGHT.test(t)) { set(old); return toast(BAD_WEIGHT) }
    void attempt(() => repo.setWeight(exam, s.id, Number(t)))
  }
  return <input className="qi" inputMode="numeric" aria-label={'Peso de ' + s.name} value={v} onChange={e => set(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
function ProjectEditor({ id, name, date, onClose }: { id: string; name: string; date: string | null; onClose: () => void }) {
  const [n, setN] = useState(name), [dt, setDt] = useState(date ?? ''), [err, setErr] = useState('')
  const save = async () => {
    try { if (dt && !isDay(dt)) throw Error('Data inválida.'); await repo.editExam(id, n, dt || null); toast('Projeto salvo'); onClose() } catch (e) { setErr((e as Error).message) }
  }
  return <Modal title="Editar projeto" onClose={onClose}><form onSubmit={e => { e.preventDefault(); void save() }}><label>Nome<input autoFocus maxLength={80} value={n} onChange={e => setN(e.target.value)} /></label><label>Data da prova (opcional)<input type="date" value={dt} onChange={e => setDt(e.target.value)} /></label>
    <p className="alert" role="alert">{err}</p><div className="row"><button className="pri">Salvar</button><button type="button" onClick={onClose}>Cancelar</button></div></form></Modal>
}
