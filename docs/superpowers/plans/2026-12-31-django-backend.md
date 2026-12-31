# NBTE TVET Innovation Portal: Django Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the browser-only MVP into a real product. A Django REST backend (deployable on Render) owns authentication, every business rule, files, documents and data import/export. The existing React frontend talks to it and gets a polish and animation pass.

**Architecture:** This is a monorepo. `backend/` is a Django 5.2 project with DRF and simplejwt. The database is Postgres in Supabase, set with `DATABASE_URL`; SQLite is used locally and in tests. Django owns the schema in its own tables. The current Supabase tables are left alone and imported once with `import_seed`. The frontend gets a third data mode, `VITE_DATA_BACKEND=api`. It hydrates from `/api/v1/bootstrap/`, and every mutation calls a server action and then re-hydrates. The server is the authority, so the existing pages keep their shape.

**Tech Stack:** Python 3.12, Django 5.2, djangorestframework, djangorestframework-simplejwt, drf-spectacular, django-cors-headers, dj-database-url, psycopg[binary], whitenoise, gunicorn, Pillow, openpyxl, reportlab, qrcode, pytest-django. The frontend stays on React 18, Vite, TypeScript and framer-motion.

**Spec:** `docs/NBTE_Research_Portal_MVP_Specification.md` (rules in Part D, "not included" list in A5) and the owner's brief from 31 Dec 2026, below.

**Owner's brief (31 Dec 2026):** Use a Django backend and keep Supabase as the database. Tighten everything and make it look really nice, with rich, fluid animation. Implement every feature we need. Store media in a local `media/` folder, one named subfolder per kind of file. Where media is finally hosted (own server, Cloudinary or Supabase) is decided at deploy time. Reuse the owner's own implementations from the NBTE ICT System, EE Hub, NAMETS and MIB-Hub: impersonation, the Data Hub import/export, document export with watermark, and so on. Deploy to Render later. Leave screenshots in `~/Downloads`.

## Global Constraints

