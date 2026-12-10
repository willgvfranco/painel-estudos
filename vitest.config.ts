import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    testTimeout: 60000,
    hookTimeout: 60000,
    // `npm run test:coverage`. Gates the logic layers; the UI is covered by Playwright.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'lcov'],
      reportsDirectory: 'coverage',
      include: ['src/domain/**', 'src/db/**', 'src/sync/engine.ts'],
      thresholds: { lines: 95, statements: 90, functions: 90, branches: 85 },
    },
  },
})
