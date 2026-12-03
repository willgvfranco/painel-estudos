import { useState } from 'react'
import { useData, type Subject, type Tag } from '../ui/data'
import { attempt, Dot, Modal, NameModal, Select, toast } from '../ui/kit'
import { repo } from '../core'
import { COLORS } from '../db/repo'
import { pct, sum, totals } from '../domain/stats'

const WEIGHT = /^[1-9]\d{0,2}$/, BAD_WEIGHT = 'O peso precisa ser um número de 1 a 999.'
export function Materias() {
  const d = useData(), [name, setName] = useState(''), [ed, setEd] = useState<Subject | null>(null), [rm, setRm] = useState<Subject | null>(null), [tag, setTag] = useState<Tag | null>(null), [newTag, setNewTag] = useState<string | null>(null), [dlg, setDlg] = useState<'group' | 'exam' | null>(null)
  const W = sum([...d.weights.values()], x => x), archived = d.subjects.filter(s => s.archived), gone = d.tags.filter(t => t.archived), exam = d.settings.active_exam_id ?? ''
  return <><div className="row sp"><h1>Matérias</h1><div className="row"><span>Concurso</span><Select label="Concurso" value={exam} options={d.exams.map(e => [e.id, e.name])} onChange={v => void attempt(() => repo.setSettings({ active_exam_id: v }))} /><button onClick={() => setDlg('exam')}>Novo concurso</button></div></div>
    <p className="mut">Os pesos iniciais são só exemplos. Mude quando sair o edital. Peso vazio: fora deste concurso.</p>
    <form className="row" onSubmit={async e => { e.preventDefault(); if (await attempt(() => repo.addSubject(name), 'Matéria adicionada com peso 1')) setName('') }}><input style={{ flex: '1 1 200px' }} aria-label="Nome da nova matéria" placeholder="Nova matéria" maxLength={60} value={name} onChange={e => setName(e.target.value)} /><button className="pri">Adicionar</button></form>
    <section className="box"><table><thead><tr><th>Matéria</th><th className="n">Peso</th><th className="n hide">Meta</th><th className="n hide">Acerto</th><th /></tr></thead><tbody>{d.active.map(s => <tr key={s.id}><td><Dot s={s} />{s.name}</td><td className="n"><Weight key={exam + s.id + d.weights.get(s.id)} s={s} exam={exam} value={d.weights.get(s.id)} /></td><td className="n hide">{d.weights.has(s.id) ? pct(d.weights.get(s.id)! / W) : '–'}</td><td className="n hide">{pct(totals(d.entries.filter(e => e.subject_id === s.id)).acc)}</td><td className="n"><button onClick={() => setEd(s)} aria-label={'Editar ' + s.name}>Editar</button> <button onClick={() => setRm(s)} aria-label={'Remover ' + s.name}>Remover</button></td></tr>)}</tbody></table></section>
    {archived.length > 0 && <section className="box"><h2>Arquivadas</h2><p className="mut">Fora dos seletores. As horas continuam no histórico.</p><table><tbody>{archived.map(s => <tr key={s.id}><td><Dot s={s} />{s.name}</td><td className="n"><button onClick={() => attempt(() => repo.restoreSubject(s.id), 'Matéria restaurada')}>Restaurar</button></td></tr>)}</tbody></table></section>}
    <section className="box"><h2>Tags por categoria</h2><p className="mut">Toque numa tag para renomear ou remover.</p>{d.groups.map(g => <div key={g.id} className="mt"><b>{g.name}</b><div className="row">{d.tags.filter(t => t.group_id === g.id && !t.archived).map(t => <button key={t.id} onClick={() => setTag(t)}>{t.name}</button>)}<button aria-label={'Nova tag em ' + g.name} onClick={() => setNewTag(g.id)}>+ Tag</button></div></div>)}<p /><button onClick={() => setDlg('group')}>+ Categoria</button>
      {gone.length > 0 && <><p className="mut mt">Removidas. Toque para restaurar.</p><div className="row">{gone.map(t => <button key={t.id} onClick={() => attempt(() => repo.patch('tags', t.id, { archived: false }))}>{t.name}</button>)}</div></>}</section>
    {ed && <SubjectEditor subject={ed} onClose={() => setEd(null)} />}
    {rm && <Modal title={`Remover ${rm.name}?`} onClose={() => setRm(null)}><p>Ela sai dos seletores e das metas. As {d.entries.filter(e => e.subject_id === rm.id).length} sessões continuam no histórico. Você pode restaurar depois.</p><div className="row"><button className="pri" onClick={async () => { if (await attempt(() => repo.archiveSubject(rm.id), 'Matéria arquivada')) setRm(null) }}>Remover</button><button onClick={() => setRm(null)}>Cancelar</button></div></Modal>}
    {tag && <NameModal title="Editar tag" initial={tag.name} save={n => repo.renameTag(tag.id, n)} onRemove={async () => { await repo.patch('tags', tag.id, { archived: true }); toast('Tag removida. O histórico foi mantido.') }} onClose={() => setTag(null)} />}
    {newTag && <NameModal title="Nova tag" save={n => repo.addTag(newTag, n)} onClose={() => setNewTag(null)} />}
    {dlg === 'group' && <NameModal title="Nova categoria" save={n => repo.addGroup(n)} onClose={() => setDlg(null)} />}
    {dlg === 'exam' && <NameModal title="Novo concurso" save={async n => { const e = await repo.addExam(n); await repo.setSettings({ active_exam_id: e.id }) }} onClose={() => setDlg(null)} />}</>
}
function Weight({ s, exam, value }: { s: Subject; exam: string; value?: number }) {
  const old = value === undefined ? '' : String(value), [v, set] = useState(old)
  const save = () => {
    const t = v.trim()
    if (t === old) return
    if (!exam || (t && !WEIGHT.test(t))) { set(old); return toast(BAD_WEIGHT) }
    void attempt(() => repo.setWeight(exam, s.id, t ? Number(t) : null))
  }
  return <input className="qi" inputMode="numeric" aria-label={'Peso de ' + s.name} value={v} onChange={e => set(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
export function SubjectEditor({ subject, onClose, onSaved }: { subject?: Subject; onClose: () => void; onSaved?: (id: string) => void }) {
  const d = useData(), [n, setN] = useState(subject?.name ?? ''), [c, setC] = useState(subject?.color ?? COLORS[d.subjects.length % COLORS.length]!), [w, setW] = useState('1'), [err, setErr] = useState('')
  const save = async () => {
    try {
      if (!subject && !WEIGHT.test(w)) throw Error(BAD_WEIGHT)
      const s = subject ? await repo.editSubject(subject.id, n, c) : await repo.addSubject(n, Number(w), c)
      toast('Matéria salva'); onSaved?.(s.id); onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return <Modal title={subject ? 'Editar matéria' : 'Nova matéria'} onClose={onClose}><label>Nome<input maxLength={60} value={n} onChange={e => setN(e.target.value)} /></label>{!subject && <label>Peso<input inputMode="numeric" value={w} onChange={e => setW(e.target.value)} /></label>}
    <p className="mut">Cor</p><div className="row">{COLORS.map((x, i) => <button key={x} aria-label={'Cor ' + (i + 1)} aria-pressed={x === c} style={{ width: 44, background: x, outline: x === c ? '3px solid #fff' : undefined }} onClick={() => setC(x)} />)}</div>
    <p className="alert" role="alert">{err}</p><div className="row"><button className="pri" onClick={save}>Salvar</button><button onClick={onClose}>Cancelar</button></div></Modal>
}
