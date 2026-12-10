import { expect, test, chromium, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
/** A fresh browser starts on the welcome screen; the sample gives Math, Economics, Law, English, Logic and Accounting. */
async function sample(p: Page) { await p.getByRole('button', { name: 'load sample subjects' }).click(); await expect(p.locator('#play')).toBeVisible() }
test.beforeEach(async ({ page }) => { page.on('pageerror', e => { throw e }); await page.goto('/'); await sample(page) })
const go = (p: Page, n: string) => p.getByRole('navigation').getByRole('button', { name: n }).click()
const btn = (p: Page, n: string) => p.getByRole('button', { name: n, exact: true })
const dlg = (p: Page) => p.getByRole('dialog')
async function questions(p: Page, s: string, q: number, c: number) { await p.goto('/#questions'); await p.getByLabel('Done in ' + s, { exact: true }).fill(String(q)); await p.getByLabel('Correct in ' + s, { exact: true }).fill(String(c)); await btn(p, 'Save questions').click(); await expect(p.getByText('Questions saved')).toBeVisible() }
const secs = async (p: Page) => (await p.locator('#clock').innerText()).split(':').reduce((a, x) => a * 60 + +x, 0)

test('welcome: first subject by name opens the timer', async ({ browser }) => {
  const c = await browser.newContext(), p = await c.newPage(); await p.goto('http://localhost:4173/'); await expect(p.getByRole('heading', { name: /Welcome/ })).toBeVisible()
  await p.getByLabel('First subject name').fill('Spanish'); await btn(p, 'Add subject').click(); await expect(p.locator('#play')).toBeVisible(); await expect(p.getByLabel('Subject', { exact: true })).toHaveValue(/.+/); await c.close()
})
test('start is one tap; reload keeps the time', async ({ page }) => {
  await page.locator('#play').click(); await page.waitForTimeout(2200); await page.reload()
  expect(await secs(page)).toBeGreaterThanOrEqual(2); await expect(page.locator('#play')).toHaveText('Pause')
  await page.locator('#play').click(); const a = await secs(page); await page.waitForTimeout(1500); expect(await secs(page)).toBe(a)
  await page.locator('#play').click(); await btn(page, 'Save session').click()
  await dlg(page).getByLabel('Minutes').fill('90'); await dlg(page).getByLabel('Questions', { exact: true }).fill('20'); await dlg(page).getByLabel('Correct').fill('15'); await dlg(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.today')).toContainText('1h30'); await expect(page.locator('.today')).toContainText('15/20'); await expect(page.locator('#clock')).toHaveText('00:00:00')
  await page.reload(); await expect(page.locator('.today')).toContainText('1h30')
})
test('closing the whole browser keeps data and the running clock', async ({}, info) => {
  const channel = info.project.use.channel, dir = info.outputPath('profile'); let c = await chromium.launchPersistentContext(dir, { channel }), p = await c.newPage()
  await p.goto('http://localhost:4173'); await sample(p); await p.locator('#play').click(); await expect(p.locator('#play')).toHaveText('Pause'); await questions(p, 'Economics', 10, 7); await c.close()
  await new Promise(r => setTimeout(r, 2500)); c = await chromium.launchPersistentContext(dir, { channel }); p = await c.newPage(); await p.goto('http://localhost:4173')
  await expect(p.locator('#play')).toHaveText('Pause'); expect(await secs(p)).toBeGreaterThanOrEqual(2); await expect(p.locator('.today')).toContainText('7/10'); await c.close()
})
test('works offline, even when opened from scratch', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true); await page.reload(); await expect(page.locator('#play')).toBeVisible(); await questions(page, 'Economics', 10, 9)
  await context.setOffline(false); await page.reload(); await expect(page.getByText('9/10')).toBeVisible()
})
test('installable as an app', async ({ page }) => {
  const s = await page.context().newCDPSession(page), m = await s.send('Page.getAppManifest'); expect(m.errors).toEqual([]); expect(JSON.parse(m.data!).display).toBe('standalone')
  expect((await s.send('Page.getInstallabilityErrors')).installabilityErrors.filter(e => e.errorId !== 'in-incognito')).toEqual([])
})
test('questions: totals, errors and dashboard', async ({ page }) => {
  await page.goto('/#questions'); await page.getByLabel('Done in Economics', { exact: true }).fill('10'); await page.getByLabel('Correct in Economics', { exact: true }).fill('11'); await btn(page, 'Save questions').click(); await expect(page.getByRole('alert')).toContainText('Economics')
  await page.getByLabel('Correct in Economics', { exact: true }).fill('10'); await page.getByLabel('Done in Logic', { exact: true }).fill('90'); await page.getByLabel('Correct in Logic', { exact: true }).fill('45'); await expect(page.getByTestId('total-acc')).toHaveText('55%')
  await btn(page, 'Save questions').click(); await go(page, 'Dashboard'); await expect(page.locator('main')).toContainText('55%')
})
test('double click saves once', async ({ page }) => {
  await page.goto('/#questions'); await page.getByLabel('Done in Economics', { exact: true }).fill('10'); await page.getByLabel('Correct in Economics', { exact: true }).fill('5'); await btn(page, 'Save questions').dblclick(); await page.waitForTimeout(400)
  await page.goto('/#history'); await btn(page, 'List').click(); await expect(page.getByText(/^\d+ sessions, showing/)).toHaveText('1 sessions, showing 1')
})
test('subjects: add without weight, link to project, archive and restore', async ({ page }) => {
  await go(page, 'Subjects'); const n = page.getByLabel('New subject name'); await n.fill('Auditing'); await btn(page, 'Add').click(); await expect(btn(page, 'Archive Auditing')).toBeVisible(); await expect(page.getByLabel('Weight of Auditing')).toHaveCount(0)
  await n.fill('auditing'); await btn(page, 'Add').click(); await expect(page.getByText(/already exists/)).toBeVisible()
  await go(page, 'Projects'); await btn(page, 'Add Auditing to project').click(); await expect(page.getByLabel('Weight of Auditing')).toHaveValue('1')
  await questions(page, 'Auditing', 5, 4); await go(page, 'Subjects'); await btn(page, 'Archive Auditing').click(); await dlg(page).getByRole('button', { name: 'Archive' }).click()
  await go(page, 'Projects'); await expect(page.getByLabel('Weight of Auditing')).toHaveCount(0)
  await go(page, 'History'); await expect(page.locator('main')).toContainText('Auditing'); await go(page, 'Subjects'); await btn(page, 'Restore').click(); await go(page, 'Projects'); await expect(page.getByLabel('Weight of Auditing')).toBeVisible()
})
test('projects: hours belong to the subject; the project picks what shows', async ({ page }) => {
  await questions(page, 'Economics', 10, 8)
  await go(page, 'Projects'); await btn(page, 'New project').click(); await dlg(page).getByRole('textbox').fill('Languages'); await dlg(page).getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('No subjects in this project yet')).toBeVisible(); await btn(page, 'Add Economics to project').click()
  await expect(page.locator('main table').first()).toContainText('80%')
  await page.goto('/#questions'); await expect(page.getByLabel('Done in Economics', { exact: true })).toBeVisible(); await expect(page.getByLabel('Done in Math', { exact: true })).toHaveCount(0)
  await go(page, 'Projects'); await btn(page, 'Delete').click(); await dlg(page).getByRole('button', { name: 'Delete' }).click()
  await page.goto('/#questions'); await expect(page.getByLabel('Done in Math', { exact: true })).toBeVisible()
})
test('history: list, week, month, edit, delete and undo', async ({ page }) => {
  await questions(page, 'Economics', 10, 8); await go(page, 'History'); await expect(page.locator('.wk')).toContainText('80%'); await btn(page, 'Month').click(); await expect(page.locator('.cal')).toContainText('Economics')
  await btn(page, 'List').click(); await btn(page, 'Edit').first().click(); await dlg(page).getByLabel('Correct').fill('9'); await dlg(page).getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.locator('main')).toContainText('9/10')
  await btn(page, 'Edit').first().click(); await dlg(page).getByRole('button', { name: 'Delete' }).click(); await expect(page.locator('main')).not.toContainText('9/10'); await btn(page, 'Undo').click(); await expect(page.locator('main')).toContainText('9/10')
})
test('mock exam: total and weakest subjects', async ({ page }) => {
  await go(page, 'Mock exams'); await btn(page, 'New mock exam').first().click(); await dlg(page).getByLabel('Name').fill('Practice 1')
  for (const [s, q, c] of [['Economics', '10', '9'], ['Logic', '10', '3'], ['Law', '20', '10']]) { await dlg(page).getByLabel('Questions in ' + s, { exact: true }).fill(q!); await dlg(page).getByLabel('Correct in ' + s, { exact: true }).fill(c!) }
  await expect(dlg(page)).toContainText('22/40, 55%'); await dlg(page).getByRole('button', { name: 'Save' }).click(); const r = page.getByTestId('mock-detail').locator('tbody tr'); await expect(r.first()).toContainText('Logic'); await expect(r.first()).toContainText('▼'); await expect(r.last()).not.toContainText('▼')
})
test('JSON backup: download and restore in another browser', async ({ page, browser }) => {
  await questions(page, 'Economics', 10, 8); await page.goto('/#settings'); const w = page.waitForEvent('download'); await btn(page, 'Export JSON').click(); const f = await (await w).path(); expect(JSON.parse(readFileSync(f, 'utf8')).app).toBe('painel-estudos')
  const c = await browser.newContext(), p = await c.newPage(); await p.goto('http://localhost:4173/#settings'); await p.getByTestId('json').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') }); await expect(p.getByText(/not a backup/)).toBeVisible()
  await p.getByTestId('json').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(f) }); await btn(p, 'Restore').click(); await expect(p.getByText('Backup restored')).toBeVisible(); await go(p, 'History'); await expect(p.locator('.wk')).toContainText('80%'); await c.close()
})
test('the database secret key is refused on screen', async ({ page }) => { await page.goto('/#settings'); await page.getByLabel('Project URL').fill('https://x.supabase.co'); await page.getByLabel('Public key').fill('sb_secret_' + 'x'.repeat(30)); await btn(page, 'Connect').click(); await expect(page.getByText(/secret key/)).toBeVisible(); expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('sb_secret') })
test('HTML in text shows as text', async ({ page }) => { await go(page, 'Subjects'); await page.getByLabel('New subject name').fill('<img src=x onerror=alert(1)>'); await btn(page, 'Add').click(); await expect(page.locator('main img')).toHaveCount(0) })
for (const [w, h] of [[360, 740], [375, 812], [768, 1024], [1280, 800], [1440, 900]] as const) test(`screens at ${w}px never scroll sideways`, async ({ page }) => {
  // Every screen also loads without console errors or failed requests.
  const errors: string[] = []
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }); page.on('requestfailed', r => errors.push(r.url() + ' ' + r.failure()?.errorText))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url() + ' ' + r.status()) })
  await page.setViewportSize({ width: w, height: h }); await questions(page, 'Law', 25, 18)
  for (const t of ['study', 'questions', 'dashboard', 'projects', 'mocks', 'subjects', 'history', 'settings']) { await page.goto('/#' + t); await page.waitForTimeout(250); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), t).toBeLessThanOrEqual(0); await page.screenshot({ path: `test-results/screens/${t}-${w}.png`, fullPage: true }) }
  expect(errors).toEqual([])
})
