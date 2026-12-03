// ============================================================================
// Generate supabase/migrations/0002_seed_data.sql from the exported portal
// seed (supabase/seed/portal-seed.json). Plain Node, no dependencies.
// Usage: node scripts/db/generate-seed-sql.mjs
// ============================================================================

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const seedPath = resolve(here, '../../supabase/seed/portal-seed.json');
const outPath = resolve(here, '../../supabase/migrations/0002_seed_data.sql');

const seed = JSON.parse(readFileSync(seedPath, 'utf8'));

// ---------------------------------------------------------------------------
// Value encoding
// ---------------------------------------------------------------------------

/** Columns typed jsonb in the database — always encoded as '…'::jsonb. */
const JSONB_COLUMNS = new Set([
  'documents', 'answers', 'approved_snapshot',
  'checks', 'scores', 'versions_seen', 'messages',
]);

const sqlStr = (v) => `'${String(v).replace(/'/g, "''")}'`;

const sqlValue = (v, columnName = '') => {
  if (JSONB_COLUMNS.has(columnName)) {
    if (v === null || v === undefined) return 'null';
    return `${sqlStr(JSON.stringify(v))}::jsonb`;
  }
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
  if (typeof v === 'string') return sqlStr(v);
  if (Array.isArray(v)) {
    if (v.length === 0) return "'{}'";
    // Build the raw array literal ({'a','b'} / {true,false}), then escape the
    // whole thing as one SQL string (inner quotes doubled).
    const body =
      '{' +
      v
        .map((item) => {
          if (typeof item === 'string') return `'${item.replace(/'/g, "''")}'`;
          if (typeof item === 'boolean') return item ? 'true' : 'false';
          if (typeof item === 'number') return String(item);
          return `'${JSON.stringify(item).replace(/'/g, "''")}'`;
        })
        .join(',') +
      '}';
    return `'${body.replace(/'/g, "''")}'`;
  }
  if (typeof v === 'object') return `${sqlStr(JSON.stringify(v))}::jsonb`;
  return 'null';
};

const col = (name, value) => (value === undefined ? null : { name, value });
const quote = (c) => (c === 'group' ? '"group"' : c);

const insert = (table, columns, rows, comment) => {
  const lines = [];
  lines.push(`-- ${comment}`);
  lines.push(`insert into public.${table} (${columns.map((c) => quote(c)).join(', ')}) values`);
  const tuples = rows.map((row) => {
    const vals = columns.map((c) => sqlValue(row[c], c));
    return `  (${vals.join(', ')})`;
  });
  // Idempotent on the primary key: re-running the seed refreshes rows instead
  // of failing with duplicate-key errors (migrations are not transactional).
  const conflict = columns.includes('id')
    ? `\n  on conflict (id) do update set ${columns
        .filter((c) => c !== 'id')
        .map((c) => `${quote(c)} = excluded.${quote(c)}`)
        .join(', ')}`
    : '';
  lines.push(tuples.join(',\n') + conflict + ';');
  lines.push('');
  return lines.join('\n');
};

// ---------------------------------------------------------------------------
// Column lists per table (order matters for readability, not correctness)
// ---------------------------------------------------------------------------

const out = [];

out.push(`-- ============================================================================
-- NBTE TVET Innovation Portal — Seed Data Migration
-- Generated from the portal store seed (DATA_VERSION ${seed.data_version})
-- Source: supabase/seed/portal-seed.json  (npx tsx scripts/db/export-seed.ts)
-- Generated: ${seed.generated_at}
--
-- Counts: ${Object.entries(seed.counts).map(([k, v]) => `${k}=${v}`).join(', ')}
-- ============================================================================

-- ----------------------------------------------------------------------------
-- App metadata (data version used by the sync layer)
-- ----------------------------------------------------------------------------
insert into public.app_meta (key, value) values
  ('data_version', '${seed.data_version}'),
  ('seeded_at', '${seed.generated_at}')
on conflict (key) do update set value = excluded.value;

`);

// settings (singleton, camelCase in the store -> snake_case in the DB)
const s = seed.settings;
const settingsRow = {
  id: 'singleton',
  portal_name: s.portalName,
  support_email: s.supportEmail,
  organisation: s.organisation,
  brand_tagline: s.brandTagline,
  contact_phone: s.contactPhone,
  contact_address: s.contactAddress,
  academic_year: s.academicYear,
  simulated_email: s.simulatedEmail,
  publication_gate: s.publicationGate,
  show_demo_credentials: s.showDemoCredentials,
  allow_self_registration: s.allowSelfRegistration,
  require_email_verification: s.requireEmailVerification,
  default_role: s.defaultRole,
  review_pass_score: s.reviewPassScore,
  submission_open: s.submissionOpen,
  maintenance_mode: s.maintenanceMode,
  items_per_page: s.itemsPerPage,
  demo_ribbon: s.demoRibbon,
  default_review_days: s.defaultReviewDays,
  default_enquiry_days: s.defaultEnquiryDays,
  show_scores_to_institutions: s.showScoresToInstitutions,
};
out.push(
  insert(
    'settings',
    Object.keys(settingsRow),
    [settingsRow],
    'Portal settings (singleton row)',
  ),
);

