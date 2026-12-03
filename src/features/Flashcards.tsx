import { useEffect, useRef, useState, type KeyboardEvent as RKey } from 'react'
import { useData } from '../ui/data'
import { attempt, useOnce, Dot, Modal, Seg, SubjectChips, SubjectName, TagPicker, Tags, toast } from '../ui/kit'
import { repo } from '../core'
import { dueIn, parseBulk, preview, selectCards, shuffle, smartOrder, type CardFilter, type CardView, type Pick } from '../domain/srs'
import type { Rating } from '../domain/types'
import { pct } from '../domain/stats'
import { today } from '../domain/dates'

const RATES: [Rating, string][] = [[1, 'Difícil'], [3, 'Médio'], [4, 'Fácil']], LEVELS: [number, string][] = [[0, 'Difícil'], [1, 'Médio'], [2, 'Fácil']]
const days = (n: number) => n === 1 ? '1 dia' : n + ' dias'
type Alg = 'fsrs' | 'free'

export function Flashcards() {
  const [v, setV] = useState<'rev' | 'add' | 'list'>('rev'), [run, setRun] = useState<{ ids: string[]; alg: Alg } | null>(null)
  if (run) return <><h1>Flashcards</h1><Run ids={run.ids} alg={run.alg} onEnd={() => setRun(null)} /></>
  return <><h1>Flashcards</h1><div style={{ marginBottom: 14 }}><Seg label="Flashcards" value={v} options={[['rev', 'Revisar'], ['add', 'Adicionar'], ['list', 'Meus cards']]} onChange={setV} /></div>
    {v === 'add' ? <Add /> : v === 'list' ? <List /> : <Setup start={(ids, alg) => setRun({ ids, alg })} />}</>
}

