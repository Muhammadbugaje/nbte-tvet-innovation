// Runtime API address (run: npx tsx scripts/test-runtime-config.ts)
// /app-config.json lets a deployed frontend point at another backend without a
// rebuild. Only a clean https origin (or http on localhost) is accepted.
import { getApiUrl, loadRuntimeConfig, safeApiUrl } from '../src/data/runtimeConfig';

let failed = 0;
const check = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`);
  if (!cond) failed += 1;
};

// safeApiUrl
check('https origin kept, trailing slash dropped', safeApiUrl('https://api.nbte.gov.ng/') === 'https://api.nbte.gov.ng');
check('https with port kept', safeApiUrl('https://portal.nbte.gov.ng:8443') === 'https://portal.nbte.gov.ng:8443');
check('path prefix kept', safeApiUrl('https://nbte.gov.ng/innovation-api') === 'https://nbte.gov.ng/innovation-api');
check('http on localhost allowed', safeApiUrl('http://127.0.0.1:8010') === 'http://127.0.0.1:8010');
check('plain http refused', safeApiUrl('http://api.nbte.gov.ng') === null);
check('credentials refused', safeApiUrl('https://user:pw@api.nbte.gov.ng') === null);
check('javascript: refused', safeApiUrl('javascript:alert(1)') === null);
check('query string refused', safeApiUrl('https://api.nbte.gov.ng/?x=1') === null);
check('empty refused', safeApiUrl('') === null);
check('non-string refused', safeApiUrl(42 as unknown) === null);

const respond = (body: unknown, status = 200) =>
  ((globalThis as any).fetch = async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

async function main() {
  const built = getApiUrl();
  respond({ apiUrl: 'https://api.company.gov.ng/' });
  await loadRuntimeConfig();
  check('valid apiUrl from app-config.json is used', getApiUrl() === 'https://api.company.gov.ng', getApiUrl());

  respond({ apiUrl: 'http://evil.example.com' });
  await loadRuntimeConfig();
  check('unsafe apiUrl ignored, build value kept', getApiUrl() === built, getApiUrl());

  respond({ apiUrl: '' });
  await loadRuntimeConfig();
  check('empty apiUrl means build value', getApiUrl() === built);

  respond('not json', 200);
  await loadRuntimeConfig();
  check('broken file falls back to build value', getApiUrl() === built);

  respond({}, 404);
  await loadRuntimeConfig();
  check('missing file falls back to build value', getApiUrl() === built);

  (globalThis as any).fetch = () => new Promise(() => {});
  const t0 = Date.now();
  await loadRuntimeConfig(300);
  check('a hanging request never blocks start-up', Date.now() - t0 < 1500 && getApiUrl() === built);

  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
}
main();
