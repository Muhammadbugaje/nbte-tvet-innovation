// ============================================================================
// Seed a Supabase project from supabase/seed/portal-seed.json.
//
//   node scripts/db/seed-supabase.mjs
//
// Reads credentials from .env (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY) or
// from SUPABASE_SERVICE_ROLE_KEY if you prefer to seed with the service role.
// Rows are upserted (merge-duplicates), so the script is safe to re-run.
// ============================================================================

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

// --- minimal .env loader ---------------------------------------------------
const env = {};
const envPath = resolve(root, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#')) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL;
const KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_ANON_KEY;

if (!URL || !KEY) {
  console.error('Missing Supabase URL or key. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.');
  process.exit(1);
}

const seed = JSON.parse(readFileSync(resolve(root, 'supabase/seed/portal-seed.json'), 'utf8'));

// --- field maps (must match src/data/sync.ts) ------------------------------
const OPTIONAL = {
  institutions: ['status_reason', 'hub_status', 'hub_support'],
  profiles: ['institution_id', 'organisation', 'phone', 'account_type'],
  projects: [
    'approved_snapshot', 'score', 'grade',
    'assigned_reviewer_id', 'assigned_reviewer_name', 'assigned_at', 'review_due_at',
    'hold_note', 'action_owner', 'hold_due_at',
    'public_slug', 'published_at', 'unpublish_reason', 'withdraw_reason', 'submitted_at',
  ],
  reviews: ['action_owner', 'due_at', 'chair', 'departmental_auth'],
  enquiries: [
    'project_id', 'project_ref', 'project_title', 'reason', 'reason_other',
    'routed_to', 'routed_to_id', 'routed_by', 'routed_at', 'response_due_at',
    'institution_response', 'close_outcome',
  ],
  notifications: ['link'],
  activity: ['role', 'old_value', 'new_value', 'project_id'],
};

const SETTINGS_MAP = [
  ['portalName', 'portal_name'], ['supportEmail', 'support_email'],
  ['organisation', 'organisation'], ['brandTagline', 'brand_tagline'],
  ['contactPhone', 'contact_phone'], ['contactAddress', 'contact_address'],
  ['academicYear', 'academic_year'], ['simulatedEmail', 'simulated_email'],
  ['publicationGate', 'publication_gate'], ['showDemoCredentials', 'show_demo_credentials'],
  ['allowSelfRegistration', 'allow_self_registration'],
  ['requireEmailVerification', 'require_email_verification'], ['defaultRole', 'default_role'],
  ['reviewPassScore', 'review_pass_score'], ['submissionOpen', 'submission_open'],
  ['maintenanceMode', 'maintenance_mode'], ['itemsPerPage', 'items_per_page'],
  ['demoRibbon', 'demo_ribbon'], ['defaultReviewDays', 'default_review_days'],
  ['defaultEnquiryDays', 'default_enquiry_days'],
  ['showScoresToInstitutions', 'show_scores_to_institutions'],
];

const toRows = (table, records) =>
  records.map((r) => {
    const row = { ...r };
    for (const key of OPTIONAL[table] ?? []) if (row[key] === undefined) row[key] = null;
    return row;
  });

const settingsRow = (s) => {
  const row = { id: 'singleton' };
  for (const [storeKey, column] of SETTINGS_MAP) row[column] = s[storeKey];
  return row;
};

const permissionRows = (permissions) => {
  const rows = [];
  for (const [role, modules] of Object.entries(permissions)) {
    for (const [module, actions] of Object.entries(modules)) {
      rows.push({ id: `${role}:${module}`, role, module, actions });
    }
  }
  return rows;
};

// --- REST helpers ----------------------------------------------------------
const headers = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
  Prefer: 'resolution=merge-duplicates,return=minimal',
};

async function upsert(table, rows) {
  if (!rows || rows.length === 0) return 0;
  const res = await fetch(`${URL.replace(/\/+$/, '')}/rest/v1/${table}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    throw new Error(`${table}: HTTP ${res.status} — ${(await res.text()).slice(0, 400)}`);
  }
  return rows.length;
}

// Notifications and activity carry generated ids at runtime, so an upsert alone
// would append duplicates. Clear them before reseeding (demo state only).
async function wipe(table) {
  // PostgREST refuses an unfiltered DELETE; `id=not.is.null` matches every row.
  const res = await fetch(`${URL.replace(/\/+$/, '')}/rest/v1/${table}?id=not.is.null`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(`${table} wipe: HTTP ${res.status} — ${(await res.text()).slice(0, 400)}`);
  }
}

// --- seed ------------------------------------------------------------------
const run = async () => {
  const results = {};
  results.app_meta = await upsert('app_meta', [
    { key: 'data_version', value: String(seed.data_version) },
    { key: 'seeded_at', value: new Date().toISOString() },
  ]);
  results.settings = await upsert('settings', [settingsRow(seed.settings)]);
  results.categories = await upsert('categories', seed.categories);
  results.institutions = await upsert('institutions', toRows('institutions', seed.institutions));
  results.profiles = await upsert('profiles', toRows('profiles', seed.users));
  results.projects = await upsert('projects', toRows('projects', seed.projects));
  results.reviews = await upsert('reviews', toRows('reviews', seed.reviews));
  results.enquiries = await upsert('enquiries', toRows('enquiries', seed.enquiries));
  await wipe('notifications');
  await wipe('activity');
  results.notifications = await upsert('notifications', toRows('notifications', seed.notifications));
  results.activity = await upsert('activity', toRows('activity', seed.activity));
  results.request_types = await upsert('request_types', seed.requestTypes);
  results.rules = await upsert('rules', seed.rules);
  results.role_permissions = await upsert('role_permissions', permissionRows(seed.permissions));

  console.log('Seeded Supabase from portal-seed.json (DATA_VERSION ' + seed.data_version + ')');
  console.table(results);
};

run().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
