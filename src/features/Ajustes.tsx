import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useData } from '../ui/data'
import { attempt, useOnce, Modal, toast } from '../ui/kit'
import { db, repo } from '../core'
import { countDump, dump, importCsv, restore, toCsv } from '../db/backup'
import { checkDump, type Dump } from '../domain/validate'
import { hm } from '../domain/stats'
import { today } from '../domain/dates'
import { checkConfig, loadConfig, saveConfig } from '../sync/supabase'
import { signIn, signInGoogle, signOut, syncNow, useSync } from '../sync/live'

export function download(name: string, text: string, type: string) {
  const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a')
  a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000)
}
export function Ajustes() {
  const d = useData(), sync = useSync(), cfg = loadConfig(), [url, setUrl] = useState(cfg?.url ?? ''), [key, setKey] = useState(cfg?.key ?? ''), [mail, setMail] = useState(''), [pass, setPass] = useState('')
  const [ask, setAsk] = useState<Dump | null>(null), [goal, setGoal] = useState(String(d.settings.daily_goal_min / 60).replace('.', ',')), [leave, setLeave] = useState(false), json = useRef<HTMLInputElement>(null), csv = useRef<HTMLInputElement>(null), once = useOnce()
  const drafts = useLiveQuery(() => db.drafts.toArray(), []) ?? [], failed = useLiveQuery(() => db.outbox.filter(p => !!p.error).toArray(), []) ?? [], [kept, setKept] = useState(false)
  useEffect(() => { void navigator.storage?.persisted?.().then(setKept) }, [])
  const exportJson = async () => download(`painel-estudos-${today()}.json`, JSON.stringify(await dump(db), null, 1), 'application/json')
  const read = async (f?: File) => {
    if (f) await attempt(async () => { let raw; try { raw = JSON.parse(await f.text()) } catch { throw Error('Este arquivo não é um backup do Painel de Estudos.') } setAsk(checkDump(raw)) })
    if (json.current) json.current.value = ''
  }
  const readCsv = async (f?: File) => { if (f) await attempt(async () => toast(await importCsv(repo, await f.text()) + ' sessões adicionadas')); if (csv.current) csv.current.value = '' }
  const saveGoal = () => { const n = Number(goal.replace(',', '.')); if (n >= 0 && n <= 24) void attempt(() => repo.setSettings({ daily_goal_min: Math.round(n * 60) })); else toast('Use de 0 a 24 horas.') }
  const c = ask && countDump(ask)
  return <><h1>Ajustes</h1>
    {drafts.length > 0 && <section className="warn"><h2>Recuperar sessão</h2><p>Dois aparelhos contaram tempo sem internet. Nada foi perdido:</p>{drafts.map(x => <div className="row" key={x.id}><span>{d.subj.get(x.subject_id ?? '')?.name ?? 'Sem matéria'}, {hm(x.ms)}</span><button onClick={() => attempt(() => repo.recoverDraft(x.id), 'Sessão recuperada')}>Salvar no histórico</button><button onClick={() => db.drafts.delete(x.id)}>Jogar fora</button></div>)}</section>}
    <section className="box"><h2>Conta e sincronização</h2><p data-testid="sync-status">{sync.text}</p>{failed.length > 0 && <p className="alert">{failed.length} itens não foram aceitos: {failed[0]!.error}</p>}
      {!cfg ? <form onSubmit={e => { e.preventDefault(); void attempt(async () => { saveConfig(checkConfig({ url, key })); location.reload() }) }}><p className="mut">Cole os dados do seu projeto Supabase. Só a chave pública.</p><label>Endereço do projeto<input value={url} placeholder="https://xxxx.supabase.co" onChange={e => setUrl(e.target.value)} /></label><label>Chave pública<input value={key} onChange={e => setKey(e.target.value)} /></label><button className="pri">Conectar</button></form>
        : sync.user ? <><p className="mut">Você continua conectado ao fechar o app. O envio é automático.</p><div className="row"><button className="pri" onClick={() => syncNow()}>Sincronizar agora</button><button onClick={() => sync.pending ? setLeave(true) : void signOut()}>Sair</button></div></>
          : <form onSubmit={e => { e.preventDefault(); void attempt(() => signIn(mail, pass)).then(() => setPass('')) }}><p className="mut">Entre uma vez. O app guarda a sessão e sincroniza sozinho.</p><label>E-mail<input type="email" autoComplete="username" value={mail} onChange={e => setMail(e.target.value)} /></label><label>Senha<input type="password" autoComplete="current-password" value={pass} onChange={e => setPass(e.target.value)} /></label><div className="row"><button className="pri">Entrar</button>{!window.desktop && <button type="button" onClick={() => attempt(signInGoogle)}>Entrar com Google</button>}<button type="button" onClick={() => { saveConfig(null); location.reload() }}>Trocar servidor</button></div></form>}</section>
    <div className="two"><section className="box"><h2>Backup</h2><p>JSON guarda tudo. CSV guarda só as sessões.</p>
      <div className="row"><button className="pri" onClick={exportJson}>Exportar JSON</button><button onClick={() => json.current!.click()}>Importar JSON</button><button onClick={async () => download(`sessoes-${today()}.csv`, await toCsv(db), 'text/csv')}>Exportar CSV</button><button onClick={() => csv.current!.click()}>Importar CSV</button></div>
      <input ref={json} hidden type="file" accept=".json,application/json" data-testid="json" onChange={e => read(e.target.files?.[0])} /><input ref={csv} hidden type="file" accept=".csv,text/csv" data-testid="csv" onChange={e => readCsv(e.target.files?.[0])} />
      {window.desktop && <p className="mt">Backup automático ligado. <button onClick={() => window.desktop!.openBackups()}>Abrir pasta</button></p>}
      <p className="mut mt">{window.desktop ? 'Os dados ficam neste computador.' : kept ? 'Armazenamento protegido pelo navegador.' : 'O navegador ainda não protegeu os dados. Exporte um JSON de vez em quando.'}</p></section>
      <section className="box"><h2>Meta por dia</h2><label>Horas<input inputMode="decimal" value={goal} onChange={e => setGoal(e.target.value)} onBlur={saveGoal} /></label></section></div>
    {ask && c && <Modal title="Restaurar este backup?" onClose={() => setAsk(null)}><p>{c.sessions} sessões, {c.subjects} matérias, {c.mocks} simulados e {c.cards} flashcards.</p><p>Itens do arquivo voltam a ser como eram nele. Itens que só existem aqui ficam. Antes, uma cópia dos dados atuais será baixada.</p><div className="row"><button className="pri" onClick={once(async () => { await exportJson(); if (await attempt(() => restore(repo, ask), 'Backup restaurado')) setAsk(null) })}>Restaurar</button><button onClick={() => setAsk(null)}>Cancelar</button></div></Modal>}
    {leave && <Modal title="Sair da conta?" onClose={() => setLeave(false)}><p>{sync.pending} mudanças ainda não foram enviadas. Elas ficam neste aparelho.</p><div className="row"><button className="pri" onClick={() => { setLeave(false); void signOut() }}>Sair</button><button onClick={() => setLeave(false)}>Cancelar</button></div></Modal>}</>
}
