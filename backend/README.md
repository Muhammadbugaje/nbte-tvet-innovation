# NBTE TVET Research & Innovation — API (Django)

The real backend for the portal in `../src`. Django 5.2 + Django REST Framework,
JWT sign-in, Supabase Postgres in production, SQLite on a laptop.

## Run it locally

```bash
cd backend
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env            # defaults work as-is for local development
.venv/bin/python manage.py migrate
.venv/bin/python manage.py import_seed      # the same demo data the MVP shows
.venv/bin/python manage.py runserver        # http://127.0.0.1:8000
```

Then run the frontend against it:

```bash
cd ..
VITE_DATA_BACKEND=api VITE_API_URL=http://127.0.0.1:8000 npm run dev
```

Demo sign-ins come from the seed (for example `admin@nbte.gov.ng / admin123`).
Change them before going live.

API docs: <http://127.0.0.1:8000/api/docs/> · Django admin: `/admin/`.

## Tests

```bash
.venv/bin/pytest              # 116 tests: rules, workflow, API, files, act-as, Data Hub, documents
cd .. && npm run test:rules   # the same 33 rule checks on the TypeScript side
node scripts/qa/nbte-api-e2e.mjs   # browser end-to-end against a running API + api-mode build
```

## Apps

| App | What it owns |
|---|---|
| `core` | Storage discipline, upload checks, signed file links, rate limits, audit trail, act-as (impersonation), error format |
| `accounts` | Users and the 7 roles, JWT login/refresh/logout, registration (one account per industry), password change/reset |
| `portal` | Institutions, projects (39 questions), reviews (10 checks), the publication gate, enquiries, notifications, settings, permissions, dashboard, search, exports |
| `documents` | Official PDFs with the NBTE letterhead, a faint crest on every page, a PROVISIONAL / DRAFT stamp until approval, and a QR + short code for `/verify` |
| `datahub` | Excel export (README sheet, notes, hidden keys) and two-step import (dry-run preview, then one-transaction commit) |

The business rules in `portal/rules/` are ports of `src/rules/*.ts`;
`instrument.json` is generated from `src/domain/instrument.ts` with
`npm run instrument:export`. Change the TypeScript first, then regenerate.

## What the server enforces (beyond the MVP)

- Only the **assigned** reviewer can review; institutions can act only on
  **their own** projects; drafts are visible only to their institution and the superadmin.
- The public sees only published projects and only the four public fields.
- An approved project whose public content changes goes back to Submitted
  (re-review); withdrawing a clearance unpublishes it automatically.
- Rate limits: sign-in (5 failures per 15 minutes), password reset, public
  enquiries, verification checks.
- Every create, change and delete is audited, with the superadmin's name
  when they act as someone else. Act-as lasts at most 30 minutes, cannot be
  chained and cannot target another superadmin.

## Environment

See `.env.example`. In production: `DEBUG=false`, a long random `SECRET_KEY`,
`DATABASE_URL` (Supabase session pooler), `DB_SSL_REQUIRE=true`,
`ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `FRONTEND_URL`, and SMTP settings for
Brevo. Never commit `.env`.

Media: see `../docs/MEDIA_STORAGE.md`. Deploy: see `../render.yaml`.
