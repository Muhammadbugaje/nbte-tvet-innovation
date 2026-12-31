// API-mode sync rules (run: npx tsx scripts/test-apisync.ts)
//  1. No re-hydrate runs while a server action is still queued or in flight.
//  2. A bootstrap that was already in flight when a new action started is
//     discarded (it predates that action), so the screen never jumps back.
import { bindStore, hydrate, mutate } from '../src/data/apiSync';

type Deferred = { promise: Promise<Response>; resolve: (r: Response) => void };
const defer = (): Deferred => {
  let resolve!: (r: Response) => void;
  const promise = new Promise<Response>((r) => (resolve = r));
  return { promise, resolve };
};
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const state = (tag: string) => ({ version: 10, tag, institutions: [], projects: [], users: [], reviews: [], enquiries: [], notifications: [], activity: [], requestTypes: [], categories: [], rules: [], permissions: {}, settings: {} });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let bootstraps = 0;
let pendingMutations = 0;
let bootstrapDuringMutation = 0;
let nextBootstrap: Deferred | null = null;
const mutationGates: Deferred[] = [];

(globalThis as any).fetch = (url: string, init?: RequestInit) => {
  if (String(url).endsWith('/api/v1/bootstrap/')) {
    bootstraps += 1;
    if (pendingMutations > 0) bootstrapDuringMutation += 1;
    if (nextBootstrap) { const d = nextBootstrap; nextBootstrap = null; return d.promise; }
    return Promise.resolve(json(state(`b${bootstraps}`)));
  }
  pendingMutations += 1;
  const gate = defer();
  mutationGates.push(gate);
  return gate.promise.then((r) => { pendingMutations -= 1; return r; });
};

const applied: string[] = [];
bindStore((s: any) => applied.push(s.tag));

let failed = 0;
const check = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? '  ✓' : '  ✗'} ${name}${cond ? '' : ` ${extra}`}`);
  if (!cond) failed += 1;
};

// --- 1: two queued actions, the second slow ---------------------------------
{
  const a = mutate('POST', '/api/v1/x/a/');
  const b = mutate('POST', '/api/v1/x/b/');
  await sleep(5);
  mutationGates[0].resolve(json({ ok: true }));
  await a;
  await sleep(300); // longer than the hydrate debounce, while b is in flight
  check('no bootstrap while an action is still in flight', bootstrapDuringMutation === 0, `count=${bootstrapDuringMutation}`);
  mutationGates[1].resolve(json({ ok: true }));
  await b;
  await sleep(300);
  check('one bootstrap after the queue drains', bootstraps === 1, `bootstraps=${bootstraps}`);
}

// --- 2: a stale bootstrap lands after a new action started ------------------
{
  const before = applied.length;
  const stale = defer();
  nextBootstrap = stale;
  const h = hydrate(); // request goes out now…
  await sleep(5);
  const c = mutate('POST', '/api/v1/x/c/'); // …then the user acts
  await sleep(5);
  stale.resolve(json(state('stale'))); // the old snapshot answers while c is in flight
  await h;
  check('a bootstrap older than an in-flight action is discarded', !applied.slice(before).includes('stale'), applied.join(','));
  mutationGates[mutationGates.length - 1].resolve(json({ ok: true }));
  await c;
  await sleep(300);
  const last = applied[applied.length - 1];
  check('a fresh bootstrap is applied once the action lands', applied.length > before && last !== 'stale', applied.join(','));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
