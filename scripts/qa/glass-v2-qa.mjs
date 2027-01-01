// Glass v2 QA: people management, import wizard, Data Hub, act-as, dark mode.
// Run ONLY against a local backend (QA_API) and an API-mode build (QA_BASE).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

const base = process.env.QA_BASE ?? 'http://127.0.0.1:3011';
const out = process.env.QA_OUT ?? join(os.homedir(), 'Downloads', 'nbte-tvet-screenshots', 'glass-v2');
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, ok: !!cond }); console.log(cond ? 'ok  ' : 'FAIL', name, cond ? '' : extra); };
let n = 0;
const shot = async (page, name, full = false) => { await page.waitForTimeout(900); n++; await page.screenshot({ path: join(out, `${String(n).padStart(2, '0')}-${name}.png`), fullPage: full }); };

const browser = await chromium.launch();
const errors = [];
async function login(theme = 'light', email = 'admin@nbte.gov.ng', password = 'admin123', viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, acceptDownloads: true });
  await context.addInitScript((t) => localStorage.setItem('nbte-theme', t), theme);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  if (process.env.QA_NET) { page.on('requestfailed', (r) => console.log('NETFAIL', r.method(), r.url(), r.failure()?.errorText)); page.on('response', (r) => { if (/commit/.test(r.url())) console.log('NET', r.request().method(), r.url(), r.status()); }); page.on('request', (r) => { if (/commit/.test(r.url())) console.log('REQ', r.method(), r.url(), r.postData()); }); }
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/login`);
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
  await page.waitForTimeout(1200);
  const cur = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  if (cur !== theme && (await page.locator('.theme-toggle').count())) {
    await page.locator('.theme-toggle').first().click();
    await page.waitForTimeout(1400);
  }
  return { context, page };
}

// ---- People & access --------------------------------------------------------
{
  const { context, page } = await login('light');
  await page.goto(`${base}/users`);
  await page.waitForSelector('.dtable tbody tr');
  ok('users table renders rows', (await page.locator('.dtable tbody tr').count()) >= 10);
  ok('stat tiles render', (await page.locator('.stat-tile').count()) === 5);
  await shot(page, 'users-list');

  await page.getByRole('tab', { name: /Institutions/ }).click();
  await page.waitForTimeout(500);
  const instRows = await page.locator('.dtable tbody tr').count();
  ok('group segment filters', instRows > 0 && instRows < 14, String(instRows));
  await page.getByRole('tab', { name: /Everyone/ }).click();

  await page.getByLabel('Search people').fill('review');
  // Search is debounced: wait for the list to settle rather than a fixed pause.
  const narrowed = await page.waitForFunction(() => document.querySelectorAll('.dtable tbody tr').length <= 4, null, { timeout: 8000 }).then(() => true, () => false);
  ok('search narrows', narrowed);
  await page.getByLabel('Search people').fill('');

  // row menu
  await page.locator('.dtable tbody tr', { hasText: 'aisha@nbte.gov.ng' }).getByRole('button', { name: /Actions for/ }).click();
  await page.waitForSelector('.ui-menu');
  ok('row menu opens', await page.locator('.ui-menu [role="menuitem"]').count() >= 5);
  await shot(page, 'users-row-menu');
  await page.keyboard.press('Escape');

  // drawer
  await page.locator('.dtable tbody tr', { hasText: 'aisha@nbte.gov.ng' }).locator('.who').click();
  await page.waitForSelector('.person-hero');
  await shot(page, 'person-drawer-overview');
  await page.getByRole('tab', { name: 'Activity' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('tab', { name: 'Security' }).click();
  await page.getByRole('button', { name: 'Generate password' }).click();
  await page.waitForSelector('.confirm, [role="alertdialog"]', { timeout: 4000 }).catch(() => undefined);
  await shot(page, 'confirm-reset-password');
  await page.getByRole('button', { name: 'Reset password' }).last().click();
  await page.waitForSelector('.secret-box code', { timeout: 6000 }).catch(() => undefined);
  const pw = await page.locator('.secret-box code').textContent().catch(() => '');
  ok('temporary password shown once', /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/.test(pw ?? ''), pw);
  await shot(page, 'person-drawer-temp-password');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // add person
  await page.getByRole('button', { name: 'Add person' }).click();
  await page.waitForSelector('#person-form');
  await page.locator('#person-form input').first().fill('QA Glass Person');
  await page.locator('#person-form input[type="email"]').fill('qa.glass@nbte.gov.ng');
  await page.locator('#person-form select').first().selectOption('ir_officer');
  await shot(page, 'add-person-modal');
  await page.getByRole('button', { name: 'Add person' }).last().click();
  await page.waitForTimeout(2500);
  await page.getByLabel('Search people').fill('qa.glass');
  await page.waitForTimeout(800);
  ok('created person appears', (await page.locator('.dtable tbody tr').count()) === 1);
  await page.getByLabel('Search people').fill('');

  // bulk bar
  await page.waitForTimeout(500);
  await page.locator('.dtable tbody tr').nth(2).locator('input.check').check();
  await page.locator('.dtable tbody tr').nth(3).locator('input.check').check();
  await page.waitForSelector('.bulk-bar');
  ok('bulk bar slides in', await page.locator('.bulk-bar').isVisible());
  await shot(page, 'users-bulk-bar');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  ok('Esc clears selection', (await page.locator('.bulk-bar').count()) === 0);

  // export
  await page.getByRole('button', { name: /Export/ }).first().click();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.getByRole('menuitem', { name: /Excel/ }).click()]);
  ok('users excel export downloads', (await dl.suggestedFilename()).endsWith('.xlsx'));

  // import wizard
  await page.getByRole('button', { name: 'Import' }).click();
  await page.waitForSelector('.dh-steps');
  await shot(page, 'import-step-template');
  await page.getByRole('button', { name: 'I have my file' }).click();
  const csv = join(out, '..', 'qa-import.csv');
  writeFileSync(csv, 'email,full_name,role,institution_id,status\nqa.import1@nbte.gov.ng,QA Import One,ir_officer,,active\nqa.import2@nbte.gov.ng,QA Import Two,review_committee,,active\nbad-email,No Email,ir_officer,,active\nadmin@nbte.gov.ng,Try Superadmin,ir_officer,,active\n');
  await page.locator('.dropzone input[type="file"]').setInputFiles(csv);
  await page.waitForSelector('.result-tiles', { timeout: 10000 });
  await shot(page, 'import-step-review');
  const errTiles = await page.locator('.result-tile.is-error strong').textContent();
  ok('import preview flags error rows', Number(errTiles) >= 2, errTiles);
  await page.locator('.modal').getByRole('switch').click();
  await page.getByRole('button', { name: /Apply 2 change/ }).click();
  await page.waitForSelector('text=Temporary passwords are shown only now', { timeout: 10000 });
  ok('import commit shows credentials', (await page.locator('.modal code').count()) === 2);
  await shot(page, 'import-step-done');
  await page.getByRole('button', { name: 'Done' }).click();
  await context.close();
}

// ---- Data Hub ----------------------------------------------------------------
{
  const { context, page } = await login('light');
  await page.goto(`${base}/settings/import-export`);
  await page.waitForSelector('.dh-card h4', { timeout: 10000 });
  ok('data hub cards render', (await page.locator('.dh-card').count()) >= 5);
  await shot(page, 'datahub', true);
  await page.locator('.dh-card').first().click();
  ok('card picks for export', (await page.locator('.dh-card.is-picked').count()) === 1);
  await page.locator('.dh-card').first().getByRole('button', { name: /Peek/ }).click();
  await page.waitForSelector('.modal .err-table', { timeout: 6000 });
  await shot(page, 'datahub-peek');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.getByRole('button', { name: /Export 1 table/ }).click()]);
  const wb = join(out, '..', 'qa-datahub.xlsx');
  await dl.saveAs(wb);
  ok('data hub workbook downloads', (await dl.suggestedFilename()).endsWith('.xlsx'));
  await page.waitForTimeout(800);
  await page.locator('.dropzone input[type="file"]').setInputFiles(wb);
  await page.waitForSelector('.result-tiles', { timeout: 15000 });
  ok('import dry run shows tiles', await page.locator('.result-tiles').isVisible());
  await shot(page, 'datahub-import-preview');
  ok('jobs history lists export', (await page.locator('section:has(h2:text("Recent jobs")) tbody tr').count()) >= 1);
  await context.close();
}

// ---- Act as + banner + audit + dark mode --------------------------------------
{
  const { context, page } = await login('dark');
  await page.goto(`${base}/users`);
  await page.waitForSelector('.dtable tbody tr');
  await shot(page, 'users-dark');
  const row = page.locator('.dtable tbody tr', { hasText: 'inst@nbte.gov.ng' });
  await row.getByRole('button', { name: /Actions for/ }).click();
  await page.getByRole('menuitem', { name: /Act as/ }).click();
  await page.waitForSelector('.actas', { timeout: 6000 });
  await page.waitForTimeout(600);
  await shot(page, 'actas-dialog-dark');
  await page.locator('.actas textarea, .actas input[name="reason"]').first().fill('QA check of the institution dashboard');
  await page.locator('.actas input[type="password"]').fill('wrong-password');
  await page.getByRole('button', { name: /Open read-only|Start act-as/ }).click();
  await page.waitForFunction(() => document.querySelector('.actas input[type="password"]')?.value === '', null, { timeout: 45000 });
  ok('wrong password refused', await page.locator('.actas').isVisible());
  await shot(page, 'actas-wrong-password-dark');
  await page.locator('.actas input[type="password"]').fill('admin123');
  await page.getByRole('button', { name: /Open read-only|Start act-as/ }).click();
  await page.waitForSelector('.imp-banner', { timeout: 45000 });
  ok('impersonation banner shows', await page.locator('.imp-banner').isVisible());
  await shot(page, 'acting-as-banner-dark');
  await page.getByRole('button', { name: /Return/ }).first().click();
  await page.waitForTimeout(2000);
  ok('return ends act-as', (await page.locator('.imp-banner').count()) === 0);
  await page.goto(`${base}/audit`);
  await page.waitForSelector('text=Act-as sessions', { timeout: 10000 });
  await shot(page, 'audit-actas-sessions-dark');
  await page.locator('section:has(h2:text("Act-as sessions")) .link-btn').first().click();
  await page.waitForSelector('text=Page log');
  await shot(page, 'actas-page-log-dark');
  await page.keyboard.press('Escape');
  await page.goto(`${base}/dashboard`);
  await page.waitForTimeout(1200);
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  ok('session is in dark mode', before === 'dark', before);
  await page.locator('.theme-toggle').first().click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(out, 'theme-reveal-mid.png') });
  await page.waitForTimeout(1200);
  ok('theme toggle switches dark -> light', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
  await shot(page, 'dashboard-light-after-toggle');
  await context.close();
}

// ---- Temp-password banner for an imported person ---------------------------------
{
  const mobile = { width: 390, height: 844 };
  const { context, page } = await login('light', 'admin@nbte.gov.ng', 'admin123', mobile);
  await page.goto(`${base}/users`);
  await page.waitForSelector('.dtable tbody tr');
  await shot(page, 'users-mobile');
  await context.close();
}

await browser.close();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} passed; ${errors.length} page errors`);
errors.slice(0, 8).forEach((e) => console.log('ERR', e.slice(0, 200)));
process.exit(bad.length ? 1 : 0);
