# Study Tracker

**Track the net hours you study, by subject, and see if your pace holds.**

A local-first study tracker. Press play, pause for breaks, save the session. The home screen shows your hours, daily goal, streak, and a chart of the last 30 days. Works offline, syncs across devices, and runs on the web, as an installable PWA, and as a Windows app.

![Study screen](docs/images/study.png)

## Features

- **Timer that never loses time.** It stores timestamps, not a counter. Close the app, reboot, come back: the clock is right.
- **Subjects and projects.** A project (an exam, a language, a certificate) groups subjects with weights. The dashboard compares your real time with the target for each subject.
- **Progress at a glance.** Net hours per day stacked by subject, 7-day average, goal line, streak, week vs. last week.
- **Questions and mock exams.** Log questions answered and practice-test scores; see accuracy trends and weakest subjects.
- **Offline first.** Everything is saved on the device (IndexedDB) and synced later.
- **Optional sync.** Bring your own Supabase project. Row level security, conflict handling, no lost sessions.
- **Windows app.** Tray timer (pause/resume from the taskbar) and daily automatic backups.
- **Your data, portable.** Export/import JSON (everything) and CSV (sessions).

![Progress on the home screen](docs/images/progress.png)

| Dashboard | Mobile |
| --- | --- |
| ![Dashboard](docs/images/dashboard.png) | ![Mobile](docs/images/mobile.png) |

Screenshots are generated with `npm run shots` from sample data.

## Quick start

```bash
npm ci
npm run dev          # http://localhost:5173
```

No account needed: data stays in the browser. To sync between devices, see [docs/SYNC.md](docs/SYNC.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Type-check and build the PWA to `dist/` |
| `npm test` | Unit tests (Vitest, includes real Postgres via PGlite) |
| `npm run test:e2e` | End-to-end tests (Playwright + Edge, against `dist/`) |
| `npm run check` | Build + all tests |
| `npm run app` | Run the desktop app (Electron) |
| `npm run exe` | Build the Windows installer and portable `.exe` to `release/` |
| `npm run test:exe` | Test the packaged `.exe` |
| `npm run shots` | Regenerate the README screenshots |

## Tech

React 19 · TypeScript · Vite · Dexie (IndexedDB) · Supabase (Postgres + RLS) · Electron · Vitest · Playwright

How it fits together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Security notes: [SECURITY.md](SECURITY.md).

## Roadmap

- Android app (Play Store)
- Tags and flashcards screens (the data layer already supports them)

---

© William Franco. All rights reserved.
