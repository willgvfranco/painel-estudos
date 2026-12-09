import { useEffect, useState } from 'react'
import { DataProvider } from './ui/data'
import { Toaster } from './ui/kit'
import { Estudar, TimerWatcher } from './features/Estudar'
import { Painel } from './features/Painel'
import { Simulados } from './features/Simulados'
import { Materias } from './features/Materias'
import { Projetos } from './features/Projetos'
import { Historico } from './features/Historico'
import { Ajustes } from './features/Ajustes'
import { useSync } from './sync/live'

// Para criar uma aba: acrescente aqui e no final deste arquivo.
const TABS: [string, string, string][] = [['estudar', 'Estudar', 'M7 4l12 8-12 8z'], ['painel', 'Painel', 'M4 20V10M10 20V4M16 20v-7M21 20H3'], ['projetos', 'Projetos', 'M3 7h7l2 2h9v11H3zM3 7V4h6l2 3'], ['materias', 'Matérias', 'M4 5h7v14H4zM13 5h7v14h-7z'], ['historico', 'Histórico', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'], ['simulados', 'Simulados', 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3'], ['ajustes', 'Ajustes', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10h0a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z']]
const PARENT: Record<string, string> = { questoes: 'estudar', flashcards: 'estudar' }
const known = () => { const h = location.hash.slice(1); return TABS.some(t => t[0] === h) || h in PARENT ? h : 'estudar' }
const go = (h: string) => { location.hash = h }

export function App({ update }: { update: (() => void) | null }) {
  const [tab, setTab] = useState(known), sync = useSync(), cur = PARENT[tab] ?? tab
  useEffect(() => { const f = () => { setTab(known()); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return <DataProvider><TimerWatcher />
    <nav aria-label="Abas"><b>Painel de estudos</b>{TABS.map(([id, t, p]) => <button key={id} aria-current={cur === id ? 'page' : undefined} onClick={() => go(id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={p} /></svg>{t}</button>)}<small>Salvo no aparelho<br />{sync.text}</small></nav>
    <main>{update && <div className="warn">Há uma versão nova. <button onClick={update}>Atualizar</button></div>}
      {cur === 'painel' ? <Painel /> : cur === 'simulados' ? <Simulados /> : cur === 'projetos' ? <Projetos /> : cur === 'materias' ? <Materias /> : cur === 'ajustes' ? <Ajustes /> : cur === 'historico' ? <Historico go={go} /> : <Estudar sub={tab} go={go} />}</main><Toaster /></DataProvider>
}
