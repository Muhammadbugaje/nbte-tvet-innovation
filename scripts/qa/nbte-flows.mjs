import { chromium } from 'playwright';

const base = 'http://127.0.0.1:3000';
const browser = await chromium.launch();
const results = [];

function ok(name, condition, extra) {
  results.push({ name, ok: Boolean(condition), extra });
  if (!condition) console.log('FAIL', name, extra ?? '');
  else console.log('ok', name);
}

async function login(email, password) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await page.waitForTimeout(600);
  return { context, page };
}

// --- 1. Publish an approved record through the gate -----------------------
{
  const { context, page } = await login('ict@nbte.gov.ng', 'ict123');
  await page.goto(`${base}/publications/proj-009`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  ok('gate-ready record shows six passes', (await page.locator('.gate-check.is-pass').count()) === 6);
  const publish = page.getByRole('button', { name: 'Publish to showcase' });
  ok('publish button visible', await publish.count() === 1);
  if (await publish.count()) {
    await publish.click();
    await page.waitForTimeout(700);
    const text = await page.locator('.gate-banner').innerText();
    ok('published banner live', text.includes('All six checks pass'), text.slice(0, 90));
    ok('status now published', (await page.locator('.page-header').innerText()).toLowerCase().includes('published'));
  }
  await page.goto(`${base}/publications`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const cards = await page.locator('.innovation-card').count();
  ok('public showcase gains the published record', cards >= 5, `cards=${cards}`);
  const hasCassava = (await page.locator('.innovation-card').allInnerTexts()).some((text) => text.includes('Cassava Waste Biogas'));
  ok('new record appears on the public card grid', hasCassava);
  await context.close();
}

// --- 2. Assign a submitted project and complete a review ------------------
{
  const { context, page } = await login('desk@nbte.gov.ng', 'desk123');
  await page.goto(`${base}/assignments`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const before = await page.locator('.stat-strip__item').first().innerText();
  const assign = page.getByRole('button', { name: 'Assign', exact: true }).first();
  ok('unassigned project has an Assign action', await assign.count() === 1);
  if (await assign.count()) {
    await assign.click();
    await page.waitForTimeout(400);
    const dialog = page.getByRole('dialog');
    ok('assignment modal opens', await dialog.count() === 1);
    const reviewer = dialog.locator('select').first();
    ok('reviewer choices available', (await reviewer.locator('option').count()) >= 2);
    const due = dialog.locator('input[type="date"]').first();
    await due.fill('2026-12-20');
    await dialog.getByRole('button', { name: 'Assign reviewer' }).click();
    await page.waitForTimeout(700);
    const after = await page.locator('.stat-strip__item').first().innerText();
    ok('unassigned count drops after assignment', before !== after, `${before.replace(/\n/g, ' ')} -> ${after.replace(/\n/g, ' ')}`);
  }
  await context.close();
}

// --- 3. Reviewer records an approval -------------------------------------
{
  const { context, page } = await login('review@nbte.gov.ng', 'review123');
  await page.goto(`${base}/reviews/proj-004`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  const checks = page.locator('.review-check');
  ok('ten checks render', (await checks.count()) === 10);
  for (let i = 0; i < 10; i += 1) {
    await checks.nth(i).getByRole('button', { name: 'Yes', exact: true }).click();
  }
  await page.locator('.choice-chip').filter({ hasText: 'Checks satisfactory' }).first().click();
  await page.locator('.decision-card--approved').click();
  await page.locator('.declaration input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Submit review' }).click();
  await page.waitForTimeout(900);
  const url = page.url();
  ok('review submits and returns to the project', url.includes('/projects/proj-004'), url);
  const heading = await page.locator('.page-hero').innerText();
  ok('project is now approved', heading.toLowerCase().includes('approved'), heading.slice(0, 80));
  await context.close();
}

// --- 4. Institution completes the 39-question submission -----------------
{
  const { context, page } = await login('inst@nbte.gov.ng', 'inst123');
  await page.goto(`${base}/projects/submit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Fill sample answers' }).click();
  await page.waitForTimeout(500);
  for (let step = 1; step <= 3; step += 1) {
    const next = page.getByRole('button', { name: 'Continue' });
    if (await next.count()) {
      await next.click();
      await page.waitForTimeout(500);
    }
  }
  const submit = page.getByRole('button', { name: 'Submit project' });
  ok('wizard reaches the final step', await submit.count() === 1);
  ok('sample answers make the project submittable', await submit.isEnabled());
  if (await submit.isEnabled()) {
    await submit.click();
    await page.waitForTimeout(900);
    ok('submission reaches the project record', page.url().includes('/projects/'), page.url());
    const text = await page.locator('.detail-meta-strip').innerText();
    ok('a permanent reference is generated', /NBTE\/[A-Z]+\/\d{4}\/\d{4,}/.test(text), text.replace(/\n/g, ' ').slice(0, 80));
  }
  await context.close();
}

// --- 5. Public enquiry with consent --------------------------------------
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${base}/publications`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const enquire = page.getByRole('button', { name: 'Enquire about this innovation' }).first();
  await enquire.click();
  await page.waitForTimeout(400);
  await page.locator('#pub-name').fill('Test Partner');
  await page.locator('#pub-org').fill('Test Industries');
  await page.locator('#pub-email').fill('partner@test.ng');
  await page.locator('#pub-reason').selectOption('Partnership');
  await page.locator('#pub-message').fill('We would like to discuss a pilot deployment of this innovation in two states.');
  await page.locator('.declaration input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await page.waitForTimeout(700);
  const success = await page.locator('.enquiry-success').innerText();
  ok('public enquiry returns a reference', /ENQ-\d{4}-\d{4}/.test(success), success.replace(/\n/g, ' ').slice(0, 100));
  await context.close();
}

// --- summary --------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} flow checks passed`);
if (failed.length) {
  console.log(JSON.stringify(failed, null, 2));
  process.exitCode = 1;
}
await browser.close();
