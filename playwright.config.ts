import { defineConfig } from '@playwright/test'
// Uses the installed Edge by default. Run npm run build first.
// PW_CHANNEL=chromium runs on Playwright's Chromium instead (CI on Linux has no Edge).
const CI = !!process.env.CI
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 3,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4173',
    channel: process.env.PW_CHANNEL || 'msedge',
    locale: 'en-US',
    timezoneId: 'America/Sao_Paulo',
    screenshot: 'only-on-failure',
    trace: CI ? 'on-first-retry' : 'off',
  },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: !CI },
})