function Setup({ start }: { start: (ids: string[], alg: Alg) => void }) {
  const d = useData(), [f, setF] = useState<CardFilter>({ subjects: new Set(), tags: new Set(), mode: 'any', pick: 'due' }), [alg, setAlg] = useState<Alg>('fsrs'), [lim, setLim] = useState(20)
  const pool = selectCards(d.cards, f, today()), k = lim ? Math.min(lim, pool.length) : pool.length
  const go = () => start((alg === 'fsrs' ? smartOrder(pool, new Date()) : shuffle(pool)).slice(0, k).map(c => c.card.id), alg)
  return <><section className="box" style={{ marginTop: 0 }}>
    <div className="row sp"><h2>Matérias</h2>{f.subjects.size + f.tags.size > 0 && <button onClick={() => setF({ ...f, subjects: new Set(), tags: new Set() })}>Limpar filtros</button>}</div>
    <SubjectChips value={f.subjects} onChange={subjects => setF({ ...f, subjects })} />
    <details className="mt"><summary>Tags ({f.tags.size} escolhidas)</summary><TagPicker value={f.tags} onChange={tags => setF({ ...f, tags })} /><div className="mt"><Seg value={f.mode} options={[['any', 'Qualquer tag'], ['all', 'Todas as tags']]} onChange={mode => setF({ ...f, mode })} /></div></details>
    <p className="mut mt">Quais cards</p><Seg value={f.pick} options={[['due', 'Para hoje'], ['new', 'Novos'], ['hard', 'Difíceis'], ['all', 'Todos']] as [Pick, string][]} onChange={pick => setF({ ...f, pick })} />
    <p className="mut mt">Como revisar</p><Seg value={alg} options={[['fsrs', 'Algoritmo FSRS'], ['free', 'Livre']]} onChange={setAlg} />
    <p className="mut">{alg === 'fsrs' ? 'Começa pelo que você está mais perto de esquecer e calcula a próxima data.' : 'Ordem embaralhada. Não muda as datas.'}</p>
    <div className="row"><label>Quantidade<select value={lim} onChange={e => setLim(Number(e.target.value))}>{([[10, '10 cards'], [20, '20 cards'], [50, '50 cards'], [0, 'Todos']] as const).map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>
      {alg === 'fsrs' && <label>Meta de memória<select value={d.settings.retention} onChange={e => void attempt(() => repo.setSettings({ retention: Number(e.target.value) }))}>{([[.85, '85%, menos revisões'], [.9, '90%, equilibrado'], [.95, '95%, mais revisões']] as const).map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>}</div>
    <button className="pri" style={{ width: '100%', minHeight: 60 }} disabled={!k} onClick={go}>{k ? `Revisar ${k} ${k === 1 ? 'card' : 'cards'}` : 'Nenhum card com estes filtros'}</button></section>
    <section className="box"><h2>Memória por matéria</h2><p className="mut">Só flashcards. Não entra no acerto de questões.</p><table><thead><tr><th>Matéria</th><th className="n">Cards</th><th className="n">Hoje</th><th className="n">Lembrou</th></tr></thead><tbody>{d.active.map(s => {
      const a = d.cards.filter(c => c.card.subject_id === s.id), h = a.flatMap(c => c.state.hist)
      return <tr key={s.id}><td><Dot s={s} />{s.name}</td><td className="n">{a.length}</td><td className="n">{a.filter(c => dueIn(c.state, today()) === 0).length}</td><td className="n">{h.length ? pct(h.filter(x => x > 1).length / h.length) : '–'}</td></tr>
    })}</tbody></table><p className="mut mt">Lembrou: revisões marcadas Médio ou Fácil.</p></section></>
}

function Add() {
  const d = useData(), [subject, setSubject] = useState(d.timer.subject_id && d.active.some(s => s.id === d.timer.subject_id) ? d.timer.subject_id : d.active[0]!.id)
  const [front, setFront] = useState(''), [back, setBack] = useState(''), [level, setLevel] = useState(1), [tags, setTags] = useState(new Set<string>()), [bulk, setBulk] = useState(''), [err, setErr] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null), once = useOnce(), busy = useRef(false)
  const save = async () => {
    if (!front.trim() || !back.trim()) return setErr('Preencha pergunta e resposta.')
    if (busy.current) return
    busy.current = true; setErr('')
    if (await attempt(() => repo.saveCards([{ subject_id: subject, front, back, initial_level: level }], [...tags]), 'Flashcard salvo')) { setFront(''); setBack(''); ref.current?.focus() }
    busy.current = false
  }
  const many = async () => {
    const p = parseBulk(bulk)
    if (p.bad.length) return toast('Faltou pergunta ou resposta na linha ' + p.bad.join(', '))
    if (!p.ok.length) return toast('Cole pelo menos um flashcard')
    if (await attempt(() => repo.saveCards(p.ok.map(c => ({ ...c, subject_id: subject, initial_level: level })), [...tags]), p.ok.length + (p.ok.length === 1 ? ' flashcard adicionado' : ' flashcards adicionados'))) setBulk('')
  }
  const key = (e: RKey) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void save() } }
  return <><section className="box" style={{ marginTop: 0 }}><p className="mut">Matéria</p><SubjectChips value={new Set([subject])} onChange={v => setSubject([...v].find(x => x !== subject) ?? subject)} />
    <label className="mt" htmlFor="cf">Pergunta</label><textarea id="cf" ref={ref} maxLength={4000} value={front} onChange={e => setFront(e.target.value)} onKeyDown={key} />
    <label htmlFor="cb">Resposta</label><textarea id="cb" maxLength={8000} value={back} onChange={e => setBack(e.target.value)} onKeyDown={key} />
    <p className="mut">Dificuldade</p><Seg label="Dificuldade" value={level} options={LEVELS} onChange={setLevel} /><TagPicker value={tags} onChange={setTags} create />
    <p className="alert" role="alert">{err}</p><button className="pri" style={{ width: '100%', minHeight: 56 }} onClick={save}>Salvar e fazer outro</button><p className="mut mt">Ctrl + Enter salva. As opções ficam marcadas para o próximo.</p></section>
    <section className="box"><details><summary>Colar vários de uma vez</summary><p className="mut">Um por linha: pergunta ; resposta.</p><textarea aria-label="Vários flashcards" style={{ minHeight: 120 }} value={bulk} onChange={e => setBulk(e.target.value)} /><button onClick={once(many)}>Adicionar todos</button></details></section></>
}

