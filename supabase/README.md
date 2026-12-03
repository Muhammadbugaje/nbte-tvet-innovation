# Supabase Database — NBTE TVET Innovation Portal

This directory holds the PostgreSQL schema, seed data and the switch that lets
the portal run against **either** browser `localStorage` (default, offline) or
**hosted Supabase** (shared, persistent).

The project is currently connected to a hosted Supabase project. The workflow
below is what was actually used to migrate, seed and verify it — and it is
re-runnable at any time.

## Contents

| Path | Purpose |
|------|---------|
| `migrations/0001_initial_schema.sql` | Full schema: `profiles`, `institutions`, `categories`, `projects`, `reviews`, `enquiries`, `notifications`, `activity`, `request_types`, `rules`, `settings` (singleton), `role_permissions`. RLS policies, indexes, `updated_at` triggers, grants. |
| `migrations/0002_seed_data.sql` | Idempotent seed mirroring `portalStore` (DATA_VERSION 9). `on conflict (id) do update`, so re-running refreshes rows instead of failing. |
| `migrations/0003_relax_project_ref_unique.sql` | Drops `UNIQUE (project_ref)` — drafts share `project_ref = ''`; adds a plain index instead. |
| `migrations/0004_align_clearance_checks.sql` | Aligns CHECK constraints with the real domain types: `SummaryClearance = yes\|no\|pending`, `PhotoClearance = yes\|no\|pending\|no_photo`, `Decision = approved\|hold\|reject`. |
| `seed/portal-seed.json` | Machine-readable export of the whole store (23 projects, 11 institutions, 14 accounts, …) — source of truth for `db:sql` and `db:seed`. |

Apply migrations **in numeric order**. All of them are idempotent.

## Environment variables

`.env` (git-ignored) — copy from `.env.example`:

```
VITE_DATA_BACKEND=supabase          # 'local' | 'supabase'
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

`VITE_DATA_BACKEND` is the switch:

- `local` — data lives in `localStorage`. Instant, offline, no network. Used by
  the QA suites so they never touch shared data.
- `supabase` — the store hydrates from Postgres at boot and writes changes back
  through PostgREST (debounced, diffed). Used for staging/production.

Restart the dev server after changing it. The app logs on boot:

```
[NBTE] Supabase backend connected — 23 projects, 11 institutions, 14 accounts.
```

> The `service_role` key is **never** used by the app. Only the
> `scripts/db/*.mjs` helpers may need it, and it must never be committed or
> bundled. With the publishable key + permissive `anon` RLS policies, the
> frontend can read and write demo data — that is intentional for the demo
> phase. **Phase 2** moves to Supabase Auth + real RLS and drops `anon` writes.

## Day-to-day commands

```bash
npm run db:export     # store (src/store) -> supabase/seed/portal-seed.json
npm run db:sql        # seed JSON      -> supabase/migrations/0002_seed_data.sql
npm run db:seed       # upsert portal-seed.json into the live project (safe to re-run)
npm run db:verify     # 22 read-only checks against the live project (exit 1 on mismatch)
npm run qa:supabase   # browser smoke test against a Supabase-mode build
```

Typical sequence after changing the store seed:

```bash
npm run db:export && npm run db:sql && npm run db:seed && npm run db:verify
```

## Setting up a fresh Supabase project

No local Docker/Supabase CLI is required — everything goes through the Supabase
dashboard or the MCP/SQL editor:

1. Create a project at https://supabase.com/dashboard → note the **project ref**
   (`https://<project-ref>.supabase.co`).
2. Open **SQL Editor** and run each file in `migrations/` in order
   (`0001` → `0002` → `0003` → `0004`), or apply them as migrations.
3. **Settings → API**: copy the project URL and the **publishable (anon) key**
   into `.env`.
4. `npm run db:seed && npm run db:verify`
5. `VITE_DATA_BACKEND=supabase npm run dev` — confirm the connection log and
   that the landing page shows 6 cards / the showcase shows 11.

Note: `apply_migration` is **not transactional across statements** — if a run
fails halfway, partial rows remain. That is why `0002` uses
`on conflict (id) do update`: re-running it repairs the data instead of
erroring on duplicate keys.

## RLS summary (current state)

| Table | Read | Write |
|-------|------|-------|
| `institutions`, `categories`, `rules`, `request_types`, `settings`, `role_permissions` | `anon` + `authenticated` | `anon` + `authenticated` (demo phase) |
| `profiles` | `anon` + `authenticated` | `anon` + `authenticated` |
| `projects` | `anon` + `authenticated` (published only for anon) | `anon` + `authenticated` |
| `reviews`, `enquiries`, `notifications`, `activity` | `anon` + `authenticated` | `anon` + `authenticated` |
| `app_meta` | `anon` + `authenticated` | `anon` + `authenticated` |

`authenticated` policies are already written for Phase 2, where Supabase Auth
replaces the demo password check and `profiles.auth_uid` links a row to
`auth.uid()`. Ownership checks use `auth.uid()`; `raw_user_meta_data` is never
used for authorization.

## Domain types the DB must match

These are enforced by CHECK constraints — keep them in sync with
`src/rules/publication.ts` and `src/rules/review.ts`:

- `SummaryClearance = 'yes' | 'no' | 'pending'`
- `PhotoClearance = 'yes' | 'no' | 'pending' | 'no_photo'`
- `Decision = 'approved' | 'hold' | 'reject'`
- `status` (8 values): `draft, submitted, under_review, hold, approved,
  published, rejected, withdrawn`

All non-auth tables use **TEXT primary keys** matching the store ids
(`inst-fpb`, `proj-001`, `user-001`); `profiles.auth_uid` is reserved for
Phase 2. `project_ref` is unique only when non-empty (drafts share `''`).

## Troubleshooting

- **`duplicate key value violates unique constraint`** on re-seed → you are
  running an old, non-idempotent `0002`. Regenerate it with `npm run db:sql`.
- **`column app_meta.id does not exist`** → `app_meta` keys on `key`, not `id`;
  use the `KEY_COLUMN` map in `scripts/db/verify-supabase.mjs`.
- **Dashboard crashes with `localeCompare` of undefined** → the sync layer
  stripped a column the UI sorts on (`updated_at`, `created_at`,
  `published_at`). `src/data/sync.ts` must keep server-managed columns.
- **QA suites fail after switching backends** → restart the QA server with an
  explicit `VITE_DATA_BACKEND=local` so tests never read/write shared rows.
- **`npm run seed` used to be broken** (`tsx db/seed.ts` pointed at a file that
  never existed) — it is replaced by `db:export` / `db:sql` / `db:seed`.
