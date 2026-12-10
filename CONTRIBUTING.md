# Contributing

Thanks for helping. This is a small personal project, so keep changes focused.

1. Use Node 26 (`.nvmrc`) and run `npm ci`.
2. Read [AGENTS.md](AGENTS.md) for where things go and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how they fit.
3. Create a branch from `main`.
4. Before opening a pull request, run:

   ```bash
   npm run lint && npm run format:check && npm run typecheck && npm test
   npm run build && npm run test:e2e   # for UI changes
   ```

5. Write commit messages with [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:` ...).
6. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for user-visible changes.

Rules that matter:

- Every data write goes through `src/db/repo.ts`.
- Never edit a migration that already ran; add a new one in `supabase/migrations/`.
- Keep the compatibility names listed in `AGENTS.md` (IndexedDB, Electron origin, backup format).
- Never commit `.env.local` or any secret. Report security issues privately (see [SECURITY.md](SECURITY.md)).
