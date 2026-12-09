import { expect, test, chromium, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
test.beforeEach(async ({ page }) => { page.on('pageerror', e => { throw e }); await page.goto('/'); await expect(page.locator('#play')).toBeVisible() })
const go = (p: Page, n: string) => p.getByRole('navigation').getByRole('button', { name: n }).click()
const btn = (p: Page, n: string) => p.getByRole('button', { name: n, exact: true })
const dlg = (p: Page) => p.getByRole('dialog')
async function questions(p: Page, s: string, q: number, c: number) { await p.goto('/#questoes'); await p.getByLabel('Feitas em ' + s, { exact: true }).fill(String(q)); await p.getByLabel('Acertos em ' + s, { exact: true }).fill(String(c)); await btn(p, 'Salvar questões').click(); await expect(p.getByText('Questões salvas')).toBeVisible() }
const secs = async (p: Page) => (await p.locator('#clock').innerText()).split(':').reduce((a, x) => a * 60 + +x, 0)

test('abrir e dar play são dois toques; fechar e abrir não perde o tempo', async ({ page }) => {
  await page.locator('#play').click(); await page.waitForTimeout(2200); await page.reload()
  expect(await secs(page)).toBeGreaterThanOrEqual(2); await expect(page.locator('#play')).toHaveText('Pausar')
  await page.locator('#play').click(); const a = await secs(page); await page.waitForTimeout(1500); expect(await secs(page)).toBe(a)
  await page.locator('#play').click(); await btn(page, 'Salvar sessão').click()
  await dlg(page).getByLabel('Minutos').fill('90'); await dlg(page).getByLabel('Questões', { exact: true }).fill('20'); await dlg(page).getByLabel('Acertos').fill('15'); await dlg(page).getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.locator('.today')).toContainText('1h30'); await expect(page.locator('.today')).toContainText('15/20'); await expect(page.locator('#clock')).toHaveText('00:00:00')
  await page.reload(); await expect(page.locator('.today')).toContainText('1h30')
})
test('fechar o navegador inteiro mantém os dados e o relógio', async ({}, info) => {
  const dir = info.outputPath('perfil'); let c = await chromium.launchPersistentContext(dir, { channel: 'msedge' }), p = await c.newPage()
  await p.goto('http://localhost:4173'); await p.locator('#play').click(); await expect(p.locator('#play')).toHaveText('Pausar'); await questions(p, 'Economia', 10, 7); await c.close()
  await new Promise(r => setTimeout(r, 2500)); c = await chromium.launchPersistentContext(dir, { channel: 'msedge' }); p = await c.newPage(); await p.goto('http://localhost:4173')
  await expect(p.locator('#play')).toHaveText('Pausar'); expect(await secs(p)).toBeGreaterThanOrEqual(2); await expect(p.locator('.today')).toContainText('7/10'); await c.close()
})
test('funciona sem internet, inclusive abrindo do zero', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true); await page.reload(); await expect(page.locator('#play')).toBeVisible(); await questions(page, 'Economia', 10, 9)
  await context.setOffline(false); await page.reload(); await expect(page.getByText('9/10')).toBeVisible()
})
test('pode ser instalado como app', async ({ page }) => {
  const s = await page.context().newCDPSession(page), m = await s.send('Page.getAppManifest'); expect(m.errors).toEqual([]); expect(JSON.parse(m.data!).display).toBe('standalone')
  expect((await s.send('Page.getInstallabilityErrors')).installabilityErrors.filter(e => e.errorId !== 'in-incognito')).toEqual([])
})
test('questões: soma, erro e painel', async ({ page }) => {
  await page.goto('/#questoes'); await page.getByLabel('Feitas em Economia', { exact: true }).fill('10'); await page.getByLabel('Acertos em Economia', { exact: true }).fill('11'); await btn(page, 'Salvar questões').click(); await expect(page.getByRole('alert')).toContainText('Economia')
  await page.getByLabel('Acertos em Economia', { exact: true }).fill('10'); await page.getByLabel('Feitas em Raciocínio Lógico', { exact: true }).fill('90'); await page.getByLabel('Acertos em Raciocínio Lógico', { exact: true }).fill('45'); await expect(page.getByTestId('total-acc')).toHaveText('55%')
  await btn(page, 'Salvar questões').click(); await go(page, 'Painel'); await expect(page.locator('main')).toContainText('55%')
})
test('duplo clique não salva duas vezes', async ({ page }) => {
  await page.goto('/#questoes'); await page.getByLabel('Feitas em Economia', { exact: true }).fill('10'); await page.getByLabel('Acertos em Economia', { exact: true }).fill('5'); await btn(page, 'Salvar questões').dblclick(); await page.waitForTimeout(400)
  await page.goto('/#historico'); await btn(page, 'Lista').click(); await expect(page.getByText(/^\d+ sessões, mostrando/)).toHaveText('1 sessões, mostrando 1')
})
test('matérias: adicionar sem peso, ligar ao projeto, remover e restaurar', async ({ page }) => {
  await go(page, 'Matérias'); const n = page.getByLabel('Nome da nova matéria'); await n.fill('Auditoria'); await btn(page, 'Adicionar').click(); await expect(btn(page, 'Remover Auditoria')).toBeVisible(); await expect(page.getByLabel('Peso de Auditoria')).toHaveCount(0)
  await n.fill('auditoria'); await btn(page, 'Adicionar').click(); await expect(page.getByText(/já existe/)).toBeVisible()
  await go(page, 'Projetos'); await btn(page, 'Adicionar Auditoria ao projeto').click(); await expect(page.getByLabel('Peso de Auditoria')).toHaveValue('1')
  await questions(page, 'Auditoria', 5, 4); await go(page, 'Matérias'); await btn(page, 'Remover Auditoria').click(); await dlg(page).getByRole('button', { name: 'Remover' }).click()
  await go(page, 'Projetos'); await expect(page.getByLabel('Peso de Auditoria')).toHaveCount(0)
  await go(page, 'Histórico'); await expect(page.locator('main')).toContainText('Auditoria'); await go(page, 'Matérias'); await btn(page, 'Restaurar').click(); await go(page, 'Projetos'); await expect(page.getByLabel('Peso de Auditoria')).toBeVisible()
})
test('projetos: matéria leva as horas e o projeto escolhe o que aparece', async ({ page }) => {
  await questions(page, 'Economia', 10, 8)
  await go(page, 'Projetos'); await btn(page, 'Novo projeto').click(); await dlg(page).getByRole('textbox').fill('Inglês'); await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Nenhuma matéria neste projeto')).toBeVisible(); await btn(page, 'Adicionar Economia ao projeto').click()
  await expect(page.locator('main table').first()).toContainText('80%')
  await page.goto('/#questoes'); await expect(page.getByLabel('Feitas em Economia', { exact: true })).toBeVisible(); await expect(page.getByLabel('Feitas em Português', { exact: true })).toHaveCount(0)
  await go(page, 'Projetos'); await btn(page, 'Apagar').click(); await dlg(page).getByRole('button', { name: 'Apagar' }).click()
  await page.goto('/#questoes'); await expect(page.getByLabel('Feitas em Português', { exact: true })).toBeVisible()
})
test('tags: criar, usar e filtrar no painel', async ({ page }) => {
  await go(page, 'Matérias'); await page.getByLabel(/^Nova tag em Assunto/).click(); await dlg(page).getByRole('textbox').fill('Juros'); await dlg(page).getByRole('button', { name: 'Salvar' }).click(); await expect(btn(page, 'Juros')).toBeVisible()
  await page.goto('/#questoes'); await page.locator('summary').click(); await page.locator('details').getByRole('button', { name: 'Juros' }).click(); await questions(page, 'Economia', 10, 8)
  await go(page, 'Histórico'); await page.getByLabel('Tag', { exact: true }).selectOption({ label: await page.getByLabel('Tag', { exact: true }).locator('option', { hasText: 'Juros' }).innerText() }); await expect(page.locator('main')).toContainText('Economia')
})
test('histórico: lista, semana, mês, editar, apagar e desfazer', async ({ page }) => {
  await questions(page, 'Economia', 10, 8); await go(page, 'Histórico'); await expect(page.locator('.wk')).toContainText('80%'); await btn(page, 'Mês').click(); await expect(page.locator('.cal')).toContainText('Economia')
  await btn(page, 'Lista').click(); await btn(page, 'Editar').first().click(); await dlg(page).getByLabel('Acertos').fill('9'); await dlg(page).getByRole('button', { name: 'Salvar', exact: true }).click(); await expect(page.locator('main')).toContainText('9/10')
  await btn(page, 'Editar').first().click(); await dlg(page).getByRole('button', { name: 'Apagar' }).click(); await expect(page.locator('main')).not.toContainText('9/10'); await btn(page, 'Desfazer').click(); await expect(page.locator('main')).toContainText('9/10')
})
test('simulado: total e piores matérias', async ({ page }) => {
  await go(page, 'Simulados'); await btn(page, 'Novo simulado').click(); await dlg(page).getByLabel('Nome').fill('FURB 1')
  for (const [s, q, c] of [['Economia', '10', '9'], ['Raciocínio Lógico', '10', '3'], ['Direito Tributário', '20', '10']]) { await dlg(page).getByLabel('Questões de ' + s, { exact: true }).fill(q!); await dlg(page).getByLabel('Acertos de ' + s, { exact: true }).fill(c!) }
  await expect(dlg(page)).toContainText('22/40, 55%'); await dlg(page).getByRole('button', { name: 'Salvar' }).click(); const r = page.getByTestId('mock-detail').locator('tbody tr'); await expect(r.first()).toContainText('Raciocínio Lógico'); await expect(r.first()).toContainText('▼'); await expect(r.last()).not.toContainText('▼')
})
test('flashcards: adicionar rápido, colar, revisar, desfazer, separado das questões', async ({ page }) => {
  await page.goto('/#flashcards'); await btn(page, 'Adicionar').click(); await page.getByLabel('Pergunta').fill('P1'); await page.getByLabel('Resposta').fill('R1'); await page.keyboard.press('Control+Enter'); await expect(page.getByLabel('Pergunta')).toHaveValue(''); await expect(page.getByLabel('Pergunta')).toBeFocused()
  await page.locator('summary').last().click(); await page.getByLabel('Vários flashcards').fill('P2 ; R2\nP3 ; R3'); await btn(page, 'Adicionar todos').click()
  await btn(page, 'Revisar').click(); await btn(page, 'Revisar 3 cards').click(); await btn(page, 'Mostrar resposta').click(); await page.getByRole('button', { name: /^Fácil/ }).click(); await expect(page.getByText('Faltam 2')).toBeVisible()
  await btn(page, 'Desfazer').click(); await expect(page.getByText('Faltam 3')).toBeVisible(); await page.getByRole('button', { name: /^Difícil/ }).click(); await expect(page.getByText('Faltam 3')).toBeVisible()
  for (let i = 0; i < 3; i++) { await btn(page, 'Mostrar resposta').click(); await page.getByRole('button', { name: /^Médio/ }).click() }
  await expect(page.getByText('Revisão concluída')).toBeVisible(); await btn(page, 'Voltar').click(); await expect(btn(page, 'Nenhum card com estes filtros')).toBeDisabled()
  await page.goto('/#historico'); await expect(page.getByText('Nenhuma sessão neste período.')).toBeVisible()
})
test('backup JSON: baixar e restaurar em outro navegador', async ({ page, browser }) => {
  await questions(page, 'Economia', 10, 8); await page.goto('/#ajustes'); const w = page.waitForEvent('download'); await btn(page, 'Exportar JSON').click(); const f = await (await w).path(); expect(JSON.parse(readFileSync(f, 'utf8')).app).toBe('painel-estudos')
  const c = await browser.newContext(), p = await c.newPage(); await p.goto('http://localhost:4173/#ajustes'); await p.getByTestId('json').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') }); await expect(p.getByText(/não é um backup/)).toBeVisible()
  await p.getByTestId('json').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(f) }); await btn(p, 'Restaurar').click(); await expect(p.getByText('Backup restaurado')).toBeVisible(); await go(p, 'Histórico'); await expect(p.locator('.wk')).toContainText('80%'); await c.close()
})
test('chave secreta do banco é recusada na tela', async ({ page }) => { await page.goto('/#ajustes'); await page.getByLabel('Endereço do projeto').fill('https://x.supabase.co'); await page.getByLabel('Chave pública').fill('sb_secret_' + 'x'.repeat(30)); await btn(page, 'Conectar').click(); await expect(page.getByText(/secreta/)).toBeVisible(); expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('sb_secret') })
test('texto com HTML aparece como texto', async ({ page }) => { await go(page, 'Matérias'); await page.getByLabel('Nome da nova matéria').fill('<img src=x onerror=alert(1)>'); await btn(page, 'Adicionar').click(); await expect(page.locator('main img')).toHaveCount(0) })
for (const [w, h] of [[360, 740], [768, 1024], [1280, 800]] as const) test(`telas em ${w}px sem rolar para o lado`, async ({ page }, info) => {
  await page.setViewportSize({ width: w, height: h }); await page.evaluate(() => localStorage.clear()); await questions(page, 'Direito Tributário', 25, 18)
  await page.goto('/#flashcards'); await btn(page, 'Adicionar').click(); await page.getByLabel('Pergunta').fill('P'); await page.getByLabel('Resposta').fill('R'); await btn(page, 'Salvar e fazer outro').click()
  for (const t of ['estudar', 'questoes', 'flashcards', 'painel', 'simulados', 'materias', 'historico', 'ajustes']) { await page.goto('/#' + t); await page.waitForTimeout(250); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), t).toBeLessThanOrEqual(0); await page.screenshot({ path: `test-results/telas/${t}-${w}.png`, fullPage: true }) }
})
