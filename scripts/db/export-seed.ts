// ============================================================================
// Export the portal seed state (DATA_VERSION) to JSON for Supabase seeding.
// Usage: npx tsx scripts/db/export-seed.ts
// ============================================================================

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeedState } from '../../src/store/portalStore';

const here = dirname(fileURLToPath(import.meta.url));
const outJson = resolve(here, '../../supabase/seed/portal-seed.json');

const state = createSeedState();

const payload = {
  generated_at: new Date().toISOString(),
  data_version: state.version,
  counts: {
    institutions: state.institutions.length,
    projects: state.projects.length,
    published: state.projects.filter((p) => p.status === 'published').length,
    users: state.users.length,
    reviews: state.reviews.length,
    enquiries: state.enquiries.length,
    notifications: state.notifications.length,
    activity: state.activity.length,
    requestTypes: state.requestTypes.length,
    categories: state.categories.length,
    rules: state.rules.length,
  },
  institutions: state.institutions,
  projects: state.projects,
  users: state.users,
  reviews: state.reviews,
  enquiries: state.enquiries,
  notifications: state.notifications,
  activity: state.activity,
  requestTypes: state.requestTypes,
  categories: state.categories,
  rules: state.rules,
  permissions: state.permissions,
  settings: state.settings,
};

mkdirSync(dirname(outJson), { recursive: true });
writeFileSync(outJson, JSON.stringify(payload, null, 2));

console.log(`Wrote ${outJson}`);
console.log(JSON.stringify(payload.counts, null, 2));
console.log('Published projects:', state.projects.filter((p) => p.status === 'published').length);
console.log('Demo users:', state.users.map((u) => `${u.email}/${u.password}`).join(', '));
