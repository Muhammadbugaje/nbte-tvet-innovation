// ============================================================================
// Verify that a Supabase project matches the exported portal seed.
//
//   node scripts/db/verify-supabase.mjs
//
// Uses the anon/publishable key (read-only checks). Exits non-zero on mismatch.
// ============================================================================

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

const env = {};
const envPath = resolve(root, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#')) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;

if (!URL || !KEY) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env');
  process.exit(1);
}

const seed = JSON.parse(readFileSync(resolve(root, 'supabase/seed/portal-seed.json'), 'utf8'));
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };

const failures = [];
const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail: pass ? '' : detail });
  if (!pass) failures.push(`${name} — ${detail}`);
};

const KEY_COLUMN = { app_meta: 'key', settings: 'id', role_permissions: 'id' };
const countRows = async (table) => {
  const column = KEY_COLUMN[table] ?? 'id';
  const res = await fetch(`${URL}/rest/v1/${table}?select=${column}&limit=1`, {
    headers: { ...headers, Prefer: 'count=exact', Range: '0-0' },
  });
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const range = res.headers.get('content-range') ?? '0-0/0';
  return Number(range.split('/')[1] ?? 0);
};

const select = async (query) => {
  const res = await fetch(`${URL}/rest/v1/${query}`, { headers });
  if (!res.ok) throw new Error(`${query}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
};

const run = async () => {
  const expected = {
    institutions: seed.counts.institutions,
    profiles: seed.counts.users,
    projects: seed.counts.projects,
    reviews: seed.counts.reviews,
    enquiries: seed.counts.enquiries,
    notifications: seed.counts.notifications,
    activity: seed.counts.activity,
    categories: seed.counts.categories,
    rules: seed.counts.rules,
    request_types: seed.counts.requestTypes,
    settings: 1,
    app_meta: 2,
  };

  for (const [table, want] of Object.entries(expected)) {
    const got = await countRows(table);
    check(`${table} count = ${want}`, got === want, `got ${got}`);
  }

  const permCount = Object.values(seed.permissions).reduce(
    (sum, modules) => sum + Object.keys(modules).length,
    0,
  );
  const gotPerms = await countRows('role_permissions');
  check(`role_permissions count = ${permCount}`, gotPerms === permCount, `got ${gotPerms}`);

  // Published projects and unique imagery
  const published = await select('projects?select=id,photo_url,published_at,public_slug,summary_clearance,photo_clearance&status=eq.published');
  check(`published projects = ${seed.counts.published ?? 11}`, published.length === (seed.counts.published ?? 11), `got ${published.length}`);
  const photos = new Set(published.map((p) => p.photo_url).filter(Boolean));
  check('published photo_urls are all distinct', photos.size === published.length, `${photos.size} distinct of ${published.length}`);
  check(
    'every published project has a slug and clearances',
    published.every((p) => p.public_slug && p.summary_clearance === 'yes' && p.photo_clearance === 'yes'),
    'some rows missing slug/clearances',
  );

  // Settings singleton + data version
  const settings = await select('settings?select=id,portal_name,publication_gate');
  check('settings singleton exists', settings.length === 1 && settings[0].id === 'singleton', `got ${settings.length}`);
  check('publication gate enabled', settings[0]?.publication_gate === true, 'publication_gate is not true');

  const meta = await select('app_meta?select=key,value&key=eq.data_version');
  check(`data_version = ${seed.data_version}`, meta[0]?.value === String(seed.data_version), `got ${meta[0]?.value}`);

  // Demo accounts are present and login-able (password stored for demo auth)
  const profiles = await select('profiles?select=email,role,password,status');
  check('14 accounts seeded', profiles.length === 14, `got ${profiles.length}`);
  check(
    'superadmin demo account present',
    profiles.some((p) => p.email === 'admin@nbte.gov.ng' && p.role === 'superadmin' && p.password === 'admin123'),
    'admin@nbte.gov.ng missing or password changed',
  );
  check(
    'all roles represented',
    new Set(profiles.map((p) => p.role)).size === 7,
    'not all 7 roles present',
  );

  console.table(results);
  if (failures.length > 0) {
    console.error(`\n${failures.length} check(s) failed:`);
    for (const f of failures) console.error('  ✗ ' + f);
    process.exit(1);
  }
  console.log(`\nAll ${results.length} checks passed — database matches DATA_VERSION ${seed.data_version}.`);
};

run().catch((err) => {
  console.error('Verification error:', err.message);
  process.exit(1);
});