- Media root is `backend/media/`. Private files go in `backend/protected_media/`. Every upload path is `<MEDIA_SUBDIR>/<uuid4hex><ext>`, and the original file name is kept in a DB column (the ICT System's `core/storage.py` rule).
- Media subfolders: `projects/photos`, `projects/documents` (protected), `enquiries/attachments` (protected), `users/avatars`, `branding`, `documents/issued` (protected), `datahub/imports` (protected), `datahub/exports` (protected).
- Storage is chosen only through `settings.STORAGES` (`default` and `restricted`). Moving to Supabase, R2 or Cloudinary later is a settings change, not a code change.
- Ids stay TEXT and match the frontend (`proj-001`, `inst-fpb`, `user-001`), so the seed and the existing UI keep working.
- All 6 publication rules (spec A4) are enforced server-side. A UI check is presentation only.
- Public projection: exactly 4 items (institution, title, summary, cleared photo with caption) plus category and slug. Never anything else.
- Upload allow-list: `pdf, doc, docx, xls, xlsx, jpg, jpeg, png, webp`. The limit is 10 MB per file, and images are re-encoded.
- Secrets come only from the environment. `.env` is never committed.
- Respect `prefers-reduced-motion` in every animation.

## Review Focus

1. **A content change after approval** must drop the project back to re-review, and must unpublish it if it is published. Test: `test_editing_summary_after_approval_requires_rereview`.
2. **A user from institution A** must never read or change institution B's drafts or documents through any endpoint, including bootstrap and protected downloads. Test: `test_institution_scope_isolated`.
3. **During impersonation**, every write is recorded with the real superadmin as the actor. Starting a session needs a superadmin, and sessions expire. Test: `test_impersonation_audit_records_real_actor`.
4. **Uploading a disguised file** (`evil.php.jpg`, an oversized file, or a non-image sent as a photo) is rejected, and the stored name is a UUID. Test: `test_upload_rejects_disguised_and_oversized`.
5. **Importing a spreadsheet with a formula cell** (`=HYPERLINK(...)`) or a bad row: the preview reports the error and the real run writes nothing. Exports neutralise formulas. Test: `test_datahub_import_rolls_back_on_error`.

---

## Phase 1: Backend foundation

### Task 1.1: Django project skeleton, settings and health

**Files:** `backend/manage.py`, `backend/nbte/{settings.py,urls.py,wsgi.py}`, `backend/requirements.txt`, `backend/pytest.ini`, `backend/conftest.py`, `backend/.env.example`, `backend/core/{health.py,storage.py,uploads.py,ratelimit.py}`

**Interfaces (produces):** `core.storage.uuid_upload_to(instance, filename) -> str`, `core.storage.restricted_storage()`, `core.uploads.validate_upload(file, kind: 'image'|'document') -> None` (raises `ValidationError`), `core.ratelimit.hit(key, limit, window) -> bool`, `GET /healthz` returns `{"ok": true}`.

- [ ] Test `test_healthz`, `test_upload_path_is_uuid_under_subdir`, `test_upload_rejects_disguised_and_oversized`
- [ ] Implement settings: env-driven `DATABASE_URL` (SQLite default), CORS origins, `STORAGES` with `default` and `restricted`, WhiteNoise, JWT lifetimes (access 30 min, refresh 7 days)
- [ ] Run `pytest`. Expected: green. Commit.

### Task 1.2: Accounts, roles and JWT auth

**Files:** `backend/accounts/{models.py,serializers.py,views.py,urls.py,permissions.py}`

**Interfaces:** `User(id: str pk, email unique, full_name, role, institution FK?, status, organisation, phone, account_type, avatar)`, `ROLES` tuple (7 roles from `src/types`). Endpoints: `POST /api/v1/auth/login/` returns `{access, refresh, user}`, `/auth/refresh/`, `/auth/logout/` (blacklist), `GET /auth/me/`, `POST /auth/register/` (industry partner, one per organisation), `/auth/password/change/`, `/auth/password/reset/` and `/reset/confirm/` (email token). Permission classes `HasRole(*roles)`.

- [ ] Tests: login ok and bad, login rate limited after 5 failures, register duplicate org rejected, inactive user refused
- [ ] Implement, run, commit.

### Task 1.3: Domain models matching the frontend store

**Files:** `backend/portal/models.py`, migrations

Models: `Institution`, `Category`, `Project`, `ProjectDocument` (protected file), `Review`, `Enquiry`, `EnquiryMessage`, `EnquiryAttachment`, `Notification` (+ `read_by` M2M), `Activity`, `RequestType`, `Rule`, `PortalSettings` (singleton), `RolePermission`. The fields mirror `supabase/migrations/0001_initial_schema.sql` and `src/store/portalStore.ts` records. `Project.photo` is an `ImageField` under `projects/photos`. `photo_url` is derived.

- [ ] Test `test_models_roundtrip_seed_json`: `import_seed` loads `supabase/seed/portal-seed.json` and the counts match its `counts` block
- [ ] Implement models and `manage.py import_seed [path]` (idempotent upsert, hashes seeded passwords). Commit.

### Task 1.4: Audit trail

**Files:** `backend/core/{audit.py,models.py,middleware.py}`. Ported from the ICT System's `core/audit.py` (signals, redacted fields, contextvar actor).

**Interfaces:** `audit.log(action, instance, actor=None, changes=None, note="")`, `AuditLogEntry(actor, impersonator, action, model_label, object_pk, changes, note, ip, created_at)`.

- [ ] Test: updating a Project writes a diff entry, and the password is redacted. Implement and commit.

## Phase 2: Business rules (server authority)

### Task 2.1: Port the rules module

**Files:** `backend/portal/rules/{publication.py,transitions.py,validation.py,review.py,project_ref.py,enquiry.py}`, `backend/portal/tests/test_rules.py`

**Interfaces:** `evaluate_gate(project) -> GateResult(ok, reasons, checks)`, `get_public_project(project) -> dict|None`, `can_transition(from, to, ctx) -> (allowed, message)`, `validate_project(project) -> list[Issue]`, `validate_enquiry(data) -> dict[field, msg]`, `next_project_ref(institution, year)`, `next_enquiry_ref(year)`.

- [ ] Port all 33 cases from `scripts/test-rules.ts` as pytest cases (same inputs, same expectations)
- [ ] Implement by translating `src/rules/*.ts` line for line. Run and commit.

### Task 2.2: Workflow services

**Files:** `backend/portal/services.py`, `backend/portal/tests/test_workflow.py`

**Interfaces:** one function per store mutation, each with signature `(actor: User, ...) -> model`, raising `RuleError(message)`: `create_project`, `update_project_content`, `submit_project`, `resubmit_project`, `withdraw_project`, `assign_reviewer`, `submit_review`, `publish_project`, `unpublish_project`, `request_clearance_update`, `update_clearances`, `add_enquiry`, `route_enquiry`, `hold_enquiry`, `close_enquiry`, `respond_to_enquiry`. Each one writes `Activity`, `Notification` and audit entries, and sends email through `core.emails.send(template, to, ctx)` (console backend in dev, Brevo/SMTP via env).

- [ ] Tests: full flow draft → submitted → under_review → approved → published → enquiry routed; `test_editing_summary_after_approval_requires_rereview`; `test_withdrawn_clearance_unpublishes`
- [ ] Implement, run and commit.

## Phase 3: REST API

### Task 3.1: Scoped bootstrap and resource endpoints

**Files:** `backend/portal/{serializers.py,scoping.py,views.py,urls.py}`, `backend/api/urls.py`

**Interfaces:**
- `GET /api/v1/bootstrap/` returns the role-scoped `PortalState` JSON in the exact shape `src/store/portalStore.ts` expects (keys `institutions, projects, users, reviews, enquiries, notifications, activity, requestTypes, categories, rules, permissions, settings`).
- `GET /api/v1/public/projects/` and `/public/projects/<slug>/`: projection only, no auth.
- `POST /api/v1/public/enquiries/`: rate limited, honeypot field.
- CRUD viewsets for institutions, users, categories, rules, request types, settings and permissions (admin roles).
- Action endpoints `POST /api/v1/projects/<id>/<action>/` for each service in 2.2, and the enquiry actions likewise.
- Notifications: `POST /notifications/<id>/read/`, `/notifications/read-all/`.
- Schema at `/api/schema/` and docs at `/api/docs/`.

- [ ] Tests: `test_institution_scope_isolated`; anonymous users see only the public projection; a reviewer cannot publish (403)
- [ ] Implement, run and commit.

### Task 3.2: Files: uploads and protected downloads

**Files:** `backend/portal/views_files.py`

**Interfaces:** `POST /api/v1/projects/<id>/photo/` (multipart `file`, `caption`) bumps `photo_version`. `POST /projects/<id>/documents/` and `DELETE /documents/<id>/`. `GET /api/v1/files/<signed-token>/` streams a protected file with `Content-Disposition: attachment` and `nosniff`. Links are issued only to users in scope and expire after 10 minutes (`django.core.signing`).

- [ ] Tests: in-scope download ok; other institution gets 404; expired link gets 403. Implement and commit.

## Phase 4: Ported platform features

### Task 4.1: Impersonation (from the ICT System, `core/impersonation*.py`)

**Files:** `backend/core/impersonation.py`, endpoints `POST /api/v1/impersonate/<user_id>/` returning `{access, refresh, user, impersonator}` and `POST /api/v1/impersonate/stop/` returning the superadmin's own tokens. Model `ImpersonationSession(staff, target, reason, started_at, expires_at, ended_at)`. The token carries an `imp` claim with the superadmin id. The authentication class sets `request.impersonator`, and audit records both people.

- [ ] Tests: non-superadmin gets 403; `test_impersonation_audit_records_real_actor`; an expired session is refused. Implement and commit.

### Task 4.2: Data Hub (from the ICT System's `core/datahub/engine.py`, slimmed)

**Files:** `backend/datahub/{registry.py,engine.py,views.py}`

**Interfaces:** `export_workbook(tables: list[str]) -> bytes` (README sheet, one sheet per table, hidden `__meta`, formula-neutralised cells). `import_workbook(file, dry_run: bool) -> Report(per_sheet: {new, changed, unchanged, errors[]})` runs in one transaction, and a dry run rolls back. Endpoints: `GET /api/v1/datahub/tables/`, `GET /datahub/export/?tables=`, `POST /datahub/import/preview/`, `POST /datahub/import/commit/` (token from the preview; the file is stashed in `datahub/imports`). Superadmin only.

- [ ] Tests: export then import round trip gives unchanged = all; `test_datahub_import_rolls_back_on_error`. Implement and commit.

### Task 4.3: Official documents with watermark and QR verification (from the ICT System's `documents/render.py`, `codes.py`, `verify.py`)

**Files:** `backend/documents/{models.py,render.py,codes.py,views.py}`

**Interfaces:** `IssuedDocument(kind, subject_type, subject_id, token, short_code 'NBTE-XXXX-XXXX', digest, file (restricted, documents/issued), status valid|revoked|superseded, verify_count)`. Kinds: `project_dossier` (full project record, watermark "CONFIDENTIAL: NBTE INTERNAL" on drafts or "PROVISIONAL" before approval), `publication_certificate` (on publish), `enquiry_referral_letter` (on route). The letterhead uses the NBTE crest from `public/img/brand`, with a crest watermark at 5% on every page. Endpoints: `POST /api/v1/documents/issue/`, `GET /documents/<id>/download/`, public `GET /api/v1/verify/<token-or-code>/` (rate limited, public fields only).

- [ ] Tests: the rendered PDF bytes start with `%PDF`; verify returns valid, then revoked after revoke; an unknown code returns not_found. Implement and commit.

### Task 4.4: Dashboard stats, global search and an Excel export per list

`GET /api/v1/dashboard/` returns counts by status, by zone and by category, plus the review backlog and overdue items. `GET /api/v1/search/?q=` returns scoped hits across projects, institutions and enquiries. `GET /api/v1/export/<table>.xlsx` exports a scoped list. Tests for scope. Commit.

## Phase 5: Frontend integration

### Task 5.1: API data mode

**Files:** `src/data/config.ts` (add `API_ENABLED`, `VITE_API_URL`), `src/data/apiClient.ts` (fetch wrapper, JWT refresh, error to toast), `src/data/apiSync.ts` (`hydrateFromApi()`, `remote(path, body)` then re-hydrate), `src/store/portalStore.ts` (each mutation calls `remote` when `API_ENABLED`), `src/store/authStore.ts` (login, logout and register through the API).

- [ ] With `VITE_DATA_BACKEND=local`, `npm run test:rules` and the QA suites still pass unchanged
- [ ] With `api` mode and a running backend, `scripts/qa/nbte-flows.mjs` passes. Commit.

### Task 5.2: New UI for the new capabilities

Impersonation picker and a sticky "Acting as …" banner (superadmin). Photo and document upload with progress. A Documents panel on the project detail page (issue, download, verify link). A public `/verify` page (type a code or open a QR link). A Data Hub preview/commit flow in Excel Import/Export. Password reset pages. An audit log viewer in Settings.

### Task 5.3: Polish and motion

Animated route transitions (framer-motion `AnimatePresence`). Stagger-in for lists, cards and KPI tiles. Count-up numbers on the dashboard. Hover lift and press scale on cards and buttons. Skeleton shimmer while hydrating. Smooth tab and step indicators in the submission wizard. A parallax hero on the landing page. Toasts spring in. Every effect is off under `prefers-reduced-motion`. Fix layout and spacing inconsistencies found in the screenshot review.

## Phase 6: Deployment readiness and evidence

### Task 6.1: Render blueprint and docs

`render.yaml` (web service `nbte-tvet-api`, build `pip install && collectstatic && migrate`, start `gunicorn nbte.wsgi`, `/healthz`). `backend/README.md` covers run, test, seed, env and the media layout. `docs/MEDIA_STORAGE.md` covers the folder map and how to switch to Supabase Storage, R2 or Cloudinary.

### Task 6.2: Verification and screenshots

`pytest` green, `npm run typecheck` and `npm run build` green, QA suites green. Playwright screenshots of every key screen (desktop and mobile, light and dark) go to `~/Downloads/nbte-tvet-screenshots/`.
