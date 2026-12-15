# Study Tracker

[![CI](https://github.com/willgvfranco/painel-estudos/actions/workflows/ci.yml/badge.svg)](https://github.com/willgvfranco/painel-estudos/actions/workflows/ci.yml)

**Track the net hours you study, by subject, and see if your pace holds.**

A local-first study tracker. Press play, pause for breaks, save the session. The home screen shows your hours, daily goal, streak and a chart of the last 30 days. Works offline, syncs across devices, and runs on the web, as an installable PWA and as a Windows app.

## Screenshots

![Study screen](docs/images/study.png)

![Progress on the home screen](docs/images/progress.png)

| Dashboard                               | Mobile                            |
| --------------------------------------- | --------------------------------- |
| ![Dashboard](docs/images/dashboard.png) | ![Mobile](docs/images/mobile.png) |

Screenshots are generated from sample data with `npm run shots`.

## Features

- **Timer that never loses time.** It stores timestamps, not a counter. Close the app, reboot, come back: the clock is right.
- **Subjects and projects.** A project (an exam, a language, a certificate) groups subjects with weights. The dashboard compares your real time with the target for each subject.
- **Progress at a glance.** Net hours per day stacked by subject, 7-day average, goal line, streak, this week vs. last week.
- **Questions and mock exams.** Log questions answered and practice-test scores; see accuracy trends and weakest subjects.
- **Offline first.** Everything is saved on the device (IndexedDB) and synced later.
- **Optional sync.** Bring your own Supabase project. Row level security, conflict handling, no lost sessions.
- **Windows app.** Tray timer (pause/resume from the taskbar) and daily automatic backups.
- **Your data, portable.** Export/import JSON (everything) and CSV (sessions).

## Tech stack

React 19 · TypeScript 7 · Vite · Dexie (IndexedDB) · Supabase (Postgres + RLS) · Electron · Vitest · Playwright · oxlint · Prettier

How it fits together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Security model: [SECURITY.md](SECURITY.md).

## Getting started

### Prerequisites

- Node.js 26 (see `.nvmrc`) and npm
- Microsoft Edge for the end-to-end tests (or Playwright's Chromium with `PW_CHANNEL=chromium`)
- Windows, only to build the desktop app

### Install and run

```bash
npm ci
npm run dev          # http://localhost:5173
```

No account needed: data stays in the browser.

### Environment variables (optional)

Sync is optional. Copy `.env.example` to `.env.local` (git-ignored) to bake a Supabase project into the build, or paste the same values later in **Settings > Account and sync**:

| Variable            | Description                                                                   |
| ------------------- | ----------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL` | Your Supabase project URL                                                     |
| `VITE_SUPABASE_KEY` | The **publishable** (or anon) key. The app refuses secret/service-role keys. |

Database setup (migrations, auth settings, hosting) is in [docs/SYNC.md](docs/SYNC.md).

### Test

```bash
npm run lint && npm run typecheck
npm test             # unit and integration tests (Vitest, real Postgres via PGlite)
npm run build        # required before e2e
npm run test:e2e     # Playwright on Edge against `vite preview` (:4173)
```

Move `.env.local` aside before `build` + `test:e2e`: the e2e suite expects a local-only build.

## Project structure

```
src/
  domain/     pure logic: dates, timer math, stats, validation, types
  db/         Dexie database, repository (every write), JSON/CSV backup
  sync/       sync engine, Supabase adapter, live status
  ui/         shared components, data context, session editor
  features/   one file per screen
electron/     desktop shell: app:// protocol, tray timer, backups
supabase/     SQL migrations (tables, RLS, sync RPCs)
scripts/      icon generator
tests/        unit (Vitest), e2e and exe (Playwright), screenshots
docs/         architecture, sync setup, images
```

## Scripts

| Command                 | What it does                                                    |
| ----------------------- | --------------------------------------------------------------- |
| `npm run dev`           | Dev server                                                      |
| `npm run build`         | Type-check and build the PWA to `dist/`                         |
| `npm run preview`       | Serve `dist/` on port 4173                                      |
| `npm run typecheck`     | TypeScript check only                                           |
| `npm run lint`          | Lint with oxlint                                                |
| `npm run format`        | Format with Prettier (`format:check` to verify only)            |
| `npm test`              | Unit and integration tests                                      |
| `npm run test:coverage` | Same, with a coverage gate on the logic layers                  |
| `npm run test:e2e`      | End-to-end tests (Playwright + Edge, against `dist/`)           |
| `npm run check`         | Lint, format check, build and all tests                         |
| `npm run app`           | Run the desktop app (Electron)                                  |
| `npm run exe`           | Build the Windows installer and portable `.exe` into `release/` |
| `npm run test:exe`      | Test the packaged app in `release/win-unpacked`                 |
| `npm run apk`           | Build the Android debug APK (needs JDK 21 and the Android SDK)  |
| `npm run icons`         | Regenerate the app icons                                        |
| `npm run shots`         | Regenerate the README screenshots                               |

## Roadmap

- Android app on the Play Store (a debug APK already builds with `npm run apk`)
- Tags and flashcards screens (the data layer already supports them)
- Error variant for toasts and visible "saved" feedback for goals and weights
- Code-splitting to shrink the main bundle

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Release notes are in [CHANGELOG.md](CHANGELOG.md).

## License

All rights reserved © willgvfranco. Private project, not licensed for reuse.
