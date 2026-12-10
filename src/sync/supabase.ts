import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Change, Pulled, PushResult, Remote } from './engine'
export interface Config {
  url: string
  key: string
}
const KEY = 'painel.supabase'
/** Accepts only a public key. A secret key would bypass row level security. */
export function checkConfig(c: Config): Config {
  const url = c.url.trim().replace(/\/+$/, ''),
    key = c.key.trim()
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw Error('Invalid URL.')
  }
  if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1')
    throw Error('The URL must start with https.')
  if (key.length < 20) throw Error('Invalid key.')
  let role: unknown = 'anon'
  try {
    role = JSON.parse(atob(key.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))).role
  } catch {
    /* new-style key, not a JWT */
  }
  // A legacy JWT key must be the anon one: any other role (service_role, supabase_admin...) bypasses RLS.
  if (key.startsWith('sb_secret_') || (role !== undefined && role !== 'anon'))
    throw Error('That is a secret key. Use the public key (anon or publishable).')
  return { url: u.origin, key }
}
export function loadConfig(): Config | null {
  try {
    const s = localStorage.getItem(KEY)
    if (s) return checkConfig(JSON.parse(s))
  } catch {
    /* ignore */
  }
  const url = import.meta.env.VITE_SUPABASE_URL,
    key = import.meta.env.VITE_SUPABASE_KEY
  try {
    return url && key ? checkConfig({ url, key }) : null
  } catch {
    return null
  }
}
export const saveConfig = (c: Config | null) =>
  c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY)
let client: SupabaseClient | null = null
export function connect(c: Config) {
  return (client ??= createClient(c.url, c.key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'painel.auth' },
  }))
}

export class SupabaseRemote implements Remote {
  constructor(private sb: SupabaseClient) {}
  async userId() {
    return (await this.sb.auth.getSession()).data.session?.user.id ?? null
  }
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
