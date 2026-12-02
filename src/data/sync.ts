// ============================================================================
// Supabase sync layer — keeps the portal store and Postgres in step.
//
// Design (deliberately small):
//   * The store stays synchronous and localStorage-backed, so every screen and
//     every existing QA suite keeps working unchanged.
//   * When VITE_DATA_BACKEND=supabase:
//       - initBackend()   hydrates the store from Postgres on boot, or seeds
//                         an empty database from the store (first run).
//       - schedulePush()  writes changes through to Postgres (diffed upserts +
//                         deletes), debounced, after every commit().
//   * When VITE_DATA_BACKEND=local this module is a no-op (SUPABASE_ENABLED
//     is false), and the app behaves exactly as before.
//
// Only type-only imports from the store are used here, so there is no runtime
// import cycle: portalStore -> sync -> (types erased).
// ============================================================================

import type {
  ActivityRecord,
  CategoryRecord,
  EnquiryRecord,
  InstitutionRecord,
  NotificationRecord,
  PermissionAction,
  PermissionMatrix,
  PortalSettings,
  PortalState,
  ProjectRecord,
  RequestTypeRecord,
  ReviewRecord,
  RuleRecord,
  UserRecord,
} from '../store/portalStore';
import { SUPABASE_ENABLED } from './config';
import { deleteRows, selectAll, selectLimit, upsertRows } from './supabaseClient';

type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Field maps: store record  <->  database row
// ---------------------------------------------------------------------------

