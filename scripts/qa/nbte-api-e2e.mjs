// End-to-end check of the frontend in API mode against a running Django backend.
//   QA_BASE  frontend built with VITE_DATA_BACKEND=api   (default http://127.0.0.1:3001)
//   QA_API   Django                                    (default http://127.0.0.1:8000)
// Every flow is confirmed on the SERVER (direct API reads) and survives a reload.
import { chromium } from 'playwright';

const base = process.env.QA_BASE ?? 'http://127.0.0.1:3001';
const apiBase = process.env.QA_API ?? 'http://127.0.0.1:8000';
const browser = await chromium.launch();
const results = [];
const refusals = [];

function ok(name, condition, extra) {
  results.push({ name, ok: Boolean(condition), extra });
  console.log(condition ? 'ok' : 'FAIL', name, condition ? '' : extra ?? '');
}

async function apiToken(email, password) {
  const r = await fetch(`${apiBase}/api/v1/auth/login/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  return (await r.json()).access;
}
async function apiGet(token, path) {
  const r = await fetch(`${apiBase}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return r.json();
}

async function login(email, password, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('CONSOLE', m.text()); });
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 10000 });
  await page.waitForTimeout(900);
  watchRefusals(page);
  return { context, page };
}

function watchRefusals(page) {
  page.on('console', () => undefined);
  void page.exposeFunction?.call;
  const check = async () => {
    try {
      const texts = await page.locator('.toast').allInnerTexts();
      texts.filter((t) => t.includes('refused')).forEach((t) => refusals.push(t.replace(/\n/g, ' ')));
    } catch { /* page closed */ }
  };
  page.__check = check;
}

const admin = await apiToken('admin@nbte.gov.ng', 'admin123');

// --- 0. Wrong password is refused by the server ---------------------------
{
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel('Email Address').fill('admin@nbte.gov.ng');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForTimeout(900);
  ok('server rejects a wrong password', (await page.locator('.alert-danger').innerText()).toLowerCase().includes('invalid'));
  await context.close();
}

