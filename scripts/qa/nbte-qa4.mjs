// Comprehensive QA: landing images, guide dock, notifications, 39-question
// section, submit flow, mobile overflow, click-outside close.
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:3002';
const results = [];
const errors = [];
const ok = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function login(page, email, pass) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#login-email', email);
  await page.fill('#login-password', pass);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(1200);
}

const run = async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message.slice(0, 200)}`));

  // ---------- 1. Landing page: 6 projects, 6 distinct images ----------
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const cards = await page.locator('.innovation-card').count();
  ok('Landing shows 6 innovation cards', cards === 6, `found ${cards}`);
  const imgs = await page.locator('.innovation-card__thumb img').evaluateAll((nodes) => nodes.map((n) => n.src));
  const distinct = new Set(imgs).size;
  ok('All 6 card images are distinct', imgs.length === 6 && distinct === 6, `${imgs.length} imgs, ${distinct} distinct`);
  await page.screenshot({ path: 'qa-landing.png', fullPage: true });

  // ---------- 2. Notifications: order + dedicated page + click-outside ----------
  await login(page, 'admin@nbte.gov.ng', 'admin123');
  ok('No blank page after admin login', (await page.locator('.dashboard-page').count()) > 0);
  await page.screenshot({ path: 'qa-dashboard.png' });

  // ---------- 2b. Guide Me: exactly one dock button, opens on click ----------
  const dockBtns = await page.locator('.guide-dock__btn').count();
  const oldLaunchers = await page.locator('.guide-launcher:visible').count();
  ok('Exactly one guide dock button, old launcher hidden', dockBtns === 1 && oldLaunchers === 0, `dock=${dockBtns} old=${oldLaunchers}`);

  // hover expands (width grows)
  const wBefore = (await page.locator('.guide-dock__btn').boundingBox())?.width ?? 0;
  await page.locator('.guide-dock__btn').hover();
  await page.waitForTimeout(700);
  const wAfter = (await page.locator('.guide-dock__btn').boundingBox())?.width ?? 0;
  ok('Guide dock expands on hover', wAfter > wBefore + 40, `${Math.round(wBefore)}px → ${Math.round(wAfter)}px`);

  // click opens the GuideMe picker (tour starts after choosing a guide)
  await page.locator('.guide-dock__btn').click();
  await page.waitForTimeout(700);
  const guideOpen = await page.evaluate(() =>
    Boolean(document.querySelector('.guide-picker, .guide-card, .guide-root')),
  );
  ok('Clicking guide dock opens Guide me', guideOpen);
  await page.screenshot({ path: 'qa-guide.png' });
  // close it with Escape
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  await page.locator('.notification-btn').click();
  await page.waitForTimeout(400);
  const bellVisible = await page.locator('.notification-menu').isVisible();
  ok('Notification bell opens', bellVisible);
  // order: notifications before "Mark all read"
  const order = await page.evaluate(() => {
    const menu = document.querySelector('.notification-menu');
    if (!menu) return null;
    const items = [...menu.querySelectorAll('.notification-item')];
    const actions = [...menu.querySelectorAll('.dropdown-item')];
    if (!items.length || !actions.length) return { items: items.length, actions: actions.length };
    const lastItem = items[items.length - 1];
    const firstAction = actions[0];
    return {
      items: items.length,
      markAll: actions.some((a) => a.textContent.includes('Mark all read')),
      viewAll: actions.some((a) => a.textContent.includes('View all')),
      markAllAfterList: lastItem.compareDocumentPosition(firstAction) & Node.DOCUMENT_POSITION_FOLLOWING ? true : false,
    };
  });
  ok('Bell lists notifications before actions', order?.items >= 0 && order?.markAll && order?.markAllAfterList, JSON.stringify(order));
  ok('Bell has "View all notifications"', Boolean(order?.viewAll));
  await page.screenshot({ path: 'qa-bell.png' });

  // click outside closes bell
  await page.mouse.click(400, 400);
  await page.waitForTimeout(300);
  ok('Clicking outside closes bell', !(await page.locator('.notification-menu').isVisible()));

  // dedicated notifications page
  await page.locator('.notification-btn').click();
  await page.waitForTimeout(300);
  await page.locator('.notification-menu .dropdown-item', { hasText: 'View all notifications' }).click();
  await page.waitForTimeout(900);
  ok('"View all" opens dedicated /notifications page', page.url().includes('/notifications') && (await page.locator('h1', { hasText: 'Notifications' }).count()) > 0, page.url());
  await page.screenshot({ path: 'qa-notifications.png', fullPage: true });

  // user menu click-outside
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await page.locator('.app-user-trigger').click();
  await page.waitForTimeout(300);
  const menuOpen = await page.locator('#user-menu').isVisible();
  await page.mouse.click(400, 500);
  await page.waitForTimeout(300);
  ok('User menu opens then closes on outside click', menuOpen && !(await page.locator('#user-menu').isVisible()));

  // ---------- 4. 39-question section readability ----------
  await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.locator('.table--clickable tbody tr').first().click();
  await page.waitForTimeout(1200);
  const qa = await page.evaluate(() => {
    const section = document.querySelector('.qa-accordion, .qa-section');
    if (!section) return { found: false };
    const sections = document.querySelectorAll('.qa-section').length;
    const nums = document.querySelectorAll('.qa-num, .qa-item__num, .qa-chip').length;
    const cards = document.querySelectorAll('.card-section').length;
    return { found: true, sections, nums, cards };
  });
  ok('39-question section present with grouped sections', qa.found && qa.sections >= 3, JSON.stringify(qa));
  await page.screenshot({ path: 'qa-project-detail.png', fullPage: true });

  // ---------- 5. Submit flow: no blank page after ----------
  const page2 = await ctx.newPage();
  page2.on('pageerror', (e) => errors.push(`[submit pageerror] ${e.message.slice(0, 200)}`));
  await login(page2, 'inst@nbte.gov.ng', 'inst123');
  await page2.goto(`${BASE}/projects/submit`, { waitUntil: 'networkidle' });
  await page2.waitForTimeout(800);
  const submitRendered = await page2.evaluate(() => document.getElementById('root')?.innerHTML.length ?? 0);
  ok('Submit page renders (not blank)', submitRendered > 3000, `root=${submitRendered}`);
  // fill step 1 minimally and advance to check navigation doesn't blank
  const nextBtn = page2.locator('button', { hasText: /Next|Continue|Save & next|to step/i }).first();
  if (await nextBtn.count()) {
    await nextBtn.click().catch(() => {});
    await page2.waitForTimeout(700);
    const afterNav = await page2.evaluate(() => document.getElementById('root')?.innerHTML.length ?? 0);
    ok('No blank page after step navigation', afterNav > 3000, `root=${afterNav}`);
  } else {
    ok('No blank page after step navigation', false, 'next button not found');
  }
  await page2.screenshot({ path: 'qa-submit.png' });

  // ---------- 6. Mobile overflow (375px) ----------
  const mob = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const mp = await mob.newPage();
  mp.on('pageerror', (e) => errors.push(`[mobile pageerror] ${e.message.slice(0, 200)}`));
  const pages = ['/', '/login', '/dashboard'];
  for (const path of pages) {
    await mp.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    await mp.waitForTimeout(800);
    const over = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`Mobile no horizontal overflow: ${path}`, over <= 1, `overflow=${over}px`);
    await mp.screenshot({ path: `qa-mobile-${path === '/' ? 'landing' : path.slice(1)}.png`, fullPage: true });
  }
  // mobile logged-in pages
  await login(mp, 'admin@nbte.gov.ng', 'admin123');
  for (const path of ['/dashboard', '/projects', '/institutions', '/reviews']) {
    await mp.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    await mp.waitForTimeout(700);
    const over = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`Mobile no horizontal overflow: ${path}`, over <= 1, `overflow=${over}px`);
    await mp.screenshot({ path: `qa-mobile-${path.slice(1)}.png`, fullPage: true });
  }

  console.log('\n=== page errors ===');
  console.log(errors.length ? errors.join('\n') : '(none)');
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  await browser.close();
  process.exit(failed.length || errors.length ? 1 : 0);
};

run().catch((e) => { console.error(e); process.exit(1); });
