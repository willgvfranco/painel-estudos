import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useData } from '../ui/data'
import { attempt, useOnce, Modal, toast } from '../ui/kit'
import { db, repo } from '../core'
import { APP } from '../brand'
import { countDump, dump, importCsv, restore, toCsv } from '../db/backup'
import { checkDump, type Dump } from '../domain/validate'
import { hm } from '../domain/stats'
import { today } from '../domain/dates'
import { checkConfig, loadConfig, saveConfig } from '../sync/supabase'
import { Capacitor } from '@capacitor/core'
import { signIn, signInGoogle, signOut, syncNow, useSync } from '../sync/live'

export function download(name: string, text: string, type: string) {
  const u = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement('a')
  a.href = u
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(u), 5000)
}
export function Settings() {
  const d = useData(),
    sync = useSync(),
    cfg = loadConfig(),
    [url, setUrl] = useState(cfg?.url ?? ''),
    [key, setKey] = useState(cfg?.key ?? ''),
    [mail, setMail] = useState(''),
    [pass, setPass] = useState('')
  const [ask, setAsk] = useState<Dump | null>(null),
    [goal, setGoal] = useState(String(d.settings.daily_goal_min / 60)),
    [leave, setLeave] = useState(false),
    json = useRef<HTMLInputElement>(null),
    csv = useRef<HTMLInputElement>(null),
    once = useOnce()
  const drafts = useLiveQuery(() => db.drafts.toArray(), []) ?? [],
    failed = useLiveQuery(() => db.outbox.filter(p => !!p.error).toArray(), []) ?? [],
    [kept, setKept] = useState(false)
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setKept)
  }, [])
  const exportJson = async () =>
    download(`${APP.slug}-${today()}.json`, JSON.stringify(await dump(db), null, 1), 'application/json')
  const read = async (f?: File) => {
    if (f)
      await attempt(async () => {
        let raw
        try {
          raw = JSON.parse(await f.text())
        } catch {
          throw Error('This file is not a backup from this app.')
        }
        setAsk(checkDump(raw))
      })
    if (json.current) json.current.value = ''
  }
  const readCsv = async (f?: File) => {
    if (f) await attempt(async () => toast((await importCsv(repo, await f.text())) + ' sessions added'))
    if (csv.current) csv.current.value = ''
  }
  const saveGoal = () => {
    const n = Number(goal.replace(',', '.'))
    if (n >= 0 && n <= 24) void attempt(() => repo.setSettings({ daily_goal_min: Math.round(n * 60) }))
    else toast('Use 0 to 24 hours.')
  }
  const c = ask && countDump(ask)
  return (
    <>
      <h1>Settings</h1>
      {drafts.length > 0 && (
        <section className="warn">
          <h2>Recover a session</h2>
          <p>Two devices timed while offline. Nothing was lost:</p>
          {drafts.map(x => (
            <div className="row" key={x.id}>
              <span>
                {d.subj.get(x.subject_id ?? '')?.name ?? 'No subject'}, {hm(x.ms)}
              </span>
              <button onClick={() => attempt(() => repo.recoverDraft(x.id), 'Session recovered')}>
                Save to history
              </button>
              <button onClick={() => db.drafts.delete(x.id)}>Discard</button>
            </div>
          ))}
        </section>
      )}
      <section className="box">
        <h2>Account and sync</h2>
        <p data-testid="sync-status">{sync.text}</p>
        {failed.length > 0 && (
          <p className="alert" role="alert">
            {failed.length} {failed.length === 1 ? 'item was' : 'items were'} rejected by the server: {failed[0]!.error}
          </p>
        )}
        {!cfg ? (
          <form
            onSubmit={e => {
              e.preventDefault()
              void attempt(async () => {
                saveConfig(checkConfig({ url, key }))
                location.reload()
              })
            }}
          >
            <p className="mut">
              Optional. Paste your Supabase project details to sync across devices. Public key only.
            </p>
            <label>
              Project URL
              <input value={url} placeholder="https://xxxx.supabase.co" onChange={e => setUrl(e.target.value)} />
            </label>
            <label>
              Public key
              <input autoComplete="off" spellCheck={false} value={key} onChange={e => setKey(e.target.value)} />
            </label>
            <button className="pri">Connect</button>
          </form>
        ) : sync.user ? (
          <>
            <p className="mut">You stay signed in after closing the app. Changes sync automatically.</p>
            <div className="row">
              <button className="pri" onClick={() => syncNow()}>
                Sync now
              </button>
              <button onClick={() => (sync.pending ? setLeave(true) : void signOut())}>Sign out</button>
            </div>
          </>
        ) : (
          <form
            onSubmit={e => {
              e.preventDefault()
              void attempt(() => signIn(mail, pass)).then(() => setPass(''))
            }}
          >
            <p className="mut">Sign in once. The app keeps the session and syncs on its own.</p>
            <label>
              Email
              <input type="email" autoComplete="username" value={mail} onChange={e => setMail(e.target.value)} />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={pass}
                onChange={e => setPass(e.target.value)}
              />
            </label>
            <div className="row">
              <button className="pri">Sign in</button>
              {!window.desktop && !Capacitor.isNativePlatform() && (
                <button type="button" onClick={() => attempt(signInGoogle)}>
                  Sign in with Google
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  saveConfig(null)
                  location.reload()
                }}
              >
                Change server
              </button>
            </div>
          </form>
        )}
      </section>
      <div className="two">
        <section className="box">
          <h2>Backup</h2>
          <p className="mut">JSON keeps everything. CSV keeps sessions only.</p>
          <div className="row">
            <button className="pri" onClick={exportJson}>
              Export JSON
            </button>
            <button onClick={() => json.current!.click()}>Import JSON</button>
            <button onClick={async () => download(`sessions-${today()}.csv`, await toCsv(db), 'text/csv')}>
              Export CSV
            </button>
            <button onClick={() => csv.current!.click()}>Import CSV</button>
          </div>
          <input
            ref={json}
            hidden
            type="file"
            accept=".json,application/json"
            data-testid="json"
            onChange={e => read(e.target.files?.[0])}
          />
          <input
            ref={csv}
            hidden
            type="file"
            accept=".csv,text/csv"
            data-testid="csv"
            onChange={e => readCsv(e.target.files?.[0])}
          />
          {window.desktop && (
            <p className="mt">
              Automatic backup is on. <button onClick={() => window.desktop!.openBackups()}>Open folder</button>
            </p>
          )}
          <p className="mut mt">
            {window.desktop
              ? 'Your data stays on this computer.'
              : kept
                ? 'Storage is protected by the browser.'
                : 'The browser has not protected this storage yet. Export a JSON now and then.'}
          </p>
        </section>
        <section className="box">
          <h2>Daily goal</h2>
          <label>
            Hours per day
            <input
              inputMode="decimal"
              aria-describedby="goal-hint"
              value={goal}
              onChange={e => setGoal(e.target.value)}
              onBlur={saveGoal}
            />
          </label>
          <p className="mut" id="goal-hint">
            From 0 to 24, saved when you leave the field. Start with what you can keep up, then raise it.
          </p>
        </section>
      </div>
      <p className="mut mt">{APP.name} · your data lives on your device first.</p>
      {ask && c && (
        <Modal title="Restore this backup?" onClose={() => setAsk(null)}>
          <p>
            {c.sessions} sessions, {c.subjects} subjects and {c.mocks} mock exams.
          </p>
          <p>
            Items in the file go back to how they were in it. Items that only exist here stay. A copy of your current
            data is downloaded first.
          </p>
          <div className="row">
            <button
              className="pri"
              onClick={once(async () => {
                await exportJson()
                if (await attempt(() => restore(repo, ask), 'Backup restored')) setAsk(null)
              })}
            >
              Restore
            </button>
            <button onClick={() => setAsk(null)}>Cancel</button>
          </div>
        </Modal>
      )}
      {leave && (
        <Modal title="Sign out?" onClose={() => setLeave(false)}>
          <p>{sync.pending} changes were not sent yet. They stay on this device.</p>
          <div className="row">
            <button
              className="pri"
              onClick={() => {
                setLeave(false)
                void signOut()
              }}
            >
              Sign out
            </button>
            <button onClick={() => setLeave(false)}>Cancel</button>
          </div>
        </Modal>
      )}
    </>
  )
}
