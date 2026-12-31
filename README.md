# NBTE TVET Innovation Portal

A production-ready Research & Innovation Management Portal for TVET Institutions in Nigeria.

## Tech Stack

- **Frontend:** Vite + React + TypeScript
- **Styling:** NBTE QA Design System (copied verbatim) + Tailwind CSS
- **State:** Zustand + TanStack Query
- **Forms:** React Hook Form + Zod
- **Database:** browser `localStorage` (default) **or** hosted Supabase/Postgres — switchable at build time
- **Deployment:** Cloudflare Pages

## Design System

The entire NBTE QA CSS design system has been copied verbatim:
- `tokens.css` — Complete design tokens (light/dark themes, 7 palettes)
- `components.css` — All components (buttons, inputs, cards, badges, tables)
- `animations.css` — All keyframe animations
- `components-buttons.css` — Button group utilities
- `dialog.js` — Confirmation dialog system

Brand assets (logo suite) copied from NBTE QA `static/img/brand/`.

## Getting Started

```bash
# Install dependencies
npm install

# Start development server (data lives in localStorage)
npm run dev

# Build for production
npm run build
```

## Data backends (local ↔ Supabase)

The portal runs against **either** backend, selected by `VITE_DATA_BACKEND` in
`.env` (copy from `.env.example`):

| Value | Data lives in | Used for |
|-------|---------------|----------|
| `local` (default) | browser `localStorage` | offline development, QA suites |
| `supabase` | hosted Postgres (PostgREST) | shared staging / production |

```bash
VITE_DATA_BACKEND=local     npm run dev   # offline, instant, no network
VITE_DATA_BACKEND=supabase  npm run dev   # hydrates from Postgres at boot
```

The app logs `[NBTE] Supabase backend connected — 23 projects, 11 institutions, 14 accounts.`
on boot when Supabase mode is active. See [`supabase/README.md`](supabase/README.md)
for the full schema, seed and verification workflow:

```bash
npm run db:export     # store -> supabase/seed/portal-seed.json
npm run db:sql        # seed JSON -> supabase/migrations/0002_seed_data.sql
npm run db:seed       # upsert into the live project (safe to re-run)
npm run db:verify     # 22 read-only checks (exit 1 on mismatch)
```

## Live

| | URL |
|---|---|
| Portal (Cloudflare Pages, API mode) | https://nbte-tvet-innovation.pages.dev |
| API (Render, project "My project" → Production) | https://nbte-tvet-api-bh74.onrender.com — health: `/healthz` |
| Render service | https://dashboard.render.com/web/srv-dcrb558n74is739hmj60 |

The API runs on Render's **free** plan for now: it sleeps after 15 idle minutes
(the first request then takes about a minute) and has no disk, so uploads do not
survive a restart. Its tables live in the `django` schema of the NBTE Supabase
database. `render.yaml` explains the switch to the paid plan.

`.env.production` now builds the API-mode portal; deploy it with
`npm run build && npx wrangler pages deploy dist --project-name nbte-tvet-innovation --branch main`.

## Django backend (the real system)

`backend/` is the production API: server-side sign-in, the business rules,
private file storage, act-as, the Data Hub, and PDFs you can verify. Run it
and point the frontend at it:

```bash
cd backend && .venv/bin/python manage.py runserver      # see backend/README.md
VITE_DATA_BACKEND=api VITE_API_URL=http://127.0.0.1:8000 npm run dev
```

In API mode nothing is cached in the browser. The server decides what each role
sees, and every action is checked and audited there. Deployment:
`render.yaml`. Media: `docs/MEDIA_STORAGE.md`.

Platform features (patterns from the NBTE ICT System and eehub):

- **My account** (`/account`, everyone): profile, password, signed-in devices
  (sign out one or all others), preferences (theme, colour, density, reduced
  motion, start page, e-mail per category, notification sound) and privacy
  (download my data as JSON, request account deletion).
- **Smart settings** (System Settings → Security & limits, superadmin): typed,
  range-checked server settings — act-as length, sign-in attempts, device cap,
  import limits, the e-mail master switch, verification rate — every change
  audited, each resettable to its default.
- **Account requests** (System Settings → Account requests): approve or decline
  deletion requests; approval switches the account off, blanks optional personal
  details and signs it out everywhere.
- **Act-as history** on the audit log page, with reason and length.

## QA suites

Browser regression tests (need Playwright; on macOS 12 use `npm i --no-save playwright@1.49.1`):

```bash
npm run test:rules    # 33 rules unit checks
npm run qa:smoke      # 23 checks (landing, guide dock, notifications, mobile overflow)
npm run qa:flows      # 18 end-to-end flow checks
npm run qa:ux         # 39-question wizard, theme, click-outside, mobile
npm run qa:supabase   # smoke test against a Supabase-mode build
npm run test:sync     # API-mode sync ordering (no browser)
npm run qa:api        # 24 end-to-end checks: api-mode build (:3001) + Django (:8000)
npm run qa:account    # 17 account-centre checks (preferences, devices, privacy, smart settings)
```

> **Careful:** `.env` selects `supabase` and `.env.production` selects the live
> Render API, so a plain `npm run dev` or `npm run build` talks to live data. For
> the flow suites, build with `VITE_DATA_BACKEND=local`.

Run the browser suites against a server started with `VITE_DATA_BACKEND=local`
so they never read or write shared rows.

## Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Superadmin | admin@nbte.gov.ng | admin123 |
| NBTE Desk Officer | desk@nbte.gov.ng | desk123 |
| IR Officer | ir@nbte.gov.ng | ir123 |
| Review Committee | review@nbte.gov.ng | review123 |
| ICT Publisher | ict@nbte.gov.ng | ict123 |
| Institution Desk Officer | inst@nbte.gov.ng | inst123 |

## Project Structure

```
src/
  styles/           # NBTE QA design system (copied verbatim)
  components/       # React components
  pages/            # Page components
  store/            # Zustand portal store (DATA_VERSION 9)
  data/             # backend switch: local | supabase (config, client, sync)
  rules/            # publication gate, review rules, domain types
  guide/            # "Guide me" contextual help
  services/         # API service layer
  types/            # TypeScript type definitions
  utils/            # Utility functions
supabase/
  migrations/       # 0001 schema, 0002 seed, 0003/0004 fixes
  seed/             # portal-seed.json (machine-readable export)
  README.md         # full DB workflow
scripts/
  db/               # export / generate SQL / seed / verify Supabase
  qa/               # Playwright regression suites
sqlite/
  schema.sql        # legacy local schema
  seed.sql          # legacy local seed
public/
  js/dialog.js      # NBTE Confirmation dialog (copied verbatim)
  img/brand/        # NBTE logo suite (copied verbatim)
  _redirects        # Cloudflare Pages SPA fallback
```

## Features

- Real authentication with role-based access control
- Role switcher after login (for testing)
- 39-question project submission wizard
- Review system with 10-point checklist
- Publication gate (canPublish logic)
- Industry enquiry routing
- Excel import/export
- Bulk operations
- Light/dark theme
- Mobile responsive
- Seed data with reset functionality
