# Security

## Reporting

This is a personal project. Please do not open public issues for security problems.
Report them privately through GitHub: **Security > Report a vulnerability** on this repository
(private vulnerability reporting). Include steps to reproduce and the affected version.
You should get a reply within 7 days.

## Model

- **Local first.** Data lives on the device (IndexedDB). Nothing leaves it unless the user connects their own Supabase project.
- **Public key only.** The app accepts only the Supabase anon/publishable key and refuses secret keys (`checkConfig`, tested). No secrets are bundled or committed; `.env*` files are git-ignored except `.env.example`.
- **Row level security.** Every table has RLS on. Clients cannot read or write tables directly: all access goes through two `SECURITY DEFINER` RPCs (`sync_push`, `sync_pull`) that use `auth.uid()` and an empty `search_path`. Anonymous users can call nothing. Tests run these rules on real Postgres (PGlite): users cannot read others' rows, impersonate a user, target another table, or write invalid data.
- **Validation everywhere.** One validator (`src/domain/validate.ts`) checks local writes, imports, and server data (unknown tables and malformed rows are refused). Backups are checked as a whole before anything is written. The database enforces the same limits (`002_server_checks.sql`).
- **No HTML injection.** React escapes all text; there is no `dangerouslySetInnerHTML`. A test types an `<img onerror>` payload. CSV export neutralizes spreadsheet formulas.
- **Content Security Policy** is added to `index.html` at build time.
- **Electron hardening.** `contextIsolation`, `sandbox`, no `nodeIntegration`; navigation and new windows blocked outside `app://painel`; IPC handlers check the sender origin; the file protocol handler blocks path traversal; only notifications, persistent storage and wake lock permissions are granted, and only to `app://painel`.
- **Hosting the PWA.** A `<meta>` CSP cannot set `frame-ancestors`. On your static host, add the headers `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.

## Last review (2026-12-09)

| Check | Result |
| --- | --- |
| Secrets in git history | None. Only `.env.example` was ever committed |
| `npm audit --omit=dev` (shipped code) | 0 vulnerabilities |
| `npm audit` (dev tools) | 1 high (`tar` 7.x) and 13 moderate (`glob`/`minimatch`) pulled by `electron-builder` and `vite-plugin-pwa`. Build-time only, not shipped; the only "fix" npm offers is a downgrade. Accepted, recheck on upgrade |
| Build output (`dist/`, `release/`) | No secret keys. Only the public Supabase key when `.env.local` is set |
| Supabase advisors | RLS on everywhere. The two `SECURITY DEFINER` RPCs are intentional. Turn on **leaked password protection** in the dashboard |

## Hardening checklist for your Supabase project

- Turn off public sign-ups.
- Turn on leaked password protection.
- Use a strong, unique password.