function List() {
  const d = useData(), [find, setFind] = useState(''), [subs, setSubs] = useState(new Set<string>()), [ed, setEd] = useState<CardView | null>(null), n = find.toLocaleLowerCase('pt-BR')
  const L = d.cards.filter(c => (!subs.size || subs.has(c.card.subject_id)) && (c.card.front + ' ' + c.card.back).toLocaleLowerCase('pt-BR').includes(n))
  return <><input type="search" aria-label="Buscar flashcard" placeholder="Buscar" value={find} onChange={e => setFind(e.target.value)} /><div className="mt"><SubjectChips value={subs} onChange={setSubs} /></div>
    <section className="box">{L.length ? <table><tbody>{L.map(c => <tr key={c.card.id}><td><Dot s={d.subj.get(c.card.subject_id)} />{c.card.front}<div><Tags ids={c.tags} /></div></td><td className="n hide">{!c.state.card ? 'novo' : dueIn(c.state, today()) ? 'em ' + days(dueIn(c.state, today())) : 'hoje'}</td><td className="n"><button onClick={() => setEd(c)}>Editar</button></td></tr>)}</tbody></table> : <p>Nenhum flashcard aqui.</p>}</section>
    {ed && <Editor v={ed} onClose={() => setEd(null)} />}</>
}
function Editor({ v, onClose }: { v: CardView; onClose: () => void }) {
  const d = useData(), [s, setS] = useState(v.card.subject_id), [f, setF] = useState(v.card.front), [b, setB] = useState(v.card.back), [tags, setTags] = useState(new Set(v.tags)), [err, setErr] = useState('')
  const save = async () => {
    if (!f.trim() || !b.trim()) return setErr('Preencha pergunta e resposta.')
    if (await attempt(() => repo.saveCards([{ id: v.card.id, subject_id: s, front: f, back: b, initial_level: v.card.initial_level }], [...tags]), 'Flashcard salvo')) onClose()
  }
  const remove = async () => {
    if (!await attempt(() => repo.remove('flashcards', v.card.id))) return
    onClose(); toast('Flashcard removido', { label: 'Desfazer', run: () => void attempt(() => repo.patch('flashcards', v.card.id, { deleted_at: null })) })
  }
  return <Modal title="Editar flashcard" onClose={onClose}><label>Matéria<select value={s} onChange={e => setS(e.target.value)}>{d.active.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label>Pergunta<textarea value={f} onChange={e => setF(e.target.value)} /></label><label>Resposta<textarea value={b} onChange={e => setB(e.target.value)} /></label><TagPicker value={tags} onChange={setTags} create />
    <p className="alert" role="alert">{err}</p><div className="row"><button className="pri" onClick={save}>Salvar</button><button onClick={remove}>Remover</button><button onClick={onClose}>Cancelar</button></div></Modal>
}

function Run({ ids, alg, onEnd }: { ids: string[]; alg: Alg; onEnd: () => void }) {
  const d = useData(), [q, setQ] = useState(ids), [shown, setShown] = useState(false), [seen, setSeen] = useState(new Set<string>()), [n, setN] = useState<Record<Rating, number>>({ 1: 0, 3: 0, 4: 0 }), busy = useRef(false)
  const [undo, setUndo] = useState<{ q: string[]; seen: Set<string>; n: Record<Rating, number>; review: string } | null>(null)
  const exists = new Map(d.cards.map(c => [c.card.id, c])), queue = q.filter(id => exists.has(id)), c = queue.length ? exists.get(queue[0]!)! : null
  const rate = async (r: Rating) => {
    if (!c || busy.current) return
    busy.current = true
    const kind = alg === 'free' ? 'free' : seen.has(c.card.id) ? 'repeat' : 'fsrs'
    await attempt(async () => {
      const row = await repo.review(c.card.id, r, kind, d.settings.retention)
      setUndo({ q: queue, seen, n, review: row.id }); setSeen(new Set([...seen, c.card.id])); setN({ ...n, [r]: n[r] + 1 })
      setQ(r === 1 ? [...queue.slice(1), c.card.id] : queue.slice(1)); setShown(false)
    })
    busy.current = false
  }
  const back = () => undo && attempt(async () => { await repo.remove('flashcard_reviews', undo.review); setQ(undo.q); setSeen(undo.seen); setN(undo.n); setShown(true); setUndo(null) })
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target as HTMLElement).tagName)) return
      if (e.key === ' ' && !shown) { e.preventDefault(); setShown(true) }
      else if (shown && '123'.includes(e.key)) void rate(RATES[Number(e.key) - 1]![0])
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  })
  const tot = n[1] + n[3] + n[4]
  if (!c) return <section className="box"><h2>Revisão concluída</h2><p>{tot} {tot === 1 ? 'resposta' : 'respostas'}: {n[1]} difícil, {n[3]} médio, {n[4]} fácil.</p><div className="row"><button className="pri" onClick={onEnd}>Voltar</button>{undo && <button onClick={back}>Desfazer</button>}</div></section>
  const s = d.subj.get(c.card.subject_id)!
  const hint = (r: Rating) => alg === 'free' ? { 1: 'não lembrei', 3: 'com esforço', 4: 'na hora' }[r] : r === 1 ? 'repete hoje' : seen.has(c.card.id) ? 'volta amanhã' : days(preview(c.state, r, d.settings.retention, new Date()))
  return <><div className="row sp" style={{ marginBottom: 10 }}><span>Faltam {queue.length}</span><div className="row">{undo && <button onClick={back}>Desfazer</button>}<button onClick={onEnd}>Encerrar</button></div></div>
    <section className="card" style={{ ['--c' as string]: s.color }}><span><SubjectName id={s.id} /> <Tags ids={c.tags} /></span><p className="q" style={{ whiteSpace: 'pre-wrap' }}>{c.card.front}</p>{shown && <><hr /><p className="q" style={{ whiteSpace: 'pre-wrap' }}>{c.card.back}</p></>}</section>
    {shown ? <div className="rate">{RATES.map(([r, t]) => <button key={r} onClick={() => rate(r)}>{t}<small>{hint(r)}</small></button>)}</div> : <button className="pri" style={{ width: '100%', minHeight: 60, marginTop: 12 }} onClick={() => setShown(true)}>Mostrar resposta</button>}</>
}
