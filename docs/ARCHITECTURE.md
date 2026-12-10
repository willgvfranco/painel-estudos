# Architecture

## Layers

```
src/
  domain/     pure functions, no I/O: dates, timer math, stats, validation, types
  db/         Dexie database, repository (all writes), backup (JSON/CSV)
  sync/       sync engine (backend-agnostic), Supabase adapter, live status
  ui/         shared components (kit), data context, session editor/rows
  features/   one file per screen: Study, Dashboard, Projects, Subjects, History,
              Questions, MockExams, Settings, Progress (home chart), Welcome
  core.ts     the single db + repo instance
  brand.ts    app name (one place to rename the app)
electron/     desktop shell: custom app:// protocol, tray timer, backups
supabase/     SQL migrations (tables, RLS, sync RPCs)
tests/        unit (Vitest), e2e (Playwright), exe (packaged app)
```

Rules:

- **Every write goes through `Repo`** (`src/db/repo.ts`). It validates the row, stamps `updated_at`/`device_id`, and adds it to the outbox in the same transaction.
- **Screens read through `useData()`** (`src/ui/data.tsx`), a live query over all tables that joins and sorts once.
- **`domain/` stays pure.** No Dexie, no React. Easy to test.

## Data model

All tables share: `id` (uuid), `updated_at`, `deleted_at` (soft delete), `device_id`.

| Table | Meaning |
| --- | --- |
| `subjects` | name, color, archived, sort |
| `exams` | a **Project** (UI name). The table keeps its original name |
| `exam_subjects` | subject weight inside a project |
| `study_sessions` | a saved session: day, duration, questions, correct, note |
| `active_timer` | single row: the running/paused clock (timestamps only) |
| `settings` | single row: active project, daily goal, pomodoro |
| `mock_exams`, `mock_exam_results` | practice tests and per-subject scores |
| `tags`, `tag_groups`, `session_tags` | data layer only, no screen yet |
| `flashcards`, `flashcard_reviews`, `flashcard_tags` | data layer only, no screen yet |

Ids from first-run rows use UUID v5 (`fixedId`) so two new devices create the same ids and never duplicate.

## Timer

The timer is `{ started_at, running_since, accumulated_ms }`. Elapsed = accumulated + (now − running_since). Nothing ticks in storage, so closing the app loses nothing. A clock running backward never produces negative time.

## Sync

1. Pull rows with `server_rev > last_rev` (`sync_pull` RPC, paged).
2. Merge: newer `updated_at` wins; ties broken by `device_id`. A pending local change that is newer is kept.
3. Push the outbox (`sync_push` RPC). Rows are cleared from the outbox only if they did not change while in flight.
4. Two devices that both timed offline: the loser's time becomes a **draft** the user can recover in Settings.

The engine (`src/sync/engine.ts`) only knows the `Remote` interface. Supabase is one adapter (`src/sync/supabase.ts`). Tests run the real SQL on PGlite.

## Desktop

`electron/main.cjs` serves `dist/` through `app://painel` (no web server), with `contextIsolation`, `sandbox`, no `nodeIntegration`, navigation locked to the app origin, and IPC calls checked by origin. Data lives in `%APPDATA%/painel-estudos`; the origin and this folder are fixed so existing installs keep their data.

## Compatibility notes

These internal names stay for existing installs and backups. Do not rename them:

- IndexedDB name `painel-estudos`, Electron origin `app://painel`, userData folder `painel-estudos`
- backup field `app: 'painel-estudos'`
- localStorage keys `painel.supabase`, `painel.auth`
- table name `exams` (UI: Projects)
