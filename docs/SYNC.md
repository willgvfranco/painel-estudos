# Sync setup (optional)

Without sync, data stays on one device. The browser and the Windows app have separate databases; connect them with sync or a JSON backup.

## One-time setup (about 15 minutes)

1. Create a free project at supabase.com.
2. In **SQL Editor**, run each file in `supabase/migrations/` once, in order (`001_inicial.sql`, then `002_server_checks.sql`).
3. In **Authentication > Users**, create your user (email + password).
4. In **Authentication > Sign In / Providers**, turn off new sign-ups.
5. In **Authentication > Attack Protection**, turn on leaked password protection.
6. Copy the project URL and the **publishable** (or **anon**) key. Never use the secret key: the app refuses it.
7. In the app: **Settings > Account and sync**. Paste both, then sign in. Repeat on each device.

Or set them at build time in `.env.local` (git-ignored):

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_KEY=sb_publishable_...
```

## Hosting the PWA

Any static host works (Vercel, Netlify, GitHub Pages). Build command `npm run build`, output `dist`. On a phone, open the site and use **Add to Home Screen**.

Google sign-in is optional and web-only: enable it in Supabase and add your site URL to the allowed redirect URLs.

## Database changes

Never edit a migration that already ran. Add `supabase/migrations/002_*.sql`, and update `src/domain/types.ts` and `src/domain/validate.ts` to match.
