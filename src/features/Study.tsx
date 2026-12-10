import { useEffect, useRef, useState } from 'react'
import { useData } from '../ui/data'
import { attempt, Bar, Dot, Modal, Seg, SubjectName, Tiles, toast } from '../ui/kit'
import { SessionEditor } from '../ui/SessionEditor'
import { SubjectEditor } from './Subjects'
import { Questions } from './Questions'
import { Progress } from './Progress'
import { repo } from '../core'
import { blocks, elapsed, maybeForgotten } from '../domain/timer'
import { balance, clock, hm, inRange, lastNotes, pct, totals } from '../domain/stats'
import { longDay, monthOf, monthStart, today } from '../domain/dates'

export function useNow(on: boolean) {
  const [now, set] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => set(Date.now())
    tick()
    const id = on ? setInterval(tick, 250) : 0
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [on])
  return now
}
let audio: AudioContext | null = null
export function beep() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
    for (const [t, f] of [
      [0, 660],
      [0.25, 880],
    ] as const) {
      const o = audio.createOscillator(),
        g = audio.createGain()
      o.frequency.value = f
      g.gain.value = 0.15
      o.connect(g).connect(audio.destination)
      o.start(audio.currentTime + t)
      o.stop(audio.currentTime + t + 0.2)
    }
  } catch {
    /* no audio */
  }
}
/** Lives on every tab: pomodoro alerts and keeping the screen awake. */
export function TimerWatcher() {
  const { timer, settings } = useData(),
    now = useNow(!!timer.running_since),
    last = useRef<{ s: string; n: number } | null>(null)
  const n = blocks(elapsed(timer, now), settings.pomodoro_min)
  useEffect(() => {
    const key = timer.session_id + settings.pomodoro_min,
      p = last.current
    last.current = { s: key, n }
    if (p && p.s === key && n > p.n && timer.running_since) {
      beep()
      toast(`${settings.pomodoro_min}-minute block done. Take a short break? The clock keeps running.`)
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden)
        try {
          new Notification('Block done', { body: 'The clock keeps running.' })
        } catch {
          /* not supported */
        }
    }
    // Intentional: a pause or resume must not trigger the block alert, only a new block (n).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [n, timer.session_id, settings.pomodoro_min])
  useEffect(() => {
    let lock: WakeLockSentinel | null = null,
      off = false
    const ask = async () => {
      if (!timer.running_since || document.hidden) return
      try {
        const l = await navigator.wakeLock?.request('screen')
        if (off) void l?.release()
        else lock = l ?? null
      } catch {
        /* not supported */
      }
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      off = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [timer.running_since])
  return null
}
function Mini() {
  const { timer } = useData(),
    now = useNow(!!timer.running_since)
  return (
    <span className="mut">
      {timer.running_since ? 'Timer running: ' : 'Timer paused: '}
      {clock(elapsed(timer, now))}
    </span>
  )
}
export function Study({ sub, go }: { sub: string; go: (h: string) => void }) {
  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <Seg
          label="Mode"
          value={sub}
          options={[
            ['study', 'Timer'],
            ['questions', 'Questions'],
          ]}
          onChange={go}
        />
        {sub !== 'study' && <Mini />}
      </div>
      {sub === 'questions' ? <Questions /> : <Timer go={go} />}
    </>
  )
}
function Timer({ go }: { go: (h: string) => void }) {
  const d = useData(),
    { timer, settings } = d,
    now = useNow(!!timer.running_since),
    ms = elapsed(timer, now)
  const chosen = timer.subject_id ? d.subj.get(timer.subject_id) : undefined
  const recent = d.entries.find(e => d.active.some(x => x.id === e.subject_id))?.subject_id
  // A clock with time stays on its subject, even if it is outside the selected project.
  const s =
    chosen && !chosen.archived && (d.active.includes(chosen) || elapsed(timer, now) > 0)
      ? chosen
      : (d.subj.get(recent ?? '') ?? d.active[0]!)
  const options = d.active.includes(s) ? d.active : [s, ...d.active],
    lastNote = lastNotes(d.entries.filter(e => e.subject_id === s.id)).get(s.id)?.note
  const [save, setSave] = useState<number | null>(null),
    [adding, setAdding] = useState(false),
    [drop, setDrop] = useState(false)
  const day = today(),
    td = d.entries.filter(e => e.study_day === day),
    t = totals(td),
    full = settings.pomodoro_min * 60000
  const late = balance(inRange(d.entries, monthStart(monthOf(day)), day), d.weights)
    .filter(b => b.late && b.subject_id !== s.id)
    .sort((a, b) => b.goal - b.real - (a.goal - a.real))[0]
  const pick = (id: string) =>
    id === 'new'
      ? setAdding(true)
      : void attempt(async () => {
          if (await repo.switchSubject(id)) toast('Previous session saved. Now: ' + d.subj.get(id)!.name)
        })
  const press = () =>
    attempt(() => {
      if ('Notification' in window && Notification.permission === 'default' && settings.pomodoro_min)
        void Notification.requestPermission()
      return timer.running_since ? repo.pause() : repo.play(s.id)
    })
  const openSave = () =>
    attempt(async () => {
      await repo.pause()
      setSave(elapsed(await repo.timer(), Date.now()))
    })
  const discard = async () => {
    setDrop(false)
    await attempt(async () => {
      const old = await repo.discardTimer()
      if (old) toast('Time discarded', { label: 'Undo', run: () => void attempt(() => repo.undoDiscard(old)) })
    })
  }
  const goalPct = settings.daily_goal_min ? t.ms / 60000 / settings.daily_goal_min : 0
  return (
    <>
      <h1>Study</h1>
      {maybeForgotten(timer, now) && (
        <div className="warn" role="alert">
          The clock has been running for over 3 hours. Forgot it? Tap Save session and fix the minutes.
        </div>
      )}
      <div className="hero">
        <section className="stage" style={{ ['--c' as string]: s.color }}>
          <select aria-label="Subject" value={s.id} onChange={e => pick(e.target.value)}>
            {options.map(x => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
            <option value="new">+ New subject</option>
          </select>
          {lastNote && (
            <span className="last" title={lastNote}>
              Last time: {lastNote}
            </span>
          )}
          {d.project && (
            <button
              className="chip"
              onClick={() => go('projects')}
              aria-label={'Project: ' + d.project.name + '. Change'}
            >
              {d.project.name}
            </button>
          )}
          <div className="dial">
            <svg viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="100" cy="100" r="92" fill="none" stroke="#ffffff1c" strokeWidth="9" />
              <circle
                cx="100"
                cy="100"
                r="92"
                fill="none"
                stroke={s.color}
                strokeWidth="9"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={full ? 100 - ((ms % full) / full) * 100 : 100}
                transform="rotate(-90 100 100)"
              />
            </svg>
            <div>
              <span id="clock" role="timer" aria-label="Net time">
                {clock(ms)}
              </span>
              <span className="mut">
                {full
                  ? `Block ${blocks(ms, settings.pomodoro_min) + 1} · ${Math.ceil((full - (ms % full)) / 60000)} min left`
                  : 'No pomodoro'}
              </span>
            </div>
          </div>
          <button id="play" onClick={press}>
            {timer.running_since ? 'Pause' : ms ? 'Resume' : 'Start'}
          </button>
          <div className="row">
            <button disabled={!timer.started_at} onClick={openSave}>
              Save session
            </button>
            <button disabled={!timer.started_at} onClick={() => setDrop(true)}>
              Discard
            </button>
          </div>
          <Seg
            label="Pomodoro"
            value={settings.pomodoro_min}
            options={[
              [0, 'Free'],
              [25, '25 min'],
              [50, '50 min'],
            ]}
            onChange={v => void attempt(() => repo.setSettings({ pomodoro_min: v }))}
          />
        </section>
        <section className="today">
          <h2>Today, {longDay(day)}</h2>
          <Tiles
            items={[
              [hm(t.ms), 'net hours saved'],
              [
                settings.daily_goal_min ? pct(goalPct) : '–',
                'of the ' + hm(settings.daily_goal_min * 60000) + ' daily goal',
              ],
              [String(t.q), 'questions today'],
              [pct(t.acc), 'accuracy today'],
            ]}
          />
          <div
            className="mt"
            role="img"
            aria-label={settings.daily_goal_min ? `Daily goal: ${pct(goalPct)} done` : 'No daily goal set'}
          >
            <Bar value={goalPct} color={goalPct >= 1 ? 'var(--ok)' : 'var(--ink)'} />
          </div>
          {late && (
            <div className="box">
              <h2>Suggested next</h2>
              <p>
                <Dot s={d.subj.get(late.subject_id)} />
                {d.subj.get(late.subject_id)!.name} is behind its target this month.
              </p>
              <button onClick={() => pick(late.subject_id)}>Switch subject</button>
            </div>
          )}
          <div className="box">
            <h2>Today's sessions</h2>
            {td.length ? (
              <table>
                <tbody>
                  {td.map(x => (
                    <tr key={x.id}>
                      <td>
                        <SubjectName id={x.subject_id} />
                      </td>
                      <td className="n">{x.duration_ms ? hm(x.duration_ms) : ''}</td>
                      <td className="n">{x.questions ? x.correct + '/' + x.questions : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mut">Nothing saved today yet. Start the timer, then tap Save session.</p>
            )}
            <p />
            <button onClick={() => go('questions')}>Add questions</button>
          </div>
        </section>
      </div>
      <Progress go={go} />
      {save !== null && <SessionEditor timerMs={save} onClose={() => setSave(null)} />}
      {adding && (
        <SubjectEditor
          inProject={d.project?.id}
          onClose={() => setAdding(false)}
          onSaved={id => {
            if (!ms) void repo.switchSubject(id)
          }}
        />
      )}
      {drop && (
        <Modal title="Discard this time?" onClose={() => setDrop(false)}>
          <p>{clock(ms)} will not be counted.</p>
          <div className="row">
            <button className="pri" onClick={discard}>
              Discard
            </button>
            <button onClick={() => setDrop(false)}>Cancel</button>
          </div>
        </Modal>
      )}
    </>
  )
}
