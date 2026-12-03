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

Not yet authenticated — the token stored in your keychain is expired (API
returns 401). `gh` CLI v2.106.0 is installed at `~/bin/gh`. When you're ready,
pick one:

```bash
# A) device flow (recommended — no token pasted anywhere)
~/bin/gh auth login --web          # then visit github.com/login/device

# B) paste a classic PAT with `repo` scope
~/bin/gh auth login --with-token   # paste the token, press Ctrl-D
```

Then create the repo and push (target name agreed: **`nbte-tvet-innovation`, public**):

```bash
~/bin/gh repo create nbte-tvet-innovation --public --source=. --remote=origin --push
# equivalent to: git remote add origin ... && git push -u origin main
```

`.env` is git-ignored and never committed. `.env.production` is committed on
purpose — it holds only the public publishable key (see the comment inside).

## 3. Cloudflare Pages

Not yet authenticated either. Project name agreed: **`nbte-tvet-innovation`**
→ `nbte-tvet-innovation.pages.dev`. When ready:

```bash
npx wrangler login                 # browser OAuth, click Allow
npx wrangler pages deploy          # uses wrangler.toml (pages_build_output_dir = "dist")
```

Build settings (already encoded in `wrangler.toml`, needed if you connect the
repo from the dashboard instead):

| Setting | Value |
|---------|-------|
| Framework preset | Vite |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | (leave empty) |
| Node version | 18+ |

Because `.env.production` is committed, the build needs **no** dashboard
environment variables — `VITE_DATA_BACKEND=supabase` and the Supabase URL/key
are inlined automatically. If you'd rather keep them out of the repo, delete
`.env.production` and set these three in the Pages project instead:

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
