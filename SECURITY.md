# Security

## Reporting

This is a personal project. Report issues privately to the repository owner, not in public issues.

## Model

- **Local first.** Data lives on the device (IndexedDB). Nothing leaves it unless the user connects their own Supabase project.
- **Public key only.** The app accepts only the Supabase anon/publishable key and refuses secret keys (`checkConfig`, tested). No secrets are bundled or committed; `.env*` files are git-ignored except `.env.example`.
- **Row level security.** Every table has RLS on. Clients cannot read or write tables directly: all access goes through two `SECURITY DEFINER` RPCs (`sync_push`, `sync_pull`) that use `auth.uid()` and an empty `search_path`. Anonymous users can call nothing. Tests run these rules on real Postgres (PGlite): users cannot read others' rows, impersonate a user, target another table, or write invalid data.
- **Validation everywhere.** One validator (`src/domain/validate.ts`) checks local writes, imports, and server data. Backups are checked as a whole before anything is written.
- **No HTML injection.** React escapes all text; there is no `dangerouslySetInnerHTML`. A test types an `<img onerror>` payload. CSV export neutralizes spreadsheet formulas.
- **Content Security Policy** is added to `index.html` at build time.
- **Electron hardening.** `contextIsolation`, `sandbox`, no `nodeIntegration`; navigation and new windows blocked outside `app://painel`; IPC handlers check the sender origin; the file protocol handler blocks path traversal; only notifications, persistent storage and wake lock permissions are granted.

## Last review (2026-12-09)

| Check | Result |
| --- | --- |
| Secrets in git history | None. Only `.env.example` was ever committed |
| `npm audit --omit=dev` (shipped code) | 0 vulnerabilities |
| `npm audit` (dev tools) | Moderate/high advisories in `tar`/`glob` pulled by `electron-builder`. Build-time only, not shipped; fixing needs a breaking upgrade. Accepted, recheck on upgrade |
| Supabase advisors | RLS on everywhere. The two `SECURITY DEFINER` RPCs are intentional. Turn on **leaked password protection** in the dashboard |

## Hardening checklist for your Supabase project

- Turn off public sign-ups.
- Turn on leaked password protection.
- Use a strong, unique password.
