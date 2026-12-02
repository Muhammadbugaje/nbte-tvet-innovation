import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://127.0.0.1:3000';
const out = '/tmp/nbte-qa3';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const results = [];
function ok(name, condition, extra) {
  results.push({ name, ok: Boolean(condition), extra });
  console.log(condition ? 'ok' : 'FAIL', name, extra ?? '');
}

async function login(email, password, opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport ?? { width: 1440, height: 1000 } });
  if (opts.dark) await context.addInitScript(() => localStorage.setItem('nbte-theme', 'dark'));
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await page.waitForTimeout(700);
  return { context, page };
}

// --- Partner scoping -------------------------------------------------------
{
  const { context, page } = await login('powergrid@powergrid.ng', 'power123');
  await page.goto(`${base}/dashboard`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const hero = await page.locator('.page-hero').innerText();
  ok('partner dashboard greets the partner', hero.toLowerCase().includes('industry partner'), hero.split('\n')[1]);
  ok('partner sees engagement stats', (await page.locator('.stat-item').count()) === 3);
  await page.screenshot({ path: `${out}/partner-dashboard.png`, fullPage: true });

  // send an enquiry through the public showcase
  await page.goto(`${base}/publications`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Enquire about this innovation' }).first().click();
  await page.waitForTimeout(400);
  await page.locator('#pub-name').fill('PowerGrid Solutions');
  await page.locator('#pub-org').fill('PowerGrid Solutions');
  await page.locator('#pub-email').fill('powergrid@powergrid.ng');
  await page.locator('#pub-reason').selectOption('Partnership');
  await page.locator('#pub-message').fill('We would like to pilot this innovation with two partner institutions next quarter.');
  await page.locator('.declaration input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await page.waitForTimeout(800);
  ok('partner can send an enquiry', (await page.locator('.enquiry-success').count()) === 1);

  await page.goto(`${base}/enquiries`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const listText = await page.locator('.page-header').innerText();
  ok('partner list is titled My enquiries', listText.includes('My enquiries'), listText.replace(/\n/g, ' '));
  const rows = await page.locator('tbody tr').count();
  ok('partner sees only their own enquiry', rows === 1, `rows=${rows}`);
  await page.screenshot({ path: `${out}/partner-enquiries.png`, fullPage: true });

  await page.goto(`${base}/enquiries/enq-001`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  ok('partner cannot open another partner enquiry', (await page.getByText('Enquiry not found').count()) === 1);

  await page.goto(`${base}/projects`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  ok('partner is blocked from the internal project list', !page.url().includes('/projects'), page.url());
  await context.close();
}

// --- Dark theme across the workflow ---------------------------------------
{
  const { context, page } = await login('admin@nbte.gov.ng', 'admin123', { dark: true });
  const routes = [
    ['/dashboard', 'dark-dashboard'],
    ['/projects', 'dark-projects'],
    ['/projects/proj-001', 'dark-project-detail'],
    ['/reviews/proj-004', 'dark-review'],
    ['/publications/proj-009', 'dark-gate'],
    ['/enquiries', 'dark-enquiries'],
    ['/institutions', 'dark-institutions'],
  ];
  for (const [route, name] of routes) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`${name} uses the dark palette`, theme === 'dark', theme);
    ok(`${name} has no horizontal overflow`, overflow === 0, `overflow=${overflow}`);
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  }
  await page.goto(`${base}/publications`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/dark-public-showcase.png`, fullPage: true });
  await context.close();
}

// --- Mobile: partner + public ---------------------------------------------
{
  const { context, page } = await login('powergrid@powergrid.ng', 'power123', { viewport: { width: 390, height: 844 } });
  for (const [route, name] of [['/dashboard', 'partner'], ['/enquiries', 'partner-enquiries']]) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`mobile ${name} has no horizontal overflow`, overflow === 0, `overflow=${overflow}`);
    await page.screenshot({ path: `${out}/mobile-${name}.png`, fullPage: true });
  }
  await context.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log(JSON.stringify(failed, null, 2));
  process.exitCode = 1;
}
await browser.close();
