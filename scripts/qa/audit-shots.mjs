// UI audit screenshots (local API build + local backend only).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

const base = process.env.QA_BASE ?? 'http://127.0.0.1:3011';
const out = process.env.QA_OUT ?? join(os.homedir(), 'Downloads', 'nbte-tvet-screenshots', 'audit');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const shot = async (page, name, full = false) => { await page.waitForTimeout(700); await page.screenshot({ path: join(out, `${name}.png`), fullPage: full }); };

async function ctx(viewport, theme) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  return { context, page, theme };
}
async function setTheme(page, theme) {
  const cur = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  if (cur !== theme) { await page.locator('.theme-toggle').first().click(); await page.waitForTimeout(1300); }
}
async function login(page) {
  await page.goto(`${base}/login`);
  await page.getByLabel('Email Address').fill('admin@nbte.gov.ng');
  await page.getByLabel('Password').fill('admin123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
  await page.waitForTimeout(1000);
}

const only = process.env.ONLY ?? 'all';
for (const [vpName, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  if (only !== 'all' && only !== vpName) continue;
  // Landing: hero + pathway frames
  {
    const { context, page } = await ctx(viewport);
    await page.goto(base + '/');
    await page.waitForTimeout(1600);
    await shot(page, `${vpName}-landing-hero`);
    const top = await page.evaluate(() => document.querySelector('.pathway')?.getBoundingClientRect().top + window.scrollY);
    const h = await page.evaluate(() => document.querySelector('.pathway')?.offsetHeight ?? 0);
    for (const f of [0.05, 0.35, 0.6, 0.9]) {
      await page.evaluate((y) => window.scrollTo(0, y), top + (h - viewport.height) * f);
      await page.waitForTimeout(1500);
      await shot(page, `${vpName}-landing-pathway-${Math.round(f * 100)}`);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.75));
    await page.waitForTimeout(1200);
    await shot(page, `${vpName}-landing-lower`);
    await context.close();
  }
  for (const theme of ['light', 'dark']) {
    const { context, page } = await ctx(viewport);
    await login(page);
    await setTheme(page, theme);
    await page.goto(base + '/users');
    await page.waitForSelector('.dtable tbody tr', { timeout: 30000 });
    await page.locator('.dtable tbody tr').nth(1).locator('input[type=checkbox]').check();
    await shot(page, `${vpName}-${theme}-users`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Add person' }).click();
    await page.waitForSelector('#person-form');
    await shot(page, `${vpName}-${theme}-add-person`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator('.dtable tbody tr').nth(1).locator('.who').click();
    await page.getByRole('tab', { name: 'Security' }).click();
    await page.getByRole('button', { name: 'Generate password' }).click();
    await page.waitForTimeout(700);
    await shot(page, `${vpName}-${theme}-confirm`);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.keyboard.press('Escape');
    await page.goto(base + '/audit');
    await page.waitForTimeout(2000);
    await shot(page, `${vpName}-${theme}-audit`);
    await page.goto(base + '/settings/import-export');
    await page.waitForSelector('.dh-card', { timeout: 30000 });
    await page.locator('.dh-card').first().click();
    await shot(page, `${vpName}-${theme}-datahub`);
    await page.goto(base + '/settings');
    await page.waitForTimeout(2000);
    await shot(page, `${vpName}-${theme}-settings`, true);
    await page.goto(base + '/dashboard');
    await page.waitForTimeout(1500);
    await shot(page, `${vpName}-${theme}-dashboard`);
    await context.close();
  }
}
await browser.close();
console.log('done; page errors:', errors.length);
errors.slice(0, 6).forEach((e) => console.log('ERR', e.slice(0, 220)));
