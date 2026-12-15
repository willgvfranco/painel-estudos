import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { Capacitor } from '@capacitor/core'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { db, repo } from './core'
import { dump } from './db/backup'
import { startSync } from './sync/live'
import './styles.css'

let found: (f: () => void) => void = () => {}
function Root() {
  const [u, set] = useState<(() => void) | null>(null)
  useEffect(() => {
    found = f => set(() => f)
  }, [])
  return <App update={u} />
}
/** Desktop: every change is also written to a backup file in Documents. */
function autoBackup() {
  let t = 0
  liveQuery(() => dump(db)).subscribe(d => {
    clearTimeout(t)
    t = window.setTimeout(() => {
      window.desktop!.saveBackup(JSON.stringify(d)).catch(console.error)
    }, 1500)
  })
}
/** Desktop: the timer shows in the system tray, which can pause or resume it. */
function tray() {
  const dk = window.desktop!
  if (!dk.trayState || !dk.onTrayToggle) return
  liveQuery(async () => {
    const t = await repo.timer(),
      s = t.subject_id ? await db.rows('subjects').get(t.subject_id) : undefined
    return { t, name: (s?.name as string | undefined) ?? '' }
  }).subscribe(({ t, name }) =>
    dk.trayState!({ subject: name, running_since: t.running_since, accumulated_ms: t.accumulated_ms }),
  )
  dk.onTrayToggle(
    () =>
      void (async () => {
        const t = await repo.timer()
        if (t.running_since) return repo.pause()
        const first = (await db.rows('subjects').toArray()).find(s => !s.deleted_at && !s.archived)
        const id = t.subject_id ?? (first?.id as string | undefined)
        if (id) await repo.play(id)
      })().catch(console.error),
  )
}
async function start() {
  await repo.init()
  createRoot(document.getElementById('root')!).render(<Root />)
  void navigator.storage?.persist?.()
  startSync()
  if (window.desktop) {
    autoBackup()
    tray()
  } else if ('serviceWorker' in navigator && import.meta.env.PROD && !Capacitor.isNativePlatform()) {
    const up = registerSW({ onNeedRefresh: () => found(() => void up(true)) })
  }
}
start().catch(e => {
  document.getElementById('root')!.textContent = 'Could not open your data: ' + e.message
})
