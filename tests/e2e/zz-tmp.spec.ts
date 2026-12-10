import { test } from '@playwright/test'
test('tmp welcome shots', async ({ page }) => {
  for (const w of [360, 1280]) { await page.setViewportSize({ width: w, height: 800 }); await page.goto('/'); await page.waitForTimeout(300); await page.screenshot({ path: `test-results/tmp/welcome-${w}.png`, fullPage: true }) }
  await page.getByRole('button', { name: 'load sample subjects' }).click(); await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/#history'); await page.getByRole('button', { name: 'List', exact: true }).click(); await page.waitForTimeout(200); await page.screenshot({ path: 'test-results/tmp/history-list-360.png' })
  await page.goto('/#dashboard'); await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/tmp/dash-360.png' })
  await page.goto('/#study'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.screenshot({ path: 'test-results/tmp/focus-360.png' })
})
