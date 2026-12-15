# Agent guide

Study Tracker: a local-first study hours tracker. React 19 + TypeScript + Vite, Dexie (IndexedDB), optional Supabase sync, Electron for Windows, Capacitor for Android. UI text is English. Read `docs/ARCHITECTURE.md` first.

## Commands

```bash
npm ci
npm run dev          # http://localhost:5173
npm run typecheck    # tsc --noEmit
npm run lint         # oxlint (typescript-eslint does not support TS 7 yet)
npm run format       # Prettier; format:check to verify
npm test             # Vitest unit tests (~40s, includes PGlite Postgres)
npm run test:coverage # same, with a coverage gate on src/domain, src/db, src/sync/engine.ts
npm run build        # required before e2e
npm run test:e2e     # Playwright on Edge against `vite preview` (:4173); PW_CHANNEL=chromium for Playwright's Chromium
npm run exe          # Windows installer + portable into release/
npm run test:exe     # tests release/win-unpacked
npm run apk          # Android debug APK into android/app/build/outputs/apk/debug/ (JDK 21 + Android SDK)
```

Before e2e, move `.env.local` aside: with Supabase env vars the build connects to a real project and the tests expect a local-only app.
Locally, Playwright reuses any server already on :4173; stop other `vite preview` instances first. CI (`.github/workflows/ci.yml`, Windows + Edge) runs typecheck, coverage, build and e2e.

## Where things go

| Change | File |
| --- | --- |
| Any write to data | `src/db/repo.ts` (never write Dexie directly from UI) |
| Read data in a screen | `useData()` from `src/ui/data.tsx` |
| Pure logic (dates, stats, timer) | `src/domain/*` + a test in `tests/unit/domain.test.ts` |
| New screen/tab | `src/features/<Name>.tsx` + `TABS` and `Screen` in `src/App.tsx` |
| Shared UI pieces | `src/ui/kit.tsx` |
| Table shape | `src/domain/types.ts` + `src/domain/validate.ts` + new `supabase/migrations/00N_*.sql` |
| App name | `src/brand.ts`, `index.html`, `vite.config.ts`, `package.json` `build.productName`, `electron/main.cjs` `NAME` |
| Styles | `src/styles.css` (tokens at the top) |

## Rules

- Android (`android/`, `capacitor.config.ts`): in the app `Capacitor.isNativePlatform()` is true; no service worker and no Google sign-in (the OAuth redirect does not come back to the app). The SDK path goes in `android/local.properties` (git-ignored). Install on a USB phone: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

- Never edit `supabase/migrations/001_inicial.sql`; it already ran in production. Add a new migration.
- Keep these names for compatibility: IndexedDB `painel-estudos`, Electron origin `app://painel`, userData folder `painel-estudos`, backup `app: 'painel-estudos'`, localStorage `painel.*`, table `exams` (= Projects in the UI).
- Only the Supabase public key may appear in config. Never commit `.env.local` or any secret.
- Every screen except Settings assumes at least one subject; `App.tsx` shows `Welcome` until one exists.
- Dates are `YYYY-MM-DD` strings in the device's local time zone (`src/domain/dates.ts`).
- Keep the UI dark and mobile-first; e2e checks no horizontal scroll at 360, 768 and 1280 px.
- Run `npm run lint && npm run format:check && npm run typecheck && npm test` before finishing; run e2e for UI changes.
