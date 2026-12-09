import { useEffect, useRef, useState } from 'react'
import { useData } from '../ui/data'
import { attempt, Bar, Dot, Modal, Seg, SubjectName, Tiles, toast } from '../ui/kit'
import { SessionEditor } from '../ui/SessionEditor'
import { SubjectEditor } from './Materias'
import { Questoes } from './Questoes'
import { Flashcards } from './Flashcards'
import { Evolucao } from './Evolucao'
import { repo } from '../core'
import { blocks, elapsed, maybeForgotten } from '../domain/timer'
import { balance, clock, hm, inRange, pct, totals } from '../domain/stats'
import { longDay, monthOf, monthStart, today } from '../domain/dates'

export function useNow(on: boolean) {
  const [now, set] = useState(Date.now())
  useEffect(() => {
    const tick = () => set(Date.now()); tick()
    const id = on ? setInterval(tick, 250) : 0
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [on])
  return now
}
let audio: AudioContext | null = null
export function beep() {
  try {
    audio ??= new AudioContext(); void audio.resume()
    for (const [t, f] of [[0, 660], [0.25, 880]] as const) {
      const o = audio.createOscillator(), g = audio.createGain()
      o.frequency.value = f; g.gain.value = 0.15
      o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.2)
    }
  } catch { /* sem áudio */ }
}
/** Fica vivo em todas as abas: pomodoro e tela acesa. */
export function TimerWatcher() {
  const { timer, settings } = useData(), now = useNow(!!timer.running_since), last = useRef<{ s: string; n: number } | null>(null)
  const n = blocks(elapsed(timer, now), settings.pomodoro_min)
  useEffect(() => {
    const key = timer.session_id + settings.pomodoro_min, p = last.current
    last.current = { s: key, n }
    if (p && p.s === key && n > p.n && timer.running_since) {
      beep(); toast(`Bloco de ${settings.pomodoro_min} min concluído. Que tal uma pausa? O relógio continua.`)
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) try { new Notification('Bloco concluído', { body: 'O relógio continua contando.' }) } catch { /* celular sem suporte */ }
    }
  }, [n, timer.session_id, settings.pomodoro_min])
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, off = false
    const ask = async () => {
      if (!timer.running_since || document.hidden) return
      try { const l = await navigator.wakeLock?.request('screen'); if (off) void l?.release(); else lock = l ?? null } catch { /* sem suporte */ }
    }
    void ask(); document.addEventListener('visibilitychange', ask)
    return () => { off = true; document.removeEventListener('visibilitychange', ask); void lock?.release() }
  }, [timer.running_since])
  return null
}
function Mini() {
  const { timer } = useData(), now = useNow(!!timer.running_since)
  return <span className="mut">{timer.running_since ? 'Cronômetro rodando: ' : 'Cronômetro pausado: '}{clock(elapsed(timer, now))}</span>
}
export function Estudar({ sub, go }: { sub: string; go: (h: string) => void }) {
  return <><div className="row" style={{ marginBottom: 16 }}><Seg label="Modo" value={sub} options={[['estudar', 'Cronômetro'], ['questoes', 'Questões'], ['flashcards', 'Flashcards']]} onChange={go} />{sub !== 'estudar' && <Mini />}</div>
    {sub === 'questoes' ? <Questoes /> : sub === 'flashcards' ? <Flashcards /> : <Cronometro go={go} />}</>
}
function Cronometro({ go }: { go: (h: string) => void }) {
  const d = useData(), { timer, settings } = d, now = useNow(!!timer.running_since), ms = elapsed(timer, now)
  const chosen = timer.subject_id ? d.subj.get(timer.subject_id) : undefined
  const recent = d.entries.find(e => d.active.some(x => x.id === e.subject_id))?.subject_id
  // Relógio com tempo fica na matéria dele, mesmo fora do projeto escolhido.
  const s = chosen && !chosen.archived && (d.active.includes(chosen) || elapsed(timer, now) > 0) ? chosen : d.subj.get(recent ?? '') ?? d.active[0]!
  const options = d.active.includes(s) ? d.active : [s, ...d.active]
  const [save, setSave] = useState<number | null>(null), [novo, setNovo] = useState(false), [drop, setDrop] = useState(false)
  const day = today(), td = d.entries.filter(e => e.study_day === day), t = totals(td), full = settings.pomodoro_min * 60000
  const late = balance(inRange(d.entries, monthStart(monthOf(day)), day), d.weights).filter(b => b.late && b.subject_id !== s.id).sort((a, b) => (b.goal - b.real) - (a.goal - a.real))[0]
  const pick = (id: string) => id === 'new' ? setNovo(true) : void attempt(async () => { if (await repo.switchSubject(id)) toast('Sessão anterior salva. Agora: ' + d.subj.get(id)!.name) })
  const press = () => attempt(() => {
    if ('Notification' in window && Notification.permission === 'default' && settings.pomodoro_min) void Notification.requestPermission()
    return timer.running_since ? repo.pause() : repo.play(s.id)
  })
  const openSave = () => attempt(async () => { await repo.pause(); setSave(elapsed(await repo.timer(), Date.now())) })
  const discard = async () => {
    setDrop(false)
    await attempt(async () => { const old = await repo.discardTimer(); if (old) toast('Tempo descartado', { label: 'Desfazer', run: () => void attempt(() => repo.undoDiscard(old)) }) })
  }
  return <><h1>Estudar</h1>
    {maybeForgotten(timer, now) && <div className="warn" role="alert">O relógio está ligado há mais de 3 horas. Esqueceu? Toque em Salvar sessão e corrija os minutos.</div>}
    <div className="hero"><section className="stage" style={{ ['--c' as string]: s.color }}>
      <select aria-label="Matéria" value={s.id} onChange={e => pick(e.target.value)}>{options.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="new">+ Nova matéria</option></select>
      {d.project && <button className="chip" onClick={() => go('projetos')} aria-label={'Projeto: ' + d.project.name + '. Trocar'}>{d.project.name}</button>}
      <div className="dial"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" fill="none" stroke="#ffffff22" strokeWidth="9" /><circle cx="100" cy="100" r="92" fill="none" stroke={s.color} strokeWidth="9" pathLength={100} strokeDasharray="100" strokeDashoffset={full ? 100 - (ms % full) / full * 100 : 100} transform="rotate(-90 100 100)" /></svg>
        <div><span id="clock" role="timer" aria-label="Tempo líquido">{clock(ms)}</span><span>{full ? `Bloco ${blocks(ms, settings.pomodoro_min) + 1}: faltam ${Math.ceil((full - ms % full) / 60000)} min` : 'Sem pomodoro'}</span></div></div>
      <button id="play" onClick={press}>{timer.running_since ? 'Pausar' : ms ? 'Continuar' : 'Começar'}</button>
      <div className="row"><button disabled={!timer.started_at} onClick={openSave}>Salvar sessão</button><button disabled={!timer.started_at} onClick={() => setDrop(true)}>Descartar</button></div>
      <Seg label="Pomodoro" value={settings.pomodoro_min} options={[[0, 'Livre'], [25, '25 min'], [50, '50 min']]} onChange={v => void attempt(() => repo.setSettings({ pomodoro_min: v }))} />
    </section><section className="today"><h2>Hoje, {longDay(day)}</h2>
      <Tiles items={[[hm(t.ms), 'horas líquidas salvas'], [settings.daily_goal_min ? pct(t.ms / 60000 / settings.daily_goal_min) : '–', 'da meta de ' + hm(settings.daily_goal_min * 60000)], [String(t.q), 'questões hoje'], [pct(t.acc), 'de acerto hoje']]} />
      <div className="mt"><Bar value={settings.daily_goal_min ? t.ms / 60000 / settings.daily_goal_min : 0} color="#f2f2f2" /></div>
      {late && <div className="box"><h2>Sugestão de agora</h2><p><Dot s={d.subj.get(late.subject_id)} />{d.subj.get(late.subject_id)!.name} está abaixo da meta neste mês.</p><button onClick={() => pick(late.subject_id)}>Trocar de matéria</button></div>}
      <div className="box"><h2>Sessões de hoje</h2>{td.length ? <table><tbody>{td.map(x => <tr key={x.id}><td><SubjectName id={x.subject_id} /></td><td className="n">{x.duration_ms ? hm(x.duration_ms) : ''}</td><td className="n">{x.questions ? x.correct + '/' + x.questions : ''}</td></tr>)}</tbody></table> : <p>Nenhuma sessão ainda.</p>}<p /><button onClick={() => go('questoes')}>Adicionar questões</button></div>
    </section></div>
    <Evolucao go={go} />
    {save !== null && <SessionEditor timerMs={save} onClose={() => setSave(null)} />}
    {novo && <SubjectEditor inProject={d.project?.id} onClose={() => setNovo(false)} onSaved={id => { if (!ms) void repo.switchSubject(id) }} />}
    {drop && <Modal title="Descartar o tempo?" onClose={() => setDrop(false)}><p>{clock(ms)} não serão contados.</p><div className="row"><button className="pri" onClick={discard}>Descartar</button><button onClick={() => setDrop(false)}>Cancelar</button></div></Modal>}
  </>
}
