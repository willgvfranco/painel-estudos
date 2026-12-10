import { expect, test, type Page } from '@playwright/test'
import { today, addDays } from '../../src/domain/dates'
/** 45 days of believable study, imported through the CSV screen like a user would. */
function csv() {
  const subjects = ['Math', 'Economics', 'Law', 'English', 'Logic', 'Accounting'],
    rows = ['day;subject;minutes;questions;correct;note']
  let seed = 3
  const r = (k: number) => (seed = (seed * 16807) % 2147483647) % k
  for (let i = 44; i >= 1; i--) {
    if (r(7) === 0) continue
    const day = addDays(today(), -i),
      n = 1 + r(3)
    for (let j = 0; j < n; j++) {
      const q = r(3) ? 0 : 10 + r(30)
      rows.push(
        [day, subjects[(i + j * 2) % subjects.length], 35 + r(80), q, Math.round(q * (0.55 + r(35) / 100)), ''].join(
          ';',
        ),
      )
    }
  }
  return rows.join('\n')
}
async function shot(p: Page, hash: string, file: string) {
  await p.goto('/#' + hash)
  await p.waitForTimeout(600)
  await p.screenshot({ path: `docs/images/${file}.png` })
}
test('README screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.getByRole('button', { name: 'load sample subjects' }).click()
  await page.goto('/#settings')
  await page.getByTestId('csv').setInputFiles({ name: 's.csv', mimeType: 'text/csv', buffer: Buffer.from(csv()) })
  await expect(page.getByText(/sessions added/)).toBeVisible()
  await page.goto('/#study')
  await page.locator('#play').click()
  await page.waitForTimeout(2500)
  await shot(page, 'study', 'study')
  await shot(page, 'dashboard', 'dashboard')
  await page.goto('/#study')
  await page.locator('.box[aria-label=Progress]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.locator('.box[aria-label=Progress]').screenshot({ path: 'docs/images/progress.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await shot(page, 'study', 'mobile')
})
