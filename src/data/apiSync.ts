// ============================================================================
// API sync — the Django backend is the source of truth (VITE_DATA_BACKEND=api).
//
//   hydrate()          GET /api/v1/bootstrap/ → replaces the whole store with the
//                      role-scoped state the server allows this user to see.
//   mutate(...)        sends one workflow action. Calls run one at a time, in
//                      order. After each, the store re-hydrates (debounced), so
//                      the server's answer — refs, versions, notifications —
//                      always wins over the optimistic local change. A refused
//                      action shows the server's reason and rolls back.
//
// Only type imports from the store: no runtime import cycle.
// ============================================================================

import type { PortalState, ProjectRecord } from '../store/portalStore';
import { toast } from '../store/toastStore';
import { ApiError, apiUrl, request } from './apiClient';

type Replace = (next: PortalState) => void;

let replaceState: Replace | null = null;
let hydrated = false;
let hydrateTimer: ReturnType<typeof setTimeout> | null = null;
let queue: Promise<unknown> = Promise.resolve();
/** Actions queued or in flight. Hydrating meanwhile would show a half-applied state. */
let pending = 0;
/** Bumped whenever an action is queued: a snapshot taken before it is out of date. */
let epoch = 0;
const readyListeners = new Set<() => void>();

export function bindStore(fn: Replace) {
  replaceState = fn;
}

export function isHydrated() {
  return hydrated;
}

export function onHydrated(listener: () => void) {
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

function normalise(state: PortalState): PortalState {
  return {
    ...state,
    projects: state.projects.map((p: ProjectRecord) => ({
      ...p,
      photo_url: apiUrl(p.photo_url ?? ''),
      documents: p.documents ?? [],
      answers: p.answers ?? {},
      declarations: p.declarations ?? [],
    })),
  };
}

export async function hydrate(): Promise<boolean> {
  const startedAt = epoch;
  try {
    const state = await request<PortalState>('/api/v1/bootstrap/');
    if (startedAt !== epoch || pending > 0) {
      // An action started after this snapshot was requested; the hydrate that
      // follows that action will bring the up-to-date state.
      return true;
    }
    replaceState?.(normalise(state));
    if (!hydrated) {
      hydrated = true;
      console.info(
        `[NBTE] API backend connected — ${state.projects.length} projects, ${state.institutions.length} institutions visible.`,
      );
    }
    readyListeners.forEach((l) => l());
    return true;
  } catch (err) {
    if (!hydrated) {
      toast.error('Cannot reach the NBTE server', err instanceof Error ? err.message : 'Please try again shortly.');
    }
    return false;
  }
}

export function scheduleHydrate(delay = 120) {
  if (hydrateTimer) clearTimeout(hydrateTimer);
  hydrateTimer = setTimeout(() => {
    hydrateTimer = null;
    // Still busy: the last action to finish schedules the hydrate.
    if (pending === 0) void hydrate();
  }, delay);
}

/** Run any server task in the same ordered queue as mutations. */
export function enqueue<T>(task: () => Promise<T>, opts: { quiet?: boolean } = {}): Promise<T> {
  pending += 1;
  epoch += 1;
  const run = queue.then(async () => {
    try {
      return await task();
    } catch (err) {
      if (!opts.quiet) {
        const message = err instanceof ApiError ? err.message : 'The change could not be saved.';
        toast.error('The server refused this change', message);
      }
      throw err;
    } finally {
      pending -= 1;
      if (pending === 0) scheduleHydrate();
    }
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Queue one server action; resolves with the server's JSON. Re-hydrates afterwards. */
export function mutate<T = unknown>(method: string, path: string, body?: unknown, opts: { quiet?: boolean } = {}): Promise<T> {
  return enqueue(() => request<T>(path, { method, body }), opts);
}

/** Fire-and-forget form of mutate for optimistic store actions. */
export function remote(method: string, path: string, body?: unknown) {
  void mutate(method, path, body).catch(() => undefined);
}
