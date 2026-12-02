# Supabase / PostgreSQL Setup — NBTE TVET Innovation Portal

This directory contains the PostgreSQL schema and seed data for migrating the
NBTE TVET Innovation Portal from localStorage (`portalStore`) to Supabase.

## Files

- `supabase/migrations/0001_initial_schema.sql` — Full schema: profiles,
  institutions, categories, projects, reviews, enquiries, notifications,
  activity, request_types, rules, settings (singleton), role_permissions.
  Includes Row Level Security (RLS) policies, indexes, updated_at triggers,
  and grants for `anon` / `authenticated` / `service_role`.
- `supabase/migrations/0002_seed_data.sql` — Seed data mirroring
  `portalStore` seed: settings, categories, institutions, request types,
  business rules, and role permission matrix.

## How to use

### Option A: Supabase CLI (local development)

```bash
# 1. Install the Supabase CLI
npm install -g supabase

# 2. Log in (creates a personal access token)
supabase login

# 3. Start local Supabase stack
supabase start

# 4. Reset the local DB with the schema + seed
supabase db reset

# 5. Apply migrations
supabase migration up
```

### Option B: Supabase Dashboard (hosted project)

1. Create a project at https://supabase.com/dashboard
2. Open the SQL Editor
3. Paste and run `0001_initial_schema.sql`
4. Paste and run `0002_seed_data.sql`
5. In **Settings → API**, copy your project URL and `anon`/`service_role` keys
6. Add them to `.env` (see `.env.example`)

### Option C: `supabase db push` (imperative, from local schema files)

```bash
supabase db push --project-ref <your-project-ref>
```

## Environment variables

Create a `.env` at the project root (see `.env.example`):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
```

Never commit the `service_role` key to the frontend — use it only in server-side
code or the Supabase dashboard.

## RLS policy summary

| Table | Who can read | Who can write |
|-------|-------------|---------------|
| `profiles` | authenticated (own row + all) | authenticated (own row) |
| `institutions` | authenticated + anon | superadmin |
| `categories` | authenticated + anon | superadmin |
| `projects` | authenticated + anon (published only) | authenticated (create); owner/admin (update) |
| `reviews` | authenticated | authenticated (create); reviewer/admin (update) |
| `enquiries` | authenticated | authenticated (create); staff (update) |
| `notifications` | authenticated | system (insert); update read flag |
| `activity` | authenticated | system (insert, append-only) |
| `request_types` | authenticated | superadmin |
| `rules` | authenticated | superadmin |
| `settings` | authenticated | superadmin |
| `role_permissions` | authenticated | superadmin |

## Next steps for the frontend

Once the database is running, replace `portalStore`'s localStorage persistence
with Supabase client calls (`@supabase/supabase-js`). The existing
`usePortalData()` / `getPortalState()` interface can stay the same — only the
underlying `commit()` / `persist()` logic changes to write to Supabase instead
of `localStorage`.

## Security notes

- `auth.uid()` is used for ownership checks; `raw_user_meta_data` is NOT used
  for authorization (it is user-editable).
- Views bypass RLS by default — if you add views later, use
  `CREATE VIEW ... WITH (security_invoker = true)`.
- The `settings` table is a singleton — enforce one row via application logic
  (only one row is ever seeded).
