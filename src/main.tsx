import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { db, repo } from './core'
import { dump } from './db/backup'
import { startSync } from './sync/live'
import './styles.css'

let found: (f: () => void) => void = () => {}
function Root() {
  const [u, set] = useState<(() => void) | null>(null)
  useEffect(() => { found = f => set(() => f) }, [])
  return <App update={u} />
}
/** No Windows: toda mudança vira também um arquivo na pasta Documentos. */
function autoBackup() {
  let t = 0
  liveQuery(() => dump(db)).subscribe(d => { clearTimeout(t); t = window.setTimeout(() => { window.desktop!.saveBackup(JSON.stringify(d)).catch(console.error) }, 1500) })
}
async function start() {
  await repo.init()
  createRoot(document.getElementById('root')!).render(<Root />)
  void navigator.storage?.persist?.()
  startSync()
  if (window.desktop) autoBackup()
  else if ('serviceWorker' in navigator && import.meta.env.PROD) { const up = registerSW({ onNeedRefresh: () => found(() => void up(true)) }) }
}
start().catch(e => { document.getElementById('root')!.textContent = 'Não foi possível abrir os dados: ' + e.message })
