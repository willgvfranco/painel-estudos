import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Change, Pulled, PushResult, Remote } from './engine'
export interface Config { url: string; key: string }
const KEY = 'painel.supabase'
/** Só aceita chave pública. A chave secreta daria acesso a tudo. */
export function checkConfig(c: Config): Config {
  const url = c.url.trim().replace(/\/+$/, ''), key = c.key.trim()
  let u: URL
  try { u = new URL(url) } catch { throw Error('Endereço inválido.') }
  if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') throw Error('O endereço precisa começar com https.')
  if (key.length < 20) throw Error('Chave inválida.')
  let role = ''
  try { role = JSON.parse(atob(key.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))).role } catch { /* chave nova, sem JWT */ }
  if (key.startsWith('sb_secret_') || role === 'service_role') throw Error('Essa é a chave secreta. Use a chave pública (anon ou publishable).')
  return { url: u.origin, key }
}
export function loadConfig(): Config | null {
  try { const s = localStorage.getItem(KEY); if (s) return checkConfig(JSON.parse(s)) } catch { /* ignora */ }
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_KEY
  try { return url && key ? checkConfig({ url, key }) : null } catch { return null }
}
export const saveConfig = (c: Config | null) => c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY)
let client: SupabaseClient | null = null
export function connect(c: Config) { return client ??= createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'painel.auth' } }) }

export class SupabaseRemote implements Remote {
  constructor(private sb: SupabaseClient) {}
  async userId() { return (await this.sb.auth.getSession()).data.session?.user.id ?? null }
  async pull(since: number, limit: number) {
    const { data, error } = await this.sb.rpc('sync_pull', { since, lim: limit })
    if (error) throw Error(error.message)
    return data as Pulled[]
  }
  async push(changes: Change[]) {
    const { data, error } = await this.sb.rpc('sync_push', { changes })
    if (error) throw Error(error.message)
    return data as PushResult[]
  }
}
