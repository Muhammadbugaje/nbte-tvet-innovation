// Capture the one screenshot the main pass missed: the review form.
import { chromium } from 'playwright';

const BASE = process.env.QA_BASE ?? 'http://127.0.0.1:3010';
const OUT = 'docs/screenshots';

const run = async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.fill('#login-email', 'review@nbte.gov.ng');
  await page.fill('#login-password', 'review123');
  await page.click('button[type="submit"]');
  await page.waitForTimeout(1600);

  await page.goto(`${BASE}/reviews`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1400);

  const start = page.locator('button:has-text("Start review"), button:has-text("Open review"), button:has-text("Review")').first();
  if (!(await start.count())) {
    console.log('MISS no start-review button; page text:', (await page.locator('main, body').first().innerText()).slice(0, 400));
    await browser.close();
    process.exit(1);
  }
  await start.click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/22-review-form.png` });
  console.log('SHOT 22-review-form.png —', page.url());
  console.log('errors:', errors.length);
  await browser.close();
  process.exit(0);
};

run().catch((e) => {
  console.error('ERROR', e.message);
  process.exit(2);
});
