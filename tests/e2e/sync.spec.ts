import { expect, test, type Browser } from '@playwright/test'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
// Servidor simulado: mesmas chamadas HTTP do Supabase, com o SQL do projeto rodando em Postgres de verdade.
const U = '11111111-1111-4111-8111-111111111111'
async function server() {
  const pg = new PGlite()
  await pg.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${U}'); create function auth.uid() returns uuid language sql stable as $$ select '${U}'::uuid $$; grant usage on schema auth, public to authenticated; grant execute on function auth.uid() to authenticated;`)
  await pg.exec(readFileSync('supabase/migrations/001_inicial.sql', 'utf8'))
  return pg
}
async function device(browser: Browser, pg: PGlite) {
  const c = await browser.newContext({ serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => { throw e })
  await c.route('https://teste.supabase.co/**', async r => {
    const q = r.request(), u = new URL(q.url()), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers })
    if (u.pathname === '/auth/v1/token') return r.fulfill({ headers, json: { access_token: 'teste.teste.teste', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: U, email: 'teste@example.com', aud: 'authenticated' } } })
    const b = q.postDataJSON()
    if (u.pathname === '/rest/v1/rpc/sync_pull') return r.fulfill({ headers, json: (await pg.query<{ r: unknown }>('select sync_pull($1,$2) r', [b.since, b.lim])).rows[0]!.r })
    if (u.pathname === '/rest/v1/rpc/sync_push') return r.fulfill({ headers, json: (await pg.query<{ r: unknown }>('select sync_push($1::jsonb) r', [JSON.stringify(b.changes)])).rows[0]!.r })
    return r.fulfill({ status: 404, headers, json: {} })
  })
  await p.goto('http://localhost:4173/#ajustes'); await p.getByLabel('Endereço do projeto').fill('https://teste.supabase.co'); await p.getByLabel('Chave pública').fill('sb_publishable_teste_teste_teste'); await p.getByRole('button', { name: 'Conectar' }).click()
  await p.getByLabel('E-mail').fill('teste@example.com'); await p.getByLabel('Senha').fill('senha-de-teste'); await p.getByRole('button', { name: 'Entrar', exact: true }).click(); await expect(p.getByTestId('sync-status')).toHaveText(/^Sincronizado às \d\d:\d\d\.$/, { timeout: 15000 })
  return { c, p }
}
test('celular e computador: o que salva num aparece no outro', async ({ browser }) => {
  const pg = await server(), a = await device(browser, pg), b = await device(browser, pg)
  await a.c.setOffline(true); await a.p.evaluate(() => { location.hash = 'questoes' }); await a.p.getByLabel('Feitas em Economia', { exact: true }).fill('10'); await a.p.getByLabel('Acertos em Economia', { exact: true }).fill('7'); await a.p.getByRole('button', { name: 'Salvar questões' }).click(); await expect(a.p.getByText('7/10')).toBeVisible()
  await a.p.evaluate(() => { location.hash = 'estudar' }); await a.p.locator('#play').click()
  await a.c.setOffline(false); await a.p.evaluate(() => { location.hash = 'ajustes' }); await expect(a.p.getByTestId('sync-status')).toHaveText(/^Sincronizado às \d\d:\d\d\.$/, { timeout: 15000 })
  await b.p.getByRole('button', { name: 'Sincronizar agora' }).click(); await b.p.evaluate(() => { location.hash = 'estudar' })
  await expect(b.p.locator('.today')).toContainText('7/10'); await expect(b.p.locator('#play')).toHaveText('Pausar')
  await b.p.waitForTimeout(1500); await b.p.locator('#play').click(); await b.p.evaluate(() => { location.hash = 'ajustes' }); await expect(b.p.getByTestId('sync-status')).toHaveText(/^Sincronizado às \d\d:\d\d\.$/, { timeout: 15000 })
  await a.p.getByRole('button', { name: 'Sincronizar agora' }).click(); await a.p.evaluate(() => { location.hash = 'estudar' }); await expect(a.p.locator('#play')).toHaveText('Continuar')
})
