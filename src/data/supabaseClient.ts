// ============================================================================
// Minimal Supabase (PostgREST) client — no SDK dependency.
//
// Talks to `${VITE_SUPABASE_URL}/rest/v1/*` with the anon key. Only the four
// operations the sync layer needs are implemented: select, upsert, delete,
// and a single-row select.
// ============================================================================

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: baseHeaders((init.headers as Record<string, string>) ?? {}),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Supabase ${res.status} on ${path}: ${body.slice(0, 300)}`);
  }
  return res;
}

/** Fetch every row of a table (ordered by created_at then id when present). */
export async function selectAll(table: string, ordered = true): Promise<Record<string, unknown>[]> {
  const order = ordered ? '?order=created_at.asc,id.asc' : '';
  const res = await call(`${table}${order}`);
  return (await res.json()) as Record<string, unknown>[];
}

/** Fetch a single row (used for the settings singleton). */
export async function selectLimit(
  table: string,
  limit = 1,
): Promise<Record<string, unknown>[]> {
  const res = await call(`${table}?limit=${limit}`);
  return (await res.json()) as Record<string, unknown>[];
}

/** Insert or update rows by primary key (merge-duplicates). */
export async function upsertRows(
  table: string,
  rows: Record<string, unknown>[],
): Promise<void> {
  if (rows.length === 0) return;
  await call(table, {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  });
}

/** Delete rows by id. */
export async function deleteRows(table: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const list = ids.map((id) => `"${id.replace(/"/g, '')}"`).join(',');
  await call(`${table}?id=in.(${list})`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
}

/** Read a key/value row from app_meta (sync bookkeeping). */
export async function selectMeta(key: string): Promise<string | null> {
  const res = await call(`app_meta?key=eq.${encodeURIComponent(key)}&select=value`);
  const rows = (await res.json()) as Array<{ value: string | null }>;
  return rows[0]?.value ?? null;
}
