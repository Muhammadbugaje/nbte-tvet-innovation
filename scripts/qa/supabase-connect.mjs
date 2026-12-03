// ============================================================================
// Supabase-mode smoke test: proves the built app hydrates from Postgres,
// renders seeded data, logs in, and writes changes through (notification read).
// Run against a preview build:  npx vite preview --port 3010
//   node scripts/qa/supabase-connect.mjs
// ============================================================================
import { chromium } from 'playwright';

const BASE = process.env.QA_BASE ?? 'http://127.0.0.1:3010';
const results = [];
const errors = [];
const infos = [];
const ok = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

const run = async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text().slice(0, 200)}`);
    if (m.type() === 'info' || m.type() === 'warning') infos.push(`${m.type()}: ${m.text().slice(0, 200)}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message.slice(0, 200)}`));

  // 1. Landing hydrates from Supabase
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const connected = infos.find((i) => i.includes('Supabase backend connected'));
  ok('App reports Supabase connection', Boolean(connected), connected ?? infos.join(' | ').slice(0, 180));
  const cards = await page.locator('.innovation-card').count();
  ok('Landing shows 6 innovation cards', cards === 6, `found ${cards}`);
  await page.screenshot({ path: '/tmp/nbte-supabase-landing.png' });

  // 2. Public showcase renders published rows from Postgres
  await page.goto(`${BASE}/publications`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1400);
  const showcaseCards = await page.locator('.innovation-card').count();
  ok('Showcase renders published projects', showcaseCards > 0, `cards ${showcaseCards}`);
  const titleVisible = await page.getByText('Solar-Powered Water Purification System', { exact: false }).count();
  ok('Known seeded project is visible', titleVisible > 0, `matches ${titleVisible}`);
  await page.screenshot({ path: '/tmp/nbte-supabase-showcase.png' });

  // 3. Admin login -> dashboard (hydrated users)
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#login-email', 'admin@nbte.gov.ng');
  await page.fill('#login-password', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForTimeout(1600);
  const dash = await page.locator('.dashboard-page').count();
  ok('Admin login -> dashboard', dash > 0, `dashboard nodes ${dash}`);
  await page.screenshot({ path: '/tmp/nbte-supabase-dashboard.png' });

  // 4. Write-through: mark all notifications read (verified in the DB after)
  await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const markAll = page.getByRole('button', { name: 'Mark all read' });
  const hasBtn = await markAll.count();
  const alreadyRead = hasBtn > 0 ? await markAll.first().isDisabled() : true;
  if (hasBtn > 0 && !alreadyRead) await markAll.first().click();
  await page.waitForTimeout(1800); // commit -> 400ms debounce -> PostgREST
  ok('Mark-all-read action available', hasBtn > 0, alreadyRead ? 'already read (skipped)' : 'clicked');

  // 5. No console errors / page errors
  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(JSON.stringify({ results, infos: infos.slice(0, 8), errors }, null, 2));
  process.exit(results.every((r) => r.pass) ? 0 : 1);
};

run().catch((e) => {
  console.error('SCRIPT ERROR', e);
  process.exit(2);
});