/** Fields that are optional in the store: undefined in the app, null in SQL. */
const OPTIONAL: Record<string, string[]> = {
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

/** Store record -> DB row (copy; optional fields become explicit nulls). */
function toRow(table: string, record: object): Row {
  const row: Row = { ...(record as Record<string, unknown>) };
  for (const key of OPTIONAL[table] ?? []) {
    if (row[key] === undefined) row[key] = null;
  }
  return row;
}

/** DB row -> store record (copy; nulls become absent, server fields dropped). */
function fromRow(table: string, row: Row): Row {
  const record: Row = { ...row };
  delete record.updated_at;
  for (const key of OPTIONAL[table] ?? []) {
    if (record[key] === null) delete record[key];
  }
  return record;
}

// --- settings (camelCase in the store, snake_case in the database) ---------

const SETTINGS_MAP: Array<[keyof PortalSettings, string]> = [
  ['portalName', 'portal_name'],
  ['supportEmail', 'support_email'],
  ['organisation', 'organisation'],
  ['brandTagline', 'brand_tagline'],
  ['contactPhone', 'contact_phone'],
  ['contactAddress', 'contact_address'],
  ['academicYear', 'academic_year'],
  ['simulatedEmail', 'simulated_email'],
  ['publicationGate', 'publication_gate'],
  ['showDemoCredentials', 'show_demo_credentials'],
  ['allowSelfRegistration', 'allow_self_registration'],
  ['requireEmailVerification', 'require_email_verification'],
  ['defaultRole', 'default_role'],
  ['reviewPassScore', 'review_pass_score'],
  ['submissionOpen', 'submission_open'],
  ['maintenanceMode', 'maintenance_mode'],
  ['itemsPerPage', 'items_per_page'],
  ['demoRibbon', 'demo_ribbon'],
  ['defaultReviewDays', 'default_review_days'],
  ['defaultEnquiryDays', 'default_enquiry_days'],
  ['showScoresToInstitutions', 'show_scores_to_institutions'],
];

function toSettingsRow(settings: PortalSettings): Row {
  const row: Row = { id: 'singleton' };
  for (const [storeKey, column] of SETTINGS_MAP) row[column] = settings[storeKey];
  return row;
}

function fromSettingsRow(row: Row, fallback: PortalSettings): PortalSettings {
  const settings: PortalSettings = { ...fallback };
  for (const [storeKey, column] of SETTINGS_MAP) {
    const value = row[column];
    if (value !== undefined && value !== null) {
      (settings as unknown as Record<string, unknown>)[storeKey] = value;
    }
  }
  return settings;
}

// --- permissions matrix (role x module -> rows) ----------------------------

function permissionsToRows(permissions: PermissionMatrix): Row[] {
  const rows: Row[] = [];
  for (const [role, modules] of Object.entries(permissions)) {
    for (const [module, actions] of Object.entries(modules)) {
      rows.push({ id: `${role}:${module}`, role, module, actions });
    }
  }
  return rows;
}

function fromPermissionRows(rows: Row[], fallback: PermissionMatrix): PermissionMatrix {
  const matrix: PermissionMatrix = { ...fallback };
  for (const row of rows) {
    const role = String(row.role);
    const module = String(row.module);
    const actions = (Array.isArray(row.actions) ? row.actions : []) as PermissionAction[];
    matrix[role as keyof PermissionMatrix] = {
      ...(matrix[role as keyof PermissionMatrix] ?? {}),
      [module]: actions,
    };
  }
  return matrix;
}

// ---------------------------------------------------------------------------
// Hydration
// ---------------------------------------------------------------------------

interface Collections {
  institutions: InstitutionRecord[];
  projects: ProjectRecord[];
  users: UserRecord[];
  reviews: ReviewRecord[];
  enquiries: EnquiryRecord[];
  notifications: NotificationRecord[];
  activity: ActivityRecord[];
  requestTypes: RequestTypeRecord[];
  categories: CategoryRecord[];
  rules: RuleRecord[];
  permissions: PermissionMatrix;
  settings: PortalSettings;
}

async function fetchCollections(fallback: PortalState): Promise<Collections> {
  const [
    institutions, projects, profiles, reviews, enquiries, notifications,
    activity, requestTypes, categories, rules, permissionRows, settingsRows,
  ] = await Promise.all([
    selectAll('institutions'),
    selectAll('projects'),
    selectAll('profiles'),
    selectAll('reviews'),
    selectAll('enquiries'),
    selectAll('notifications'),
    selectAll('activity'),
    selectAll('request_types'),
    selectAll('categories'),
    selectAll('rules'),
    selectAll('role_permissions', false),
    selectLimit('settings'),
  ]);

  return {
    institutions: institutions.map((r) => fromRow('institutions', r)) as unknown as InstitutionRecord[],
    projects: projects.map((r) => fromRow('projects', r)) as unknown as ProjectRecord[],
    users: profiles.map((r) => fromRow('profiles', r)) as unknown as UserRecord[],
    reviews: reviews.map((r) => fromRow('reviews', r)) as unknown as ReviewRecord[],
    enquiries: enquiries.map((r) => fromRow('enquiries', r)) as unknown as EnquiryRecord[],
    notifications: notifications.map((r) => fromRow('notifications', r)) as unknown as NotificationRecord[],
    activity: activity.map((r) => fromRow('activity', r)) as unknown as ActivityRecord[],
    requestTypes: requestTypes.map((r) => fromRow('request_types', r)) as unknown as RequestTypeRecord[],
    categories: categories.map((r) => fromRow('categories', r)) as unknown as CategoryRecord[],
    rules: rules.map((r) => fromRow('rules', r)) as unknown as RuleRecord[],
    permissions: fromPermissionRows(permissionRows, fallback.permissions),
    settings: settingsRows[0] ? fromSettingsRow(settingsRows[0], fallback.settings) : fallback.settings,
  };
}

// ---------------------------------------------------------------------------
// Push helpers
// ---------------------------------------------------------------------------

async function pushEverything(state: PortalState): Promise<void> {
  await Promise.all([
    upsertRows('institutions', state.institutions.map((r) => toRow('institutions', r))),
    upsertRows('projects', state.projects.map((r) => toRow('projects', r))),
    upsertRows('profiles', state.users.map((r) => toRow('profiles', r))),
    upsertRows('reviews', state.reviews.map((r) => toRow('reviews', r))),
    upsertRows('enquiries', state.enquiries.map((r) => toRow('enquiries', r))),
    upsertRows('notifications', state.notifications.map((r) => toRow('notifications', r))),
    upsertRows('activity', state.activity.map((r) => toRow('activity', r))),
    upsertRows('request_types', state.requestTypes.map((r) => toRow('request_types', r))),
    upsertRows('categories', state.categories.map((r) => toRow('categories', r))),
    upsertRows('rules', state.rules.map((r) => toRow('rules', r))),
    upsertRows('role_permissions', permissionsToRows(state.permissions)),
    upsertRows('settings', [toSettingsRow(state.settings)]),
    upsertRows('app_meta', [{ key: 'data_version', value: String(state.version) }]),
  ]);
}

async function pushDiff(prev: PortalState, next: PortalState): Promise<void> {
  const jobs: Array<Promise<void>> = [];

  const collection = <T extends { id: string }>(
    table: string,
    prevRows: T[],
    nextRows: T[],
  ): void => {
    const prevMap = new Map(prevRows.map((r) => [r.id, toRow(table, r)]));
    const nextMap = new Map(nextRows.map((r) => [r.id, toRow(table, r)]));
    const changed: Row[] = [];
    for (const [id, row] of nextMap) {
      const before = prevMap.get(id);
      if (!before || JSON.stringify(before) !== JSON.stringify(row)) changed.push(row);
    }
    const removed = [...prevMap.keys()].filter((id) => !nextMap.has(id));
    if (changed.length > 0) jobs.push(upsertRows(table, changed));
    if (removed.length > 0) jobs.push(deleteRows(table, removed));
  };

  collection('institutions', prev.institutions, next.institutions);
  collection('projects', prev.projects, next.projects);
  collection('profiles', prev.users, next.users);
  collection('reviews', prev.reviews, next.reviews);
  collection('enquiries', prev.enquiries, next.enquiries);
  collection('notifications', prev.notifications, next.notifications);
  collection('activity', prev.activity, next.activity);
  collection('request_types', prev.requestTypes, next.requestTypes);
  collection('categories', prev.categories, next.categories);
  collection('rules', prev.rules, next.rules);

  // settings singleton
  const prevSettings = toSettingsRow(prev.settings);
  const nextSettings = toSettingsRow(next.settings);
  if (JSON.stringify(prevSettings) !== JSON.stringify(nextSettings)) {
    jobs.push(upsertRows('settings', [nextSettings]));
  }

  // permission matrix
  const prevPerms = new Map(permissionsToRows(prev.permissions).map((r) => [String(r.id), r]));
  const nextPerms = new Map(permissionsToRows(next.permissions).map((r) => [String(r.id), r]));
  const changedPerms: Row[] = [];
  for (const [id, row] of nextPerms) {
    const before = prevPerms.get(id);
    if (!before || JSON.stringify(before) !== JSON.stringify(row)) changedPerms.push(row);
  }
  const removedPerms = [...prevPerms.keys()].filter((id) => !nextPerms.has(id));
  if (changedPerms.length > 0) jobs.push(upsertRows('role_permissions', changedPerms));
  if (removedPerms.length > 0) jobs.push(deleteRows('role_permissions', removedPerms));

  await Promise.all(jobs);
}

// ---------------------------------------------------------------------------
// Public API used by the store
// ---------------------------------------------------------------------------

/**
 * Called once at store start-up.
 * Returns a replacement state to commit, or null when nothing needs doing
 * (backend off, database seeded, or connection failed — in which case the
 * store simply stays on its local data).
 */
export async function initBackend(current: PortalState): Promise<PortalState | null> {
  if (!SUPABASE_ENABLED) return null;
  try {
    const [institutions, projects] = await Promise.all([
      selectAll('institutions', false),
      selectAll('projects', false),
    ]);
    if (institutions.length === 0 && projects.length === 0) {
      await pushEverything(current);
      console.info('[NBTE] Supabase database was empty — seeded from the portal store.');
      return null;
    }
    const collections = await fetchCollections(current);
    console.info(
      `[NBTE] Supabase backend connected — ${collections.projects.length} projects, ` +
        `${collections.institutions.length} institutions, ${collections.users.length} accounts.`,
    );
    return { ...current, ...collections, version: current.version };
  } catch (err) {
    console.warn(
      '[NBTE] Supabase unreachable, continuing with local data:',
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

let pending: { prev: PortalState; next: PortalState } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Queue a debounced write-through of `next` (diffed against `prev`). */
export function schedulePush(prev: PortalState, next: PortalState): void {
  if (!SUPABASE_ENABLED) return;
  pending = { prev, next };
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, 400);
}

async function flush(): Promise<void> {
  const job = pending;
  pending = null;
  if (!job) return;
  try {
    await pushDiff(job.prev, job.next);
  } catch (err) {
    console.warn(
      '[NBTE] Supabase push failed:',
      err instanceof Error ? err.message : String(err),
    );
  }
}

/** Force any queued writes out immediately (used by tests / page unload). */
export async function flushNow(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  await flush();
}
