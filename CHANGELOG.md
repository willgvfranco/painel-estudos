# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Dashboard: pick a project or "All projects" for both Summary and Trends.
- "Where you left off": the latest session note of each subject on the Dashboard, and "Last time: …" on the
  Study timer. The session note field is now "Where you stopped" (up to 120 characters).

## [1.0.0] - 2026-12-09

First public release.

### Added

- Study timer based on timestamps (survives closing the app or rebooting), with pomodoro-style blocks and a daily goal.
- Subjects, and projects that group subjects with weights; the dashboard compares real time with each subject's target.
- Home progress chart (net hours per day by subject, 7-day average, goal line, streak, week vs. last week).
- Questions and mock exams with accuracy trends and weakest subjects.
- Local-first storage in IndexedDB, with optional sync to your own Supabase project (row level security, conflict handling, recoverable drafts).
- Installable PWA and Windows app (installer and portable) with a tray timer and daily automatic backups.
- JSON backup/restore and CSV export of sessions.
- First-run welcome screen with an option to load sample subjects.
- Accessible toasts and dialogs, a "Skip to content" link, loading state with a spinner and clear empty states with a next step.
- Text summaries for the "Hours per day" chart, the heatmap and the daily goal bar for screen readers.
- Database migration `002_server_checks.sql` that enforces the app's limits on the server.
- Continuous integration on GitHub Actions (Windows + Edge): typecheck, unit tests with a coverage gate, build and end-to-end tests.
- Unit tests for sync edge cases, validation and the repository (133 tests); end-to-end checks at 360, 375, 768, 1280 and 1440 px, including console errors and failed requests.
- Linting with oxlint, formatting with Prettier, EditorConfig.
- README, CONTRIBUTING and this changelog.

### Changed

- Design tokens centralized in `src/styles.css`: one type scale, a 4 px spacing grid, shared radii, shadows and chart colors.
- Better contrast (WCAG 2.2 AA) for secondary text on the timer stage and for input borders; visible focus rings, including inside the colored timer stage.
- Touch targets of at least 44 px on touch screens; mobile navigation labels no longer get cut at 360 px.
- `prefers-reduced-motion` also disables the spinner and press animations.
- The node engine is pinned to Node 26 (`engines` and `.nvmrc`).
- Updated Electron, Vite and test dependencies to the latest patch releases.

### Fixed

- The sync engine refuses server rows with an unknown table, a non-object row or an invalid revision, instead of writing them or corrupting the sync cursor.
- Restoring a backup with malformed items shows a friendly error instead of crashing.
- Restored the Windows installer icon (`build/icon.png`).

### Security

- Only the Supabase anon/publishable key is accepted; any other JWT role (not only `service_role`) is refused.
- Electron: permissions are granted only to the app origin, the `app://` protocol returns 404 for malformed paths, redirects are locked like navigation, and tray IPC input is range-checked.
- The build CSP adds `form-action 'self'`.
- `SECURITY.md` points to GitHub private vulnerability reporting and documents the hosting headers; key and certificate files are git-ignored.

[Unreleased]: https://github.com/willgvfranco/painel-estudos/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/willgvfranco/painel-estudos/releases/tag/v1.0.0
