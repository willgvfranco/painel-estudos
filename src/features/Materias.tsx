import { useState } from 'react'
import { useData, type Subject, type Tag } from '../ui/data'
import { attempt, Dot, Modal, NameModal, toast } from '../ui/kit'
import { repo } from '../core'
import { COLORS } from '../db/repo'
import { hm, pct, totals } from '../domain/stats'

export function Materias() {
  const d = useData(), [name, setName] = useState(''), [ed, setEd] = useState<Subject | null>(null), [rm, setRm] = useState<Subject | null>(null), [tag, setTag] = useState<Tag | null>(null), [newTag, setNewTag] = useState<string | null>(null), [dlg, setDlg] = useState<'group' | null>(null)
  const archived = d.subjects.filter(s => s.archived), gone = d.tags.filter(t => t.archived)
  const projectsOf = (s: Subject) => d.exams.filter(e => d.links.some(l => l.exam_id === e.id && l.subject_id === s.id)).map(e => e.name).join(', ') || 'Nenhum'
  return <><h1>Matérias</h1>
    <p className="mut">Matéria tem só nome e cor. Peso e meta ficam em cada projeto, na aba Projetos.</p>
    <form className="row" onSubmit={async e => { e.preventDefault(); if (await attempt(() => repo.addSubject(name), 'Matéria adicionada. Ligue-a a um projeto na aba Projetos.')) setName('') }}><input style={{ flex: '1 1 200px' }} aria-label="Nome da nova matéria" placeholder="Nova matéria" maxLength={60} value={name} onChange={e => setName(e.target.value)} /><button className="pri">Adicionar</button></form>
    <section className="box"><table><thead><tr><th>Matéria</th><th className="hide">Projetos</th><th className="n">Horas</th><th className="n hide">Acerto</th><th /></tr></thead><tbody>{d.all.map(s => { const t = totals(d.entries.filter(e => e.subject_id === s.id)); return <tr key={s.id}><td><Dot s={s} />{s.name}</td><td className="hide mut">{projectsOf(s)}</td><td className="n">{hm(t.ms)}</td><td className="n hide">{pct(t.acc)}</td><td className="n"><button onClick={() => setEd(s)} aria-label={'Editar ' + s.name}>Editar</button> <button onClick={() => setRm(s)} aria-label={'Remover ' + s.name}>Remover</button></td></tr> })}</tbody></table></section>
    {archived.length > 0 && <section className="box"><h2>Arquivadas</h2><p className="mut">Fora dos seletores. As horas continuam no histórico.</p><table><tbody>{archived.map(s => <tr key={s.id}><td><Dot s={s} />{s.name}</td><td className="n"><button onClick={() => attempt(() => repo.restoreSubject(s.id), 'Matéria restaurada')}>Restaurar</button></td></tr>)}</tbody></table></section>}
    <section className="box"><h2>Tags por categoria</h2><p className="mut">Toque numa tag para renomear ou remover.</p>{d.groups.map(g => <div key={g.id} className="mt"><b>{g.name}</b><div className="row">{d.tags.filter(t => t.group_id === g.id && !t.archived).map(t => <button key={t.id} onClick={() => setTag(t)}>{t.name}</button>)}<button aria-label={'Nova tag em ' + g.name} onClick={() => setNewTag(g.id)}>+ Tag</button></div></div>)}<p /><button onClick={() => setDlg('group')}>+ Categoria</button>
      {gone.length > 0 && <><p className="mut mt">Removidas. Toque para restaurar.</p><div className="row">{gone.map(t => <button key={t.id} onClick={() => attempt(() => repo.patch('tags', t.id, { archived: false }))}>{t.name}</button>)}</div></>}</section>
    {ed && <SubjectEditor subject={ed} onClose={() => setEd(null)} />}
    {rm && <Modal title={`Remover ${rm.name}?`} onClose={() => setRm(null)}><p>Ela sai dos seletores e das metas. As {d.entries.filter(e => e.subject_id === rm.id).length} sessões continuam no histórico. Você pode restaurar depois.</p><div className="row"><button className="pri" onClick={async () => { if (await attempt(() => repo.archiveSubject(rm.id), 'Matéria arquivada')) setRm(null) }}>Remover</button><button onClick={() => setRm(null)}>Cancelar</button></div></Modal>}
    {tag && <NameModal title="Editar tag" initial={tag.name} save={n => repo.renameTag(tag.id, n)} onRemove={async () => { await repo.patch('tags', tag.id, { archived: true }); toast('Tag removida. O histórico foi mantido.') }} onClose={() => setTag(null)} />}
    {newTag && <NameModal title="Nova tag" save={n => repo.addTag(newTag, n)} onClose={() => setNewTag(null)} />}
    {dlg === 'group' && <NameModal title="Nova categoria" save={n => repo.addGroup(n)} onClose={() => setDlg(null)} />}</>
}
/** inProject: ao criar pelo Estudar, a matéria entra no projeto escolhido com peso 1, para aparecer no seletor. */
export function SubjectEditor({ subject, inProject, onClose, onSaved }: { subject?: Subject; inProject?: string | null; onClose: () => void; onSaved?: (id: string) => void }) {
  const d = useData(), [n, setN] = useState(subject?.name ?? ''), [c, setC] = useState(subject?.color ?? COLORS[d.subjects.length % COLORS.length]!), [err, setErr] = useState('')
  const save = async () => {
    try {
      const s = subject ? await repo.editSubject(subject.id, n, c) : await repo.addSubject(n, c)
      if (!subject && inProject) await repo.setWeight(inProject, s.id, 1)
      toast('Matéria salva'); onSaved?.(s.id); onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return <Modal title={subject ? 'Editar matéria' : 'Nova matéria'} onClose={onClose}><label>Nome<input maxLength={60} value={n} onChange={e => setN(e.target.value)} /></label>{!subject && inProject && <p className="mut">Entra no projeto {d.project?.name} com peso 1.</p>}
    <p className="mut">Cor</p><div className="row">{COLORS.map((x, i) => <button key={x} aria-label={'Cor ' + (i + 1)} aria-pressed={x === c} style={{ width: 44, background: x, outline: x === c ? '3px solid #fff' : undefined }} onClick={() => setC(x)} />)}</div>
    <p className="alert" role="alert">{err}</p><div className="row"><button className="pri" onClick={save}>Salvar</button><button onClick={onClose}>Cancelar</button></div></Modal>
}
