import { useEffect, useState } from 'react'
import { DataProvider, useData } from './ui/data'
import { Toaster } from './ui/kit'
import { Study, TimerWatcher } from './features/Study'
import { Dashboard } from './features/Dashboard'
import { MockExams } from './features/MockExams'
import { Subjects } from './features/Subjects'
import { Projects } from './features/Projects'
import { History } from './features/History'
import { Settings } from './features/Settings'
import { Welcome } from './features/Welcome'
import { useSync } from './sync/live'
import { APP } from './brand'

// To add a tab: add it here and to the switch in Screen below. Icons are 24x24 SVG paths.
const TABS: [string, string, string][] = [
  ['study', 'Study', 'M7 4l12 8-12 8z'],
  ['dashboard', 'Dashboard', 'M4 20V10M10 20V4M16 20v-7M21 20H3'],
  ['projects', 'Projects', 'M3 7h7l2 2h9v11H3zM3 7V4h6l2 3'],
  ['subjects', 'Subjects', 'M4 5h7v14H4zM13 5h7v14h-7z'],
  ['history', 'History', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'],
  ['mocks', 'Mock exams', 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3'],
  [
    'settings',
    'Settings',
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10h0a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  ],
]
const PARENT: Record<string, string> = { questions: 'study' }
const known = () => {
  const h = location.hash.slice(1)
  return TABS.some(t => t[0] === h) || h in PARENT ? h : 'study'
}
const go = (h: string) => {
  location.hash = h
}

function Screen({ tab, cur }: { tab: string; cur: string }) {
  const d = useData()
  if (!d.all.length && cur !== 'settings') return <Welcome go={go} />
  return cur === 'dashboard' ? (
    <Dashboard />
  ) : cur === 'mocks' ? (
    <MockExams />
  ) : cur === 'projects' ? (
    <Projects />
  ) : cur === 'subjects' ? (
    <Subjects />
  ) : cur === 'settings' ? (
    <Settings />
  ) : cur === 'history' ? (
    <History go={go} />
  ) : (
    <Study sub={tab} go={go} />
  )
}
export function App({ update }: { update: (() => void) | null }) {
  const [tab, setTab] = useState(known),
    sync = useSync(),
    cur = PARENT[tab] ?? tab
  useEffect(() => {
    const f = () => {
      setTab(known())
      scrollTo(0, 0)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return (
    <DataProvider>
      <TimerWatcher />
      <button type="button" className="skip" onClick={() => document.getElementById('main')?.focus()}>
        Skip to content
      </button>
      <nav aria-label="Tabs">
        <b className="brand">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M10 8.5l5 3.5-5 3.5z" />
          </svg>
          {APP.name}
        </b>
        {TABS.map(([id, t, p]) => (
          <button key={id} aria-current={cur === id ? 'page' : undefined} onClick={() => go(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={p} />
            </svg>
            {t}
          </button>
        ))}
        <small>{sync.text}</small>
      </nav>
      <main id="main" tabIndex={-1}>
        {update && (
          <div className="warn row sp" role="status">
            <span>A new version is ready.</span>
            <button onClick={update}>Update</button>
          </div>
        )}
        <Screen tab={tab} cur={cur} />
      </main>
      <Toaster />
    </DataProvider>
  )
}
