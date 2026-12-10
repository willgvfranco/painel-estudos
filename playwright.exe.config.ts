import { defineConfig } from '@playwright/test'
// Tests the packaged app. Run npm run exe first.
export default defineConfig({ testDir: 'tests/exe', timeout: 90_000, workers: 1, reporter: 'list' })
