// Broad UI audit: every main page, per role, light+dark, desktop+phone.
// Local API build + local backend only. Reports console errors, page errors,
// horizontal overflow, failed API calls, and saves screenshots.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

const base = process.env.QA_BASE ?? 'http://127.0.0.1:3011';
const out = process.env.QA_OUT ?? join(os.homedir(), 'Downloads', 'nbte-tvet-screenshots', 'audit-pages');
mkdirSync(out, { recursive: true });
const ROLES = {
  admin: { email: 'admin@nbte.gov.ng', pw: 'admin123', pages: ['/dashboard', '/projects', '/projects/proj-001', '/reviews', '/assignments', '/enquiries', '/institutions', '/notifications', '/industry-partners', '/permissions', '/categories', '/rules', '/account', '/settings', '/publications'] },
  inst: { email: 'inst@nbte.gov.ng', pw: 'inst123', pages: ['/dashboard', '/projects', '/projects/submit', '/enquiries', '/account'] },
};
const PUBLIC = ['/', '/login', '/register', '/guides', '/publications', '/verify', '/forgot-password'];
const issues = [];
const browser = await chromium.launch();

async function audit(page, tag, path) {
  const errs = [];
  const onErr = (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); };
  const onPage = (e) => errs.push('PAGEERROR ' + String(e).slice(0, 160));
  const onResp = (r) => { if (r.url().includes('/api/') && r.status() >= 500) errs.push(`API ${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, '')}`); };
  page.on('console', onErr); page.on('pageerror', onPage); page.on('response', onResp);
  await page.goto(base + path, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(900);
  const overflow = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const bad = [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      return r.width > 0 && r.right > W + 2 && cs.position !== 'fixed' && !e.closest('.table-wrap, .pathway, [class*=scroll], .segmented, .landing-hero__aurora, .dtable, table');
    }).slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}→${Math.round(e.getBoundingClientRect().right)}`);
    return { sw: document.documentElement.scrollWidth, W, bad };
  });
  if (overflow.sw > overflow.W + 2 || overflow.bad.length) errs.push(`OVERFLOW doc=${overflow.sw}/${overflow.W} ${overflow.bad.join(' ')}`);
  const name = `${tag}${path.replace(/\//g, '_') || '_home'}`;
  await page.screenshot({ path: join(out, name + '.png') });
  page.off('console', onErr); page.off('pageerror', onPage); page.off('response', onResp);
  errs.forEach((e) => issues.push(`${name}: ${e}`));
}

for (const [vp, viewport] of [['d', { width: 1440, height: 900 }], ['p', { width: 390, height: 844 }]]) {
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, colorScheme: theme });
    const page = await ctx.newPage();
    for (const path of PUBLIC) await audit(page, `${vp}-${theme}-pub`, path);
    for (const [role, r] of Object.entries(ROLES)) {
      await page.goto(base + '/login');
      await page.getByLabel('Email Address').fill(r.email); await page.getByLabel('Password').fill(r.pw);
      await page.getByRole('button', { name: 'Sign In' }).click();
      try { await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 }); }
      catch (e) { await page.screenshot({ path: join(out, `LOGIN-FAIL-${vp}-${theme}-${role}.png`) }); console.log('login failed', vp, theme, role, await page.locator('.alert, [role=alert], .field-error').allTextContents()); continue; }
      const cur = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      if (cur !== theme) { await page.locator('.theme-toggle').first().click(); await page.waitForTimeout(1300); }
      for (const path of r.pages) await audit(page, `${vp}-${theme}-${role}`, path);
      await ctx.clearCookies(); await page.evaluate(() => localStorage.clear());
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`${issues.length} issues`);
[...new Set(issues)].forEach((i) => console.log(i));
