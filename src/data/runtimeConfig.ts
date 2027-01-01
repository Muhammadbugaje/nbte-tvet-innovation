// ============================================================================
// Runtime configuration — which backend this frontend talks to.
//
// The API address is normally fixed at build time (VITE_API_URL). A deployed
// site can override it WITHOUT a rebuild by serving /app-config.json:
//
//     { "apiUrl": "https://innovation-api.nbte.gov.ng" }
//
// Only a clean https origin (optionally with a path prefix) is accepted; http
// is allowed for localhost only. Anything else is ignored and the build value
// stays. Database addresses and secrets never belong here: this file is public.
// ============================================================================

import { API_URL as BUILD_API_URL } from './config';

let current = BUILD_API_URL;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Returns a normalised API origin, or null if the value is not safe to use. */
export function safeApiUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > 300) return null;
  let u: URL;
  try { u = new URL(value); } catch { return null; }
  const local = LOCAL_HOSTS.has(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
  if (u.username || u.password || u.search || u.hash) return null;
  if (!local && !u.hostname.includes('.')) return null;
  return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
}

/** The API origin every request should use. */
export function getApiUrl(): string {
  return current;
}

/** Reads /app-config.json once at start-up. Never throws; never waits long. */
export async function loadRuntimeConfig(timeoutMs = 2500): Promise<void> {
  current = BUILD_API_URL;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = new Promise<null>((resolve) => setTimeout(() => { ctrl?.abort(); resolve(null); }, timeoutMs));
  const request = (async () => {
    try {
      const res = await fetch('/app-config.json', { cache: 'no-store', signal: ctrl?.signal, credentials: 'omit' });
      if (!res.ok) return null;
      return (await res.json()) as { apiUrl?: unknown };
    } catch {
      return null;
    }
  })();
  const cfg = await Promise.race([request, timer]);
  const override = cfg ? safeApiUrl(cfg.apiUrl) : null;
  if (override) current = override;
  else if (cfg && cfg.apiUrl) console.warn('[config] app-config.json apiUrl ignored: it must be an https address.');
}
