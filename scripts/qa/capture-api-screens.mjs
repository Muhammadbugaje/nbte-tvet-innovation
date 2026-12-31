// Screenshot tour of the API-mode portal: desktop + mobile, light + dark.
//   QA_BASE (frontend, api build) · QA_API (Django) · QA_OUT (folder)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

const base = process.env.QA_BASE ?? 'http://127.0.0.1:3001';
const apiBase = process.env.QA_API ?? 'http://127.0.0.1:8000';
const out = process.env.QA_OUT ?? join(os.homedir(), 'Downloads', 'nbte-tvet-screenshots');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
let n = 0;

async function shot(page, name, { full = true } = {}) {
  await page.waitForTimeout(1300); // let springs, count-ups and charts settle
  n += 1;
  const file = join(out, `${String(n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file, fullPage: full });
  console.log('saved', file);
}

async function session(kind, theme, email, password) {
  const context = await browser.newContext({ viewport: VIEWPORTS[kind], deviceScaleFactor: 2 });
  await context.addInitScript((t) => localStorage.setItem('nbte-theme', t), theme);
  const page = await context.newPage();
  if (email) {
    await page.goto(`${base}/login`);
    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  }
  return { context, page };
}

const go = (page, path) => page.goto(`${base}${path}`, { waitUntil: 'networkidle' });

// --- public, desktop light + dark -----------------------------------------
for (const theme of ['light', 'dark']) {
  const { context, page } = await session('desktop', theme);
  await go(page, '/'); await shot(page, `landing-desktop-${theme}`, { full: false });
  await go(page, '/publications'); await shot(page, `showcase-desktop-${theme}`);
  await go(page, '/login'); await shot(page, `login-desktop-${theme}`, { full: false });
  await context.close();
}

// verification result (valid certificate) + unknown code
{
  const tok = await (await fetch(`${apiBase}/api/v1/auth/login/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@nbte.gov.ng', password: 'admin123' }) })).json();
  const docs = await (await fetch(`${apiBase}/api/v1/documents/`, { headers: { Authorization: `Bearer ${tok.access}` } })).json();
  const cert = docs.find((d) => d.kind === 'publication_certificate');
  const dossier = docs.find((d) => d.kind === 'project_dossier');
  for (const [label, d] of [['publication-certificate', cert], ['project-dossier-provisional', dossier]]) {
    if (!d) continue;
    const pdf = await fetch(`${apiBase}/api/v1/documents/${d.id}/download/`, { headers: { Authorization: `Bearer ${tok.access}` } });
    writeFileSync(join(out, `sample-${label}.pdf`), Buffer.from(await pdf.arrayBuffer()));
    console.log('saved', `sample-${label}.pdf`);
  }
  const { context, page } = await session('desktop', 'light');
  if (cert) { await go(page, `/verify/${cert.short_code}`); await shot(page, 'verify-genuine-desktop', { full: false }); }
  await go(page, '/verify/NBTE-ZZZZ-ZZZZ'); await shot(page, 'verify-unknown-desktop', { full: false });
  await context.close();
}

// --- staff workspaces, desktop -------------------------------------------
for (const theme of ['light', 'dark']) {
  const { context, page } = await session('desktop', theme, 'admin@nbte.gov.ng', 'admin123');
  await go(page, '/dashboard'); await shot(page, `admin-dashboard-${theme}`);
  await go(page, '/projects'); await shot(page, `projects-${theme}`, { full: false });
  await go(page, '/projects/proj-009'); await shot(page, `project-detail-documents-${theme}`);
  if (theme === 'light') {
    await go(page, '/settings/import-export'); await shot(page, 'data-hub');
    await go(page, '/audit'); await shot(page, 'audit-log', { full: false });
    await go(page, '/assignments'); await shot(page, 'assignments', { full: false });
    // act-as
    await go(page, '/dashboard');
    await page.locator('.app-user-avatar').first().click();
    await page.getByRole('button', { name: /Act as a user/ }).click();
    await page.waitForTimeout(300);
    await shot(page, 'act-as-picker', { full: false });
    await page.locator('.role-switcher__search').fill('inst@');
    await page.locator('.role-switcher__menu .role-switcher__item').first().click();
    await page.waitForTimeout(800);
    await go(page, '/projects'); await shot(page, 'act-as-banner-institution', { full: false });
    await page.getByRole('button', { name: 'Return to my account' }).click();
  }
  await context.close();
}

// institution + reviewer
{
  const { context, page } = await session('desktop', 'light', 'inst@nbte.gov.ng', 'inst123');
  await go(page, '/dashboard'); await shot(page, 'institution-dashboard');
  await go(page, '/projects/submit'); await shot(page, 'submit-wizard', { full: false });
  await context.close();
}
{
  const { context, page } = await session('desktop', 'light', 'review@nbte.gov.ng', 'review123');
  await go(page, '/reviews'); await shot(page, 'reviewer-queue', { full: false });
  await context.close();
}

// --- mobile light + dark --------------------------------------------------
for (const theme of ['light', 'dark']) {
  const anon = await session('mobile', theme);
  await go(anon.page, '/'); await shot(anon.page, `mobile-landing-${theme}`, { full: false });
  await go(anon.page, '/verify'); await shot(anon.page, `mobile-verify-${theme}`, { full: false });
  await anon.context.close();
  const { context, page } = await session('mobile', theme, 'admin@nbte.gov.ng', 'admin123');
  await go(page, '/dashboard'); await shot(page, `mobile-dashboard-${theme}`, { full: false });
  await go(page, '/projects/proj-009'); await shot(page, `mobile-project-${theme}`, { full: false });
  await context.close();
}

await browser.close();
console.log(`\n${n} screenshots in ${out}`);
