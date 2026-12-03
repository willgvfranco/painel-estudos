import { _electron, expect, test } from '@playwright/test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
test('o .exe abre, salva, fecha, reabre com tudo e faz backup', async ({}, info) => {
  const dir = info.outputPath('dados'), bk = join(dir, 'backups')
  const open = async () => { const app = await _electron.launch({ executablePath: 'release/win-unpacked/Painel de Estudos.exe', env: { ...process.env, PAINEL_TEST_DIR: dir } as Record<string, string> }); const p = await app.firstWindow(); p.on('pageerror', e => { throw e }); await expect(p.locator('#play')).toBeVisible(); return { app, p } }
  let { app, p } = await open()
  expect(p.url()).toContain('app://painel/')
  expect(await p.evaluate(() => [typeof (window as never as { require: unknown }).require, typeof (window as never as { process: unknown }).process])).toEqual(['undefined', 'undefined'])
  await p.locator('#play').click(); await expect(p.locator('#play')).toHaveText('Pausar')
  await p.evaluate(() => { location.hash = 'questoes' }); await p.getByLabel('Feitas em Economia', { exact: true }).fill('10'); await p.getByLabel('Acertos em Economia', { exact: true }).fill('7'); await p.getByRole('button', { name: 'Salvar questões' }).click(); await expect(p.getByText('Questões salvas')).toBeVisible()
  await expect.poll(() => existsSync(bk) && readdirSync(bk).filter(f => /^painel-[\d-]+\.json$/.test(f)).some(f => readFileSync(join(bk, f), 'utf8').includes('"correct":7')), { timeout: 10000 }).toBe(true)
  await p.evaluate(() => { location.href = 'https://example.com' }).catch(() => {}); await p.waitForTimeout(800); expect(p.url()).toContain('app://painel/')
  expect(await p.evaluate(() => (window as never as { desktop: { saveBackup(s: string): Promise<string> } }).desktop.saveBackup('{"app":"x"}').then(() => 'aceitou', () => 'recusou'))).toBe('recusou')
  await app.close(); await new Promise(r => setTimeout(r, 3000)); ({ app, p } = await open())
  await expect(p.locator('#play')).toHaveText('Pausar'); await expect(p.locator('.today')).toContainText('7/10')
  expect((await p.locator('#clock').innerText()).split(':').reduce((a, x) => a * 60 + +x, 0)).toBeGreaterThanOrEqual(3)
  // Encerrar à força, como numa queda de energia
  await p.locator('#play').click(); await expect(p.locator('#play')).toHaveText('Continuar'); await p.waitForTimeout(700)
  const pid = await app.evaluate(() => process.pid); execFileSync('taskkill', ['/PID', String(pid), '/T', '/F']); await new Promise(r => setTimeout(r, 2500)); ({ app, p } = await open())
  await expect(p.locator('.today')).toContainText('7/10'); await app.close()
})