// categories
out.push(
  insert(
    'categories',
    ['id', 'code', 'name', 'description', 'tone', 'active', 'created_at'],
    seed.categories,
    `Categories (${seed.categories.length})`,
  ),
);

// institutions
out.push(
  insert(
    'institutions',
    [
      'id', 'code', 'name', 'state', 'zone', 'category', 'ownership', 'status',
      'portal_enabled', 'status_reason', 'hub_status', 'hub_support',
      'desk_officer_name', 'desk_officer_designation', 'desk_officer_email',
      'desk_officer_phone', 'created_at',
    ],
    seed.institutions,
    `Institutions (${seed.institutions.length})`,
  ),
);

// profiles (demo accounts; password kept for the demo-auth phase)
out.push(
  insert(
    'profiles',
    [
      'id', 'email', 'full_name', 'role', 'institution_id', 'status',
      'password', 'organisation', 'phone', 'account_type', 'created_at',
    ],
    seed.users,
    `Portal accounts — demo credentials for stakeholder testing (${seed.users.length})`,
  ),
);

// projects
out.push(
  insert(
    'projects',
    [
      'id', 'project_ref', 'institution_id', 'institution_name', 'title',
      'category', 'project_type', 'status', 'summary', 'summary_clearance',
      'photo_clearance', 'has_photo', 'photo_url', 'photo_caption',
      'restrictions', 'declarations', 'clearance_reference',
      'authorising_officer', 'authorising_designation', 'documents', 'answers',
      'summary_version', 'photo_version', 'caption_version',
      'restrictions_version', 'approved_snapshot', 'score', 'grade',
      'assigned_reviewer_id', 'assigned_reviewer_name', 'assigned_at',
      'review_due_at', 'hold_note', 'action_owner', 'hold_due_at',
      'public_slug', 'published_at', 'unpublish_reason', 'withdraw_reason',
      'submitted_at', 'created_at', 'updated_at',
    ],
    seed.projects,
    `Projects (${seed.projects.length}) — 39-question instrument answers, clearances, publication gate`,
  ),
);

// reviews
out.push(
  insert(
    'reviews',
    [
      'id', 'project_id', 'project_ref', 'reviewer_id', 'reviewer', 'round',
      'checks', 'scores', 'total', 'grade', 'decision', 'reason_codes', 'note',
      'action_owner', 'due_at', 'conflict', 'chair', 'departmental_auth',
      'versions_seen', 'created_at',
    ],
    seed.reviews,
    `Reviews (${seed.reviews.length}) — 10 checks + 10 criteria`,
  ),
);

// enquiries
out.push(
  insert(
    'enquiries',
    [
      'id', 'reference', 'project_id', 'project_ref', 'project_title',
      'partner_name', 'organisation', 'email', 'phone', 'reason', 'reason_other',
      'message', 'consent', 'status', 'priority', 'routed_to', 'routed_to_id',
      'routed_by', 'routed_at', 'response_due_at', 'institution_response',
      'close_outcome', 'ir_notes', 'messages', 'created_at',
    ],
    seed.enquiries,
    `Enquiries (${seed.enquiries.length}) — ENQ references with reason categories`,
  ),
);

// notifications
out.push(
  insert(
    'notifications',
    ['id', 'audience', 'title', 'body', 'link', 'tone', 'read_by', 'created_at'],
    seed.notifications,
    `Notifications (${seed.notifications.length})`,
  ),
);

// activity
out.push(
  insert(
    'activity',
    ['id', 'actor', 'role', 'action', 'old_value', 'new_value', 'project_id', 'time', 'tone', 'created_at'],
    seed.activity,
    `Activity / audit trail (${seed.activity.length})`,
  ),
);

// request types
out.push(
  insert(
    'request_types',
    ['id', 'code', 'name', 'description', 'group', 'sla_days', 'requires_approval', 'active', 'created_at'],
    seed.requestTypes,
    `Request types (${seed.requestTypes.length})`,
  ),
);

// rules
out.push(
  insert(
    'rules',
    ['id', 'code', 'name', 'description', 'module', 'severity', 'enabled', 'created_at'],
    seed.rules,
    `Business rules (${seed.rules.length})`,
  ),
);

// role permissions (flattened matrix)
const permRows = [];
for (const [role, modules] of Object.entries(seed.permissions)) {
  for (const [module, actions] of Object.entries(modules)) {
    permRows.push({ id: `${role}:${module}`, role, module, actions });
  }
}
out.push(
  insert(
    'role_permissions',
    ['id', 'role', 'module', 'actions'],
    permRows,
    `Role permission matrix (${permRows.length} role x module entries)`,
  ),
);

out.push(`-- End of seed migration (DATA_VERSION ${seed.data_version})`);

writeFileSync(outPath, out.join('\n'));
console.log(`Wrote ${outPath}`);
console.log(`Rows: ${Object.entries(seed.counts).map(([k, v]) => `${k}=${v}`).join(', ')}, role_permissions=${permRows.length}`);
