import { useState } from 'react'
import { useData } from './data'
import { useOnce, checkQA, Modal, toast, attempt } from './kit'
import { repo } from '../core'
import { newId } from '../db/repo'
import { clock, lastNotes, pct, type Entry } from '../domain/stats'
import { today, isDay } from '../domain/dates'
/** Saves the timer, edits a session, or logs one by hand. */
export function SessionEditor({ entry, timerMs, onClose }: { entry?: Entry; timerMs?: number; onClose: () => void }) {
  const d = useData(),
    fromTimer = timerMs !== undefined
  const [subject, setSubject] = useState(entry?.subject_id ?? d.timer.subject_id ?? d.active[0]!.id),
    [day, setDay] = useState(entry?.study_day ?? today())
  const [min, setMin] = useState(() => {
      const ms = entry?.duration_ms ?? timerMs
      return ms === undefined ? '' : String(Math.round(ms / 6000) / 10)
    }),
    [touched, setTouched] = useState(false)
  const [q, setQ] = useState(entry?.questions ? String(entry.questions) : ''),
    [c, setC] = useState(entry?.questions ? String(entry.correct) : '')
  const tags = entry?.tags ?? [],
    [note, setNote] = useState(entry?.note ?? ''),
    [err, setErr] = useState(''),
    once = useOnce()
  const qa = checkQA(q, c),
    last = lastNotes(d.entries.filter(e => e.id !== entry?.id)).get(subject)?.note
  const save = async () => {
    const m = Number(min.replace(',', '.') || 0),
      base = entry?.duration_ms ?? timerMs ?? 0,
      ms = touched ? Math.round(m * 60000) : Math.round(base)
    if (qa.error) return setErr(qa.error)
    if (!(m >= 0) || m > 1440) return setErr('Check the time, in minutes.')
    if (!isDay(day) || day > today()) return setErr('Pick a date up to today.')
    try {
      const t = [...tags] // keep any tags the session already had
      if (fromTimer) await repo.saveTimer({ duration_ms: ms, questions: qa.q, correct: qa.c, tags: t, note })
      else
        await repo.saveSession(
          {
            id: entry?.id ?? newId(),
            subject_id: subject,
            study_day: day,
            duration_ms: ms,
            questions: qa.q,
            correct: qa.c,
            note,
          },
          t,
        )
      toast('Session saved')
      onClose()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <Modal title={fromTimer ? 'Save session' : entry ? 'Edit session' : 'New session'} onClose={onClose}>
      {fromTimer ? (
        <p>
          {d.subj.get(subject)?.name}, {clock(timerMs)}
        </p>
      ) : (
        <>
          <label>
            Subject
            <select value={subject} onChange={e => setSubject(e.target.value)}>
              {d.subjects
                .filter(s => !s.archived || s.id === subject)
                .map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Date
            <input type="date" max={today()} value={day} onChange={e => setDay(e.target.value)} />
          </label>
        </>
      )}
      <label>
        Minutes
        <input
          inputMode="decimal"
          value={min}
          onChange={e => {
            setMin(e.target.value)
            setTouched(true)
          }}
        />
      </label>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <label className="field">
          Questions
          <input inputMode="numeric" value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <label className="field">
          Correct
          <input inputMode="numeric" value={c} onChange={e => setC(e.target.value)} />
        </label>
        <b style={{ minWidth: 50 }}>{qa.q && !qa.error ? pct(qa.c / qa.q) : ''}</b>
      </div>
      <label className="mt">
        Where you stopped (optional)
        <input
          maxLength={120}
          value={note}
          placeholder={last ? 'Last time: ' + last : 'e.g. PDF summary, page 4'}
          onChange={e => setNote(e.target.value)}
        />
      </label>
      <p className="alert" role="alert">
        {err}
      </p>
      <div className="row">
        <button className="pri" onClick={once(save)}>
          Save
        </button>
        {entry && (
          <button
            onClick={async () => {
              if (await attempt(() => repo.remove('study_sessions', entry.id))) {
                onClose()
                toast('Session deleted', {
                  label: 'Undo',
                  run: () => void attempt(() => repo.patch('study_sessions', entry.id, { deleted_at: null })),
                })
              }
            }}
          >
            Delete
          </button>
        )}
        <button onClick={onClose}>Cancel</button>
      </div>
      {fromTimer && (
        <p className="mut mt">
          Only questions?{' '}
          <a href="#questions" onClick={onClose}>
            Log them without time
          </a>
        </p>
      )}
    </Modal>
  )
}
