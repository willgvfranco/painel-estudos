import { defineConfig } from '@playwright/test'
// Uses the installed Edge. Run npm run build first.
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, workers: 3, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', channel: 'msedge', locale: 'en-US', timezoneId: 'America/Sao_Paulo', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: true },
})
