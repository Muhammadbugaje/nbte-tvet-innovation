// ============================================================================
// Capture the screenshot set used by the Version 2 specification document.
//   npx vite preview --port 3010   (Supabase-mode production build)
//   node scripts/qa/screenshots.mjs
// Output: docs/screenshots/*.png
// ============================================================================
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.QA_BASE ?? 'http://127.0.0.1:3010';
const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

const shots = [];
const errors = [];
const ok = (name, pass, detail = '') => {
  shots.push({ name, pass, detail });
  console.log(`${pass ? 'SHOT' : 'MISS'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

const run = async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));

  const shot = async (file, name) => {
    try {
      await page.screenshot({ path: `${OUT}/${file}` });
      ok(name, true, file);
    } catch (e) {
      ok(name, false, e.message.slice(0, 120));
    }
  };
  const go = async (path, wait = 1400) => {
    await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(wait);
  };
  const setTheme = async (mode) => {
    await page.evaluate((m) => document.documentElement.setAttribute('data-theme', m), mode);
    await page.waitForTimeout(500);
  };
  const login = async (email, pass) => {
    await go('/login', 1200);
    await page.fill('#login-email', email);
    await page.fill('#login-password', pass);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1600);
  };

  // ---------- public pages ----------
  await go('/');
  await setTheme('light');
  await shot('01-landing-light.png', 'Landing (light)');

  await setTheme('dark');
  await shot('02-landing-dark.png', 'Landing (dark)');

  await setTheme('light');
  await go('/publications');
  await shot('03-showcase-light.png', 'Public showcase (light)');

  await setTheme('dark');
  await shot('04-showcase-dark.png', 'Public showcase (dark)');
  await setTheme('light');

  // Enquiry modal on the showcase
  try {
    const enquire = page.locator('.innovation-card__enquire').first();
    await enquire.click();
    await page.waitForTimeout(900);
    await shot('05-enquiry-modal.png', 'Industry enquiry modal');
    const submit = page.locator('.modal button[type="submit"], form button[type="submit"]').first();
    if (await submit.count()) {
      await submit.click();
      await page.waitForTimeout(1400);
      await shot('06-enquiry-success.png', 'Enquiry sent (success state)');
    } else {
      ok('Enquiry sent (success state)', false, 'no submit button found');
    }
    const close = page.locator('button:has-text("Close"), .modal__close').first();
    if (await close.count()) await close.click().catch(() => {});
  } catch (e) {
    ok('Industry enquiry modal', false, e.message.slice(0, 120));
  }

  await go('/login');
  await shot('07-login.png', 'Login');

  await go('/register');
  await shot('08-register.png', 'Self-registration');

  // ---------- mobile ----------
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await mobile.newPage();
  await m.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await m.waitForTimeout(1500);
  await m.screenshot({ path: `${OUT}/09-landing-mobile.png` });
  ok('Landing (mobile 390px)', true, '09-landing-mobile.png');
  await m.goto(`${BASE}/publications`, { waitUntil: 'networkidle' });
  await m.waitForTimeout(1500);
  await m.screenshot({ path: `${OUT}/10-showcase-mobile.png` });
  ok('Showcase (mobile 390px)', true, '10-showcase-mobile.png');
  await mobile.close();

  // ---------- superadmin ----------
  await login('admin@nbte.gov.ng', 'admin123');
  await go('/dashboard', 1800);
  await shot('11-dashboard-admin.png', 'Superadmin dashboard');

  await go('/projects');
  await shot('12-projects-list.png', 'Projects list');

  await go('/projects/proj-001');
  await shot('13-project-detail.png', 'Project detail + activity trail');

  await go('/projects/submit', 1800);
  await shot('14-wizard-step1.png', 'Submission wizard (39 questions, step 1)');
  // Step through to show a later step
  try {
    const next = page.locator('button:has-text("Next"), button:has-text("Continue")').first();
    if (await next.count()) {
      await next.click();
      await page.waitForTimeout(900);
      await shot('15-wizard-step2.png', 'Submission wizard (step 2)');
    }
  } catch { /* optional */ }

  await go('/assignments');
  await shot('16-assignment-queue.png', 'Assignment queue (desk officer)');

  await go('/institutions');
  await shot('17-institutions.png', 'Institution management');

  await go('/notifications');
  await shot('18-notifications.png', 'Notifications');

  await go('/rules');
  await shot('19-rules-engine.png', 'Configurable business rules (superadmin)');

  await go('/publications/proj-002', 1800);
  await shot('20-publication-gate.png', 'Publication gate (six-point check)');

  // ---------- reviewer ----------
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  // log out first if a session persists
  await page.evaluate(() => localStorage.clear());
  await login('review@nbte.gov.ng', 'review123');
  await go('/reviews');
  await shot('21-review-queue.png', 'Review queue (reviewer)');
  try {
    const first = page.locator('a[href*="/reviews/"], .table-row a, tbody a').first();
    if (await first.count()) {
      await first.click();
      await page.waitForTimeout(1500);
      await shot('22-review-form.png', 'Review form (checklist + scoring)');
    }
  } catch { /* optional */ }

  // ---------- IR officer: enquiry inbox ----------
  await page.evaluate(() => localStorage.clear());
  await login('ir@nbte.gov.ng', 'ir123');
  await go('/enquiries');
  await shot('23-enquiry-inbox.png', 'Enquiry inbox + routing (IR officer)');

  // ---------- guide me ----------
  await page.evaluate(() => localStorage.clear());
  await login('admin@nbte.gov.ng', 'admin123');
  await go('/dashboard', 1500);
  try {
    const dock = page.locator('.guide-dock, [data-tour="guide-dock"], .guide-me-dock').first();
    if (await dock.count()) {
      await dock.hover();
      await page.waitForTimeout(700);
      await dock.click();
      await page.waitForTimeout(1000);
      await shot('24-guide-me.png', 'Guide me (contextual help)');
    } else {
      ok('Guide me (contextual help)', false, 'dock not found');
    }
  } catch (e) {
    ok('Guide me (contextual help)', false, e.message.slice(0, 100));
  }

  await browser.close();
  console.log('\n' + JSON.stringify({ shots, errors: errors.slice(0, 10) }, null, 2));
  process.exit(shots.filter((s) => !s.pass).length === 0 ? 0 : 1);
};

run().catch((e) => {
  console.error('SCREENSHOT SCRIPT ERROR', e);
  process.exit(2);
});
