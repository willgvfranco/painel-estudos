import { defineConfig } from '@playwright/test'
// Testa o programa já empacotado. Antes: npm run exe
export default defineConfig({ testDir: 'tests/exe', timeout: 90_000, workers: 1, reporter: 'list' })
