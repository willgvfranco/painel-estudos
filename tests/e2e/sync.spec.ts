import { expect, test, type Browser } from '@playwright/test'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
// Fake server: the same HTTP calls as Supabase, running the project SQL on real Postgres.
const U = '11111111-1111-4111-8111-111111111111',
  SYNCED = /^Synced at \d\d:\d\d\.$/
async function server() {
  const pg = new PGlite()
  await pg.exec(
    `create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${U}'); create function auth.uid() returns uuid language sql stable as $$ select '${U}'::uuid $$; grant usage on schema auth, public to authenticated; grant execute on function auth.uid() to authenticated;`,
  )
  await pg.exec(readFileSync('supabase/migrations/001_inicial.sql', 'utf8'))
  return pg
}
async function device(browser: Browser, pg: PGlite) {
  const c = await browser.newContext({ serviceWorkers: 'block' }),
    p = await c.newPage()
  p.on('pageerror', e => {
    throw e
  })
  await c.route('https://teste.supabase.co/**', async r => {
    const q = r.request(),
      u = new URL(q.url()),
      headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      }
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers })
    if (u.pathname === '/auth/v1/token')
      return r.fulfill({
        headers,
        json: {
          access_token: 'teste.teste.teste',
          refresh_token: 'r',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: U, email: 'teste@example.com', aud: 'authenticated' },
        },
      })
    const b = q.postDataJSON()
    if (u.pathname === '/rest/v1/rpc/sync_pull')
      return r.fulfill({
        headers,
        json: (await pg.query<{ r: unknown }>('select sync_pull($1,$2) r', [b.since, b.lim])).rows[0]!.r,
      })
    if (u.pathname === '/rest/v1/rpc/sync_push')
      return r.fulfill({
        headers,
        json: (await pg.query<{ r: unknown }>('select sync_push($1::jsonb) r', [JSON.stringify(b.changes)])).rows[0]!.r,
      })
    return r.fulfill({ status: 404, headers, json: {} })
  })
  await p.goto('http://localhost:4173/#settings')
  await p.getByLabel('Project URL').fill('https://teste.supabase.co')
  await p.getByLabel('Public key').fill('sb_publishable_teste_teste_teste')
  await p.getByRole('button', { name: 'Connect' }).click()
  await p.getByLabel('Email').fill('teste@example.com')
  await p.getByLabel('Password').fill('test-password')
  await p.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(p.getByTestId('sync-status')).toHaveText(SYNCED, { timeout: 15000 })
  return { c, p }
}
test('phone and computer: what one saves shows on the other', async ({ browser }) => {
  const pg = await server(),
    a = await device(browser, pg),
    b = await device(browser, pg)
  await a.p.evaluate(() => {
    location.hash = 'study'
  })
  await a.p.getByRole('button', { name: 'load sample subjects' }).click()
  await a.p.evaluate(() => {
    location.hash = 'settings'
  })
  await expect(a.p.getByTestId('sync-status')).toHaveText(SYNCED, { timeout: 15000 })
  await a.c.setOffline(true)
  await a.p.evaluate(() => {
    location.hash = 'questions'
  })
  await a.p.getByLabel('Done in Economics', { exact: true }).fill('10')
  await a.p.getByLabel('Correct in Economics', { exact: true }).fill('7')
  await a.p.getByRole('button', { name: 'Save questions' }).click()
  await expect(a.p.getByText('7/10')).toBeVisible()
  await a.p.evaluate(() => {
    location.hash = 'study'
  })
  await a.p.locator('#play').click()
  await a.c.setOffline(false)
  await a.p.evaluate(() => {
    location.hash = 'settings'
  })
  await expect(a.p.getByTestId('sync-status')).toHaveText(SYNCED, { timeout: 15000 })
  await b.p.getByRole('button', { name: 'Sync now' }).click()
  await b.p.evaluate(() => {
    location.hash = 'study'
  })
  await expect(b.p.locator('.today')).toContainText('7/10')
  await expect(b.p.locator('#play')).toHaveText('Pause')
  await b.p.waitForTimeout(1500)
  await b.p.locator('#play').click()
  await b.p.evaluate(() => {
    location.hash = 'settings'
  })
  await expect(b.p.getByTestId('sync-status')).toHaveText(SYNCED, { timeout: 15000 })
  // The status text can already read "Synced" from a previous run, so retry until the pause arrives.
  await expect(async () => {
    await a.p.evaluate(() => {
      location.hash = 'settings'
    })
    await a.p.getByRole('button', { name: 'Sync now' }).click()
    await a.p.evaluate(() => {
      location.hash = 'study'
    })
    await expect(a.p.locator('#play')).toHaveText('Resume', { timeout: 2000 })
  }).toPass({ timeout: 20000 })
})
