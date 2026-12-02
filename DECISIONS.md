# DECISIONS — NBTE TVET Innovation Portal

Working notes for decisions made while bringing the portal to MVP quality.
Date: 2 December 2026.

## 1. DATA_VERSION 8 → 9 (why "nothing showed")

The other agent added 5 published seed projects but never bumped `DATA_VERSION`
(`src/store/portalStore.ts`). Existing browsers keep their persisted
localStorage snapshot, so the new projects never appeared for anyone who had
opened the app before. Any seed/content change requires a `DATA_VERSION` bump —
`loadState()` discards stale snapshots and reseeds.

## 2. One unique image per project

- 17 freely-licensed images downloaded from Wikimedia Commons into
  `public/img/projects/` (plus the 6 that already existed = every published
  project has its own photo; category fallbacks `cat-*.jpg` remain for
  unseeded records).
- Credits recorded twice: `public/img/projects/credits.json` (machine-readable)
  and a comment block above `PHOTO_BY_CATEGORY` in `portalStore.ts`.
- Seeds that were `photoClearance: 'no_photo'` and are **published** were moved
  to `'yes'` with a photo so the public projection shows a photograph.
  Draft/withdrawn/rejected seeds keep their clearances — status is never
  touched by image work.

## 3. Public showcase redesign (`/publications`)

- **Auth-aware nav**: signed in → `Dashboard`; signed out → `Create account` +
  `Sign in` (the registration path is discoverable from the showcase itself).
- **Projection stays four items**: institution, title, summary, cleared photo +
  caption (category + slug allowed). `published_at` travels beside the
  `PublicProject` for filtering/sorting only and is never rendered.
- **Date published** filter replaced the previous no-op "strict" toggle
  (it duplicated the other filters exactly).
- Single toolbar card (Category / Institution / Date published / Sort) wraps
  instead of overflowing; removable filter chips, live result count,
  clear-all. Sort defaults to newest-first with real dates.
- Hero band + search-first layout; mobile stacks to one column at ≤640px.

## 4. Industry registration (`/register`)

- `registerIndustryPartner()` in `portalStore` — email unique **and one account
  per industry**: the organisation name is matched case-insensitively against
  `organisation` and `full_name` of every active `industry_partner` (seeded
  partners carry their company name in `full_name`).
- Password ≥ 6 chars; on success the user is auto-logged in
  (`auth.login`) and lands on their own partner dashboard.
- `AuthUser` gained `organisation` / `phone` / `account_type`, mapped through
  login, switchRole and refresh.
- Account type: `organisation` (registered company) or `personal` (sole trader)
  — stored on the user record, drives the label of the name field.

## 5. Enquiry upgrade

- Reason categories live in `src/rules/enquiry.ts` (`ENQUIRY_REASONS`):
  Partnership, Product improvement, Funding/investment, Buying/procurement,
  Research, Collaboration, Other (+ mandatory state-your-reason details).
- `validateEnquiry` requires the reason; `EnquiryForm`, `EnquiryInput` and
  `EnquiryRecord` carry `reason` / `reason_other`.
- Signed-in partners are **prefilled** (name, organisation, email, phone).
  Fallback: seeded partners have no `organisation` field, so their `full_name`
  (the company) is used.
- `addEnquiry` notifies **both** `ir_officer` and `superadmin`, and the
  notification body includes the reason. Reference code generation unchanged.
- Reason is visible where it matters: enquiry detail header, detail contact
  grid, and the list row — so partners can track their own asks.
- Staff "log enquiry" modal and the contact-institution modal also gained the
  reason select (no silent defaults in the public form).

## 6. Tests touched by the reason requirement

- `scripts/test-rules.ts` valid fixture now includes `reason: 'Partnership'`,
  plus new assertions: missing reason fails, `Other` without details fails,
  `Other` with details passes. 33/33 green.
- Playwright QA flows select a reason before sending
  (`#pub-reason`), because the public form is strict.

## 7. Verification state (all green)

- `npx tsc --noEmit` — clean
- `npm run test:rules` — 33/33
- `scripts/qa/nbte-qa4.mjs` — 22/22 (landing 6 cards/6 distinct imgs, guide
  dock, bell order, 39 questions, mobile overflow)
- `scripts/qa/nbte-flows.mjs` — 18/18 (publish → showcase, review, submit,
  enquiry returns a reference)
- `scripts/qa/nbte-qa3.mjs` — 23/23 (partner flows, dark theme, mobile)
- `npm run build` — passes (known >500 kB warning on the DashboardPage chunk)
- One-off e2e scripts confirmed: registration (create → auto-login → duplicate
  org/email/password rejected) and enquiry (prefill → reason validation →
  reference → staff notification with reason → partner tracking). Those
  throwaway scripts were deleted after the run; the three durable suites live
  in `scripts/qa/`.

## 8. Housekeeping

- One-off probe/screenshot scripts and every `shot-*.png` / `qa-*.png` removed
  from the repo root. Regression suites kept under `scripts/qa/`.
- Supabase/SQL exploration from the other agent lives in `supabase/` and
  `sqlite/` — untouched; the frontend still runs on localStorage.
