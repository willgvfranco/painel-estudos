import { useState } from 'react'
import { useData } from './data'
import { useOnce, checkQA, Modal, TagPicker, toast, attempt } from './kit'
import { repo } from '../core'
import { newId, QUESTIONS_TAG } from '../db/repo'
import { clock, pct, type Entry } from '../domain/stats'
import { today, isDay } from '../domain/dates'
/** Serve para salvar o cronômetro, editar uma sessão ou lançar uma à mão. */
export function SessionEditor({ entry, timerMs, onClose }: { entry?: Entry; timerMs?: number; onClose: () => void }) {
  const d = useData(), fromTimer = timerMs !== undefined
  const [subject, setSubject] = useState(entry?.subject_id ?? d.timer.subject_id ?? d.active[0]!.id), [day, setDay] = useState(entry?.study_day ?? today())
  const [min, setMin] = useState(() => { const ms = entry?.duration_ms ?? timerMs; return ms === undefined ? '' : String(Math.round(ms / 6000) / 10).replace('.', ',') }), [touched, setTouched] = useState(false)
  const [q, setQ] = useState(entry?.questions ? String(entry.questions) : ''), [c, setC] = useState(entry?.questions ? String(entry.correct) : '')
  const [tags, setTags] = useState(new Set(entry?.tags ?? [])), [note, setNote] = useState(entry?.note ?? ''), [err, setErr] = useState(''), once = useOnce()
  const qa = checkQA(q, c)
  const save = async () => {
    const m = Number(min.replace(',', '.') || 0), base = entry?.duration_ms ?? timerMs ?? 0, ms = touched ? Math.round(m * 60000) : Math.round(base)
    if (qa.error) return setErr(qa.error)
    if (!(m >= 0) || m > 1440) return setErr('Confira o tempo, em minutos.')
    if (!isDay(day) || day > today()) return setErr('Escolha uma data até hoje.')
    try {
      const t = [...tags]
      if (fromTimer) await repo.saveTimer({ duration_ms: ms, questions: qa.q, correct: qa.c, tags: t, note })
      else await repo.saveSession({ id: entry?.id ?? newId(), subject_id: subject, study_day: day, duration_ms: ms, questions: qa.q, correct: qa.c, note }, t)
      toast('Sessão salva'); onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return <Modal title={fromTimer ? 'Salvar sessão' : entry ? 'Editar sessão' : 'Nova sessão'} onClose={onClose}>
    {fromTimer ? <p>{d.subj.get(subject)?.name}, {clock(timerMs)}</p> : <><label>Matéria<select value={subject} onChange={e => setSubject(e.target.value)}>{d.subjects.filter(s => !s.archived || s.id === subject).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Data<input type="date" max={today()} value={day} onChange={e => setDay(e.target.value)} /></label></>}
    <label>Minutos<input inputMode="decimal" value={min} onChange={e => { setMin(e.target.value); setTouched(true) }} /></label>
    <div className="row" style={{ flexWrap: 'nowrap' }}><label className="field">Questões<input inputMode="numeric" value={q} onChange={e => setQ(e.target.value)} /></label><label className="field">Acertos<input inputMode="numeric" value={c} onChange={e => setC(e.target.value)} /></label><b style={{ minWidth: 50 }}>{qa.q && !qa.error ? pct(qa.c / qa.q) : ''}</b></div>
    <TagPicker value={tags} onChange={setTags} create />
    <label className="mt">Nota<input maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></label>
    <p className="alert" role="alert">{err}</p>
    <div className="row"><button className="pri" onClick={once(save)}>Salvar</button>{entry && <button onClick={async () => { if (await attempt(() => repo.remove('study_sessions', entry.id))) { onClose(); toast('Sessão apagada', { label: 'Desfazer', run: () => void attempt(() => repo.patch('study_sessions', entry.id, { deleted_at: null })) }) } }}>Apagar</button>}<button onClick={onClose}>Cancelar</button></div>
    {fromTimer && <p className="mut mt">Só questões? <a href="#questoes" onClick={onClose}>Lançar sem tempo</a></p>}
  </Modal>
}
export const defaultQuestionTags = () => new Set([QUESTIONS_TAG])