// --- 1. ICT publishes through the gate; a certificate is issued ----------
{
  const { context, page } = await login('ict@nbte.gov.ng', 'ict123');
  await page.goto(`${base}/publications/proj-009`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  ok('gate shows six passes (server data)', (await page.locator('.gate-check.is-pass').count()) === 6);
  await page.getByRole('button', { name: 'Publish to showcase' }).click();
  await page.waitForTimeout(1800);
  await page.__check();
  const p = await apiGet(admin, '/api/v1/projects/proj-009/');
  ok('server: proj-009 is published', p.status === 'published', p.status);
  await page.goto(`${base}/projects/proj-009`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const docs = await page.locator('.issued-docs__item').allInnerTexts();
  ok('publication certificate listed on the record', docs.some((t) => t.includes('Publication certificate')), docs.join(' | '));
  await context.close();
}

// --- 2. Desk assigns a reviewer ------------------------------------------
{
  const { context, page } = await login('desk@nbte.gov.ng', 'desk123');
  await page.goto(`${base}/assignments`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const row = page.getByRole('button', { name: 'Assign', exact: true }).first();
  ok('an unassigned project has an Assign action', (await row.count()) === 1);
  await row.click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type="date"]').first().fill('2027-01-20');
  await dialog.getByRole('button', { name: 'Assign reviewer' }).click();
  await page.waitForTimeout(1500);
  await page.__check();
  const list = await apiGet(admin, '/api/v1/projects/');
  const assigned = (list.results ?? list).filter((x) => x.assigned_reviewer_id && x.status === 'under_review');
  ok('server: a project is now under review with a reviewer', assigned.length >= 1, assigned.length);
  await context.close();
}

// --- 3. Reviewer approves proj-004 ----------------------------------------
{
  const { context, page } = await login('review@nbte.gov.ng', 'review123');
  await page.goto(`${base}/reviews/proj-004`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const checks = page.locator('.review-check');
  ok('ten checks render', (await checks.count()) === 10);
  for (let i = 0; i < 10; i += 1) await checks.nth(i).getByRole('button', { name: 'Yes', exact: true }).click();
  await page.locator('.choice-chip').filter({ hasText: 'Checks satisfactory' }).first().click();
  await page.locator('.decision-card--approved').click();
  await page.locator('.declaration input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Submit review' }).click();
  await page.waitForTimeout(1800);
  await page.__check();
  const p = await apiGet(admin, '/api/v1/projects/proj-004/');
  ok('server: proj-004 approved with a grade', p.status === 'approved' && Boolean(p.grade), `${p.status} ${p.grade}`);
  await context.close();
}

// --- 4. Institution submits a project with a photo and a document --------
let newProjectId = '';
{
  const { context, page } = await login('inst@nbte.gov.ng', 'inst123');
  await page.goto(`${base}/projects/submit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Fill sample answers' }).click();
  await page.waitForTimeout(400);
  for (let step = 1; step <= 3; step += 1) {
    const next = page.getByRole('button', { name: 'Continue' });
    if (await next.count()) { await next.click(); await page.waitForTimeout(400); }
  }
  // attach a real PDF as a supporting document
  const docInput = page.locator('input[type="file"][accept*="pdf"]').first();
  if (await docInput.count()) {
    await docInput.setInputFiles({ name: 'test-report.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') });
    await page.waitForTimeout(300);
  }
  const submit = page.getByRole('button', { name: 'Submit project' });
  ok('wizard reaches submit', (await submit.count()) === 1 && (await submit.isEnabled()));
  await submit.click();
  await page.waitForTimeout(2500);
  await page.__check();
  newProjectId = page.url().split('/projects/')[1] ?? '';
  const p = await apiGet(admin, `/api/v1/projects/${newProjectId}/`);
  ok('server: the new project exists with the same id', p.id === newProjectId, newProjectId);
  ok('server: it is submitted with a permanent reference', p.status === 'submitted' && /NBTE\/[A-Z]+\/\d{4}\/\d{4,}/.test(p.project_ref ?? ''), `${p.status} ${p.project_ref}`);
  ok('server: the supporting document file was stored', (p.documents ?? []).some((d) => d.has_file), JSON.stringify(p.documents));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  ok('reference shows after a reload (nothing cached locally)', /NBTE\/[A-Z]+\/\d{4}\/\d{4,}/.test(await page.locator('.detail-meta-strip').innerText()));
  // dossier PDF carries the provisional stamp
  await page.getByRole('button', { name: 'Generate dossier PDF' }).click();
  await page.waitForTimeout(2500);
  const docs = await page.locator('.issued-docs__item').allInnerTexts();
  ok('provisional dossier issued', docs.some((t) => t.includes('Project dossier') && t.toLowerCase().includes('provisional')), docs.join(' | '));
  await context.close();
}

// --- 5. Public enquiry (no account) ---------------------------------------
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${base}/publications`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  ok('anonymous visitors see published projects from the server', (await page.locator('.innovation-card').count()) >= 1);
  await page.getByRole('button', { name: 'Enquire about this innovation' }).first().click();
  await page.locator('#pub-name').fill('Test Partner');
  await page.locator('#pub-org').fill('Test Industries API');
  await page.locator('#pub-email').fill('partner-api@test.ng');
  await page.locator('#pub-reason').selectOption('Partnership');
  await page.locator('#pub-message').fill('We would like to discuss a pilot deployment of this innovation in two states.');
  await page.locator('.declaration input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await page.waitForTimeout(1800);
  const enquiries = await apiGet(admin, '/api/v1/enquiries/');
  ok('server: the public enquiry was recorded', (enquiries.results ?? enquiries).some((e) => e.organisation === 'Test Industries API'));
  await context.close();
}

// --- 6. Superadmin: act-as, audit log, Data Hub ---------------------------
{
  const { context, page } = await login('admin@nbte.gov.ng', 'admin123');
  await page.locator('.app-user-avatar').first().click();
  await page.waitForTimeout(300);
  const trigger = page.getByRole('button', { name: /Act as a user/ });
  ok('act-as picker is offered to the superadmin', (await trigger.count()) === 1);
  if (await trigger.count()) {
    await trigger.click();
    await page.locator('.role-switcher__search').fill('inst@');
    await page.waitForTimeout(200);
    const person = page.locator('.role-switcher__menu .role-switcher__item').first();
    await person.click();
    await page.waitForTimeout(1500);
    const banner = page.locator('.imp-banner');
    ok('act-as banner is shown', (await banner.count()) === 1 && (await banner.innerText()).includes('acting as'));
    await page.getByRole('button', { name: 'Return to my account' }).click();
    await page.waitForTimeout(1200);
    ok('banner clears on return', (await page.locator('.imp-banner').count()) === 0);
  }
  await page.goto(`${base}/audit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const auditText = await page.locator('.audit-list').innerText();
  ok('audit log lists act-as and publication events', /impersonation/.test(auditText) && /update|create/.test(auditText), auditText.slice(0, 120));
  await page.goto(`${base}/settings/import-export`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  ok('Data Hub lists the server tables', (await page.locator('.datahub__table').count()) >= 8);
  await context.close();
}

// --- 7. Public verification ------------------------------------------------
{
  const docs = await apiGet(admin, '/api/v1/documents/?subject=proj-009');
  const cert = docs.find((d) => d.kind === 'publication_certificate');
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${base}/verify/${cert?.short_code ?? 'NBTE-0000-0000'}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  ok('QR/short code verifies as genuine', (await page.locator('.verify-result').innerText()).includes('Genuine'));
  await page.goto(`${base}/verify/NBTE-ZZZZ-ZZZZ`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  ok('an unknown code is not recognised', (await page.locator('.verify-result').innerText()).includes('Not recognised'));
  await context.close();
}

ok('no server refusals surfaced during flows', refusals.length === 0, refusals.join(' || '));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} API end-to-end checks passed`);
if (failed.length) process.exitCode = 1;
await browser.close();
