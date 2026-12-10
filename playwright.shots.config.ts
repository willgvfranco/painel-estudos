import { defineConfig } from '@playwright/test'
// Regenerates the README screenshots in docs/images. Run npm run build first.
export default defineConfig({
  testDir: 'tests/shots',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', channel: 'msedge', locale: 'en-US', colorScheme: 'dark' },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: true },
})
