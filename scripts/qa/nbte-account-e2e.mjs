// End-to-end check of the account centre and smart settings in API mode.
//   QA_BASE  frontend built with VITE_DATA_BACKEND=api   (default http://127.0.0.1:3001)
//   QA_API   Django                                    (default http://127.0.0.1:8000)
//   QA_SHOTS optional folder for screenshots
// Every change is confirmed on the SERVER, not just on screen.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.env.QA_BASE ?? 'http://127.0.0.1:3001';
const apiBase = process.env.QA_API ?? 'http://127.0.0.1:8000';
const shots = process.env.QA_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const results = [];

function ok(name, condition, extra) {
  results.push({ name, ok: Boolean(condition) });
  console.log(condition ? 'ok' : 'FAIL', name, condition ? '' : extra ?? '');
}
async function token(email, password) {
  const r = await fetch(`${apiBase}/api/v1/auth/login/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'QA-script' },
    body: JSON.stringify({ email, password }),
  });
  return (await r.json()).access;
}
const get = async (t, path) => (await fetch(`${apiBase}${path}`, { headers: { Authorization: `Bearer ${t}` } })).json();
let shotN = 0;
async function shot(page, name) {
  if (!shots) return;
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(shots, `${String(++shotN).padStart(2, '0')}-${name}.png`) });
}

async function login(email, password, theme = 'light') {
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2, acceptDownloads: true });
  await context.addInitScript((t) => localStorage.setItem('nbte-theme', t), theme);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
  await page.goto(`${base}/login`);
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
  await page.waitForTimeout(800);
  return { context, page };
}

// ---------------------------------------------------------------- partner: preferences
const partnerEmail = 'agrovet@agrovet.ng';
const partnerPass = 'agro123';
{
  const { context, page } = await login(partnerEmail, partnerPass);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('link', { name: 'My account' }).click();
  await page.waitForURL(/\/account$/);
  ok('account menu opens My account', await page.getByRole('heading', { name: 'My account' }).isVisible());
  ok('partner menu has no System settings', !(await page.getByRole('link', { name: 'System settings' }).count()));
  await shot(page, 'account-profile');

  await page.getByRole('button', { name: /Preferences/ }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.getByRole('radio', { name: 'Compact' }).click();
  await page.getByRole('radio', { name: 'Blue' }).click();
  await page.getByRole('switch', { name: 'Industry enquiries' }).click();
  await page.waitForTimeout(900);
  const attrs = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    density: document.documentElement.dataset.density,
    palette: document.documentElement.dataset.palette,
  }));
  ok('preferences apply instantly', attrs.theme === 'dark' && attrs.density === 'compact' && attrs.palette === 'blue', JSON.stringify(attrs));
  await shot(page, 'account-preferences-dark');
  const t = await token(partnerEmail, partnerPass);
  const prefs = await get(t, '/api/v1/auth/me/preferences/');
  ok('preferences saved on the server', prefs.theme === 'dark' && prefs.density === 'compact' && prefs.palette === 'blue'
    && prefs.notifications.email.enquiries === false, JSON.stringify(prefs));
  await context.close();

  // a brand-new browser picks the preferences up from the account
  const second = await login(partnerEmail, partnerPass);
  await second.page.waitForTimeout(800);
  ok('preferences follow the person to a new device',
    (await second.page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  // reset to light for the remaining screens
  await second.page.goto(`${base}/account`);
  await second.page.getByRole('button', { name: /Preferences/ }).click();
  await second.page.getByRole('radio', { name: 'Light' }).click();
  await second.page.getByRole('radio', { name: 'NBTE green' }).click();
  await second.page.getByRole('radio', { name: 'Comfortable' }).click();
  await second.page.waitForTimeout(600);

  // ---------------------------------------------------------------- devices
  await second.page.getByRole('button', { name: /Security/ }).click();
  await second.page.getByRole('heading', { name: 'Signed-in devices' }).waitFor();
  await second.page.waitForTimeout(800);
  const rowsBefore = await second.page.locator('.device-row').count();
  ok('devices are listed (several sign-ins)', rowsBefore >= 3, `rows=${rowsBefore}`);
  ok('this device is marked', await second.page.getByText('This device').isVisible());
  await shot(second.page, 'account-devices');
  await second.page.getByRole('button', { name: 'Sign out all others' }).click();
  await second.page.waitForTimeout(1200);
  ok('sign out all others leaves only this device', (await second.page.locator('.device-row').count()) === 1);
  const stale = await fetch(`${apiBase}/api/v1/auth/me/`, { headers: { Authorization: `Bearer ${t}` } });
  ok('a signed-out device loses access at once', stale.status === 401);

  // ---------------------------------------------------------------- privacy
  await second.page.getByRole('button', { name: /Privacy/ }).click();
  const [download] = await Promise.all([
    second.page.waitForEvent('download'),
    second.page.getByRole('button', { name: 'Download (.json)' }).click(),
  ]);
  const path = await download.path();
  const { readFileSync } = await import('node:fs');
  const data = JSON.parse(readFileSync(path, 'utf8'));
  ok('download my data gives my own JSON', data.profile?.email === partnerEmail && Array.isArray(data.enquiries)
    && !JSON.stringify(data).includes('password'));
  await second.page.getByRole('button', { name: 'Request account deletion…' }).click();
  await second.page.getByPlaceholder('Tell NBTE why, if you like.').fill('QA: closing a test account');
  await second.page.getByRole('button', { name: 'Send deletion request' }).click();
  await second.page.getByText('Request pending').waitFor({ timeout: 5000 });
  ok('deletion request shows as pending', await second.page.getByText('Request pending').isVisible());
  await shot(second.page, 'account-privacy-pending');
  await second.context.close();
}

// ---------------------------------------------------------------- superadmin: smart settings + requests
{
  const { context, page } = await login('admin@nbte.gov.ng', 'admin123');
  await page.goto(`${base}/settings?tab=limits`);
  await page.getByRole('heading', { name: 'Security' }).waitFor({ timeout: 8000 });
  ok('smart settings load grouped', await page.getByRole('heading', { name: 'Imports' }).isVisible());
  const field = page.getByLabel('Act-as session length');
  await field.fill('999');
  await field.press('Enter');
  await page.waitForTimeout(800);
  ok('out-of-range value is refused with a reason', await page.getByText(/at most 120/).isVisible());
  await field.fill('20');
  await field.press('Enter');
  await page.waitForTimeout(900);
  const at = await token('admin@nbte.gov.ng', 'admin123');
  const cfg = await get(at, '/api/v1/config/');
  const entry = cfg.groups.flatMap((g) => g.entries).find((e) => e.key === 'security.impersonation_minutes');
  ok('valid change is saved on the server', entry?.value === 20 && entry.is_default === false);
  ok('changed badge shows', await page.getByText('Changed').first().isVisible());
  await shot(page, 'settings-smart');

  await page.getByRole('button', { name: /Account requests/ }).click();
  await page.getByText('QA: closing a test account').waitFor({ timeout: 6000 });
  await shot(page, 'settings-account-requests');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.waitForTimeout(1200);
  const closed = await fetch(`${apiBase}/api/v1/auth/login/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: partnerEmail, password: partnerPass }),
  });
  ok('approved deletion switches the account off', closed.status === 400);

  const audit = await get(at, '/api/v1/audit/?action=config_change');
  ok('setting change is in the audit log', (audit.results ?? []).some((r) => r.object_pk === 'security.impersonation_minutes'));
  await page.goto(`${base}/audit`);
  await page.waitForTimeout(1200);
  await shot(page, 'audit-log');
  await context.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} account-centre checks passed`);
process.exit(failed.length ? 1 : 0);
