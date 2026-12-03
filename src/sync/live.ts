import { useSyncExternalStore } from 'react'
import { liveQuery } from 'dexie'
import { db } from '../core'
import { Sync } from './engine'
import { connect, loadConfig, SupabaseRemote } from './supabase'
/** Liga o motor ao app: quando sincronizar e o que mostrar. */
interface State { text: string; user: string | null; pending: number; busy: boolean; error: string; at: number }
let state: State = { text: '', user: null, pending: 0, busy: false, error: '', at: 0 }
const subs = new Set<() => void>()
function set(p: Partial<State>) {
  const s = { ...state, ...p }, left = s.pending ? ` ${s.pending} ${s.pending === 1 ? 'mudança espera' : 'mudanças esperam'} envio.` : ''
  s.text = !loadConfig() ? 'Só neste aparelho.' : !s.user ? 'Entre na conta para sincronizar.' + left : s.busy ? 'Sincronizando…' : s.error ? 'Sem sincronizar: ' + s.error + left
    : s.at ? 'Sincronizado às ' + new Date(s.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '.' + left : 'Aguardando.'
  state = s; subs.forEach(f => f())
}
export const useSync = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state)
let sync: Sync | null = null, wait = 0, again = false
const sb = () => { const c = loadConfig(); return c ? connect(c) : null }
export async function syncNow() {
  if (!sync || !state.user) return
  if (state.busy) { again = true; return }
  if (!navigator.onLine) return set({ error: 'sem internet.' })
  set({ busy: true })
  try { const r = await sync.run(); set({ busy: false, error: r.failed ? r.failed + ' itens recusados.' : '', at: Date.now() }) }
  catch (e) { set({ busy: false, error: /fetch|network/i.test((e as Error).message) ? 'servidor fora do ar ou sem internet.' : (e as Error).message }) }
  if (again) { again = false; soon() }
}
function soon(ms = 1500) { clearTimeout(wait); wait = window.setTimeout(() => void syncNow(), ms) }
export async function signIn(email: string, password: string) {
  const { error } = await sb()!.auth.signInWithPassword({ email, password })
  if (error) throw Error(/invalid login/i.test(error.message) ? 'E-mail ou senha errados.' : error.message)
}
export async function signInGoogle() {
  const { error } = await sb()!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })
  if (error) throw Error(error.message)
}
export async function signOut() { await sb()?.auth.signOut({ scope: 'local' }) }
export function startSync() {
  set({})
  liveQuery(() => db.outbox.count()).subscribe(n => { set({ pending: n }); if (n) soon() })
  const c = sb()
  if (!c) return
  sync = new Sync(db, new SupabaseRemote(c))
  let channel: ReturnType<typeof c.channel> | null = null
  // setTimeout: o cliente Supabase não deve ser chamado de dentro deste aviso.
  c.auth.onAuthStateChange((_e, s) => { setTimeout(() => {
    const user = s?.user.id ?? null, changed = user !== state.user
    set({ user })
    if (!changed) return
    if (channel) { void c.removeChannel(channel); channel = null }
    if (user) { channel = c.channel('novidades').on('postgres_changes', { event: '*', schema: 'public', table: 'sync_counters', filter: 'user_id=eq.' + user }, () => soon(500)).subscribe(); void syncNow() }
  }, 0) })
  addEventListener('online', () => soon(200))
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(200) })
  setInterval(() => { if (!document.hidden) void syncNow() }, 60000)
}
