import { _electron, expect, test } from '@playwright/test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
test('the .exe opens, saves, closes, reopens with everything and backs up', async ({}, info) => {
  const dir = info.outputPath('dados'),
    bk = join(dir, 'backups')
  const open = async () => {
    const app = await _electron.launch({
      executablePath: 'release/win-unpacked/Study Tracker.exe',
      env: { ...process.env, PAINEL_TEST_DIR: dir } as Record<string, string>,
    })
    const p = await app.firstWindow()
    p.on('pageerror', e => {
      throw e
    })
    const w = p.getByRole('button', { name: 'load sample subjects' })
    await expect(p.locator('#play').or(w)).toBeVisible()
    if (await w.isVisible()) await w.click()
    await expect(p.locator('#play')).toBeVisible()
    return { app, p }
  }
  let { app, p } = await open()
  expect(p.url()).toContain('app://painel/')
  expect(
    await p.evaluate(() => [
      typeof (window as never as { require: unknown }).require,
      typeof (window as never as { process: unknown }).process,
    ]),
  ).toEqual(['undefined', 'undefined'])
  await p.locator('#play').click()
  await expect(p.locator('#play')).toHaveText('Pause')
  await p.evaluate(() => {
    location.hash = 'questions'
  })
  await p.getByLabel('Done in Economics', { exact: true }).fill('10')
  await p.getByLabel('Correct in Economics', { exact: true }).fill('7')
  await p.getByRole('button', { name: 'Save questions' }).click()
  await expect(p.getByText('Questions saved')).toBeVisible()
  await expect
    .poll(
      () =>
        existsSync(bk) &&
        readdirSync(bk)
          .filter(f => /^backup-[\d-]+\.json$/.test(f))
          .some(f => readFileSync(join(bk, f), 'utf8').includes('"correct":7')),
      { timeout: 10000 },
    )
    .toBe(true)
  await p
    .evaluate(() => {
      location.href = 'https://example.com'
    })
    .catch(() => {})
  await p.waitForTimeout(800)
  expect(p.url()).toContain('app://painel/')
  expect(
    await p.evaluate(() =>
      (window as never as { desktop: { saveBackup(s: string): Promise<string> } }).desktop
        .saveBackup('{"app":"x"}')
        .then(
          () => 'accepted',
          () => 'refused',
        ),
    ),
  ).toBe('refused')
  await app.close()
  await new Promise(r => setTimeout(r, 3000))
  ;({ app, p } = await open())
  await expect(p.locator('#play')).toHaveText('Pause')
  await expect(p.locator('.today')).toContainText('7/10')
  expect((await p.locator('#clock').innerText()).split(':').reduce((a, x) => a * 60 + +x, 0)).toBeGreaterThanOrEqual(3)
  // Kill it, like a power cut
  await p.locator('#play').click()
  await expect(p.locator('#play')).toHaveText('Resume')
  await p.waitForTimeout(700)
  const pid = await app.evaluate(() => process.pid)
  execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'])
  await new Promise(r => setTimeout(r, 2500))
  ;({ app, p } = await open())
  await expect(p.locator('.today')).toContainText('7/10')
  await app.close()
})
