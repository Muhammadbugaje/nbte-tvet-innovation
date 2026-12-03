# Publishing the NBTE TVET Innovation Portal

End-to-end checklist: Supabase → GitHub → Cloudflare Pages. No secrets live in
this file — credentials belong in `.env` (git-ignored) or in the Cloudflare
dashboard environment variables.

## 1. Supabase (already provisioned)

Project ref: `gsjvyxkkglhuiofdupmi` → `https://gsjvyxkkglhuiofdupmi.supabase.co`

```bash
npm run db:verify    # 22 read-only checks against the live database
npm run qa:supabase  # browser smoke test against a Supabase-mode build
```

Schema and seed live in `supabase/migrations/` (apply in numeric order) — full
details in [`supabase/README.md`](../supabase/README.md).

Credentials (Project Settings → API) go in `.env`:

```
VITE_DATA_BACKEND=supabase
VITE_SUPABASE_URL=https://gsjvyxkkglhuiofdupmi.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

> **Phase 2 caveat:** the demo phase uses permissive `anon` RLS policies and a
> demo password check in the app. That is fine for a showcase, not for real
> user data. Before handling live submissions, enable Supabase Auth, drop the
> `anon` write policies, and link `profiles.auth_uid` to `auth.uid()`.

## 2. GitHub

```bash
git init                      # already done — one commit on main
git add -A
git commit -m "feat: ..."
git remote add origin git@github.com:<owner>/<repo>.git
git push -u origin main
```

`.env` is git-ignored and never committed. The publishable key in
`.env.example`/Cloudflare is public by design.

## 3. Cloudflare Pages

Build settings:

| Setting | Value |
|---------|-------|
| Framework preset | Vite |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | (leave empty) |
| Node version | 18+ |

Required environment variables (build-time, so `VITE_*` values are inlined
into the bundle):

```
VITE_DATA_BACKEND=supabase
VITE_SUPABASE_URL=https://gsjvyxkkglhuiofdupmi.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

SPA deep links are handled by `public/_redirects`
(`/*  /index.html  200`), which Cloudflare Pages picks up from the build
output — verify that `/publications`, `/login` and a project detail URL all
load on a hard refresh after deploying.

CLI alternative:

```bash
npx wrangler pages deploy dist --project-name=nbte-tvet-innovation
```

## 4. Post-deploy verification

- Landing page shows 6 innovation cards, all with distinct images.
- `/publications` shows the 11 published projects.
- Console shows `[NBTE] Supabase backend connected — 23 projects, …`.
- Admin login (`admin@nbte.gov.ng` / `admin123`) reaches the dashboard.
- Hard-refresh a deep link (no 404).
- Mobile viewport: no horizontal overflow.
- No console errors.
