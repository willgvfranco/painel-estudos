import { defineConfig } from '@playwright/test'
// Usa o Edge já instalado. Antes: npm run build
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, workers: 3, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', channel: 'msedge', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: true },
})
