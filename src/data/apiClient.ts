// ============================================================================
// NBTE API client — JWT session, automatic refresh, one error shape.
//
// Tokens live in localStorage ('nbte-api-session'). A 401 with
// code token_expired triggers one refresh attempt; if that fails the session
// is cleared and listeners are told (the auth store signs the user out).
// Every error becomes an ApiError whose message is the server's plain-English
// sentence, so pages can show it directly in a toast.
// ============================================================================

import { getApiUrl } from './runtimeConfig';

const SESSION_KEY = 'nbte-api-session';

export interface ApiUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  institution_id?: string;
  status?: string;
  organisation?: string;
  phone?: string;
  account_type?: 'organisation' | 'personal';
  avatar_url?: string;
  last_login?: string | null;
  must_change_password?: boolean;
  impersonator?: { id: string; full_name: string; email: string };
}

export interface ActAsSessionInfo {
  id: number;
  mode: 'read' | 'write';
  reason: string;
  minutes: number;
  started_at: string;
  expires_at: string;
}

export interface ApiSession {
  access: string;
  refresh: string;
  user: ApiUser;
  impersonator?: ApiUser | null;
  expires_at?: string;
  session?: ActAsSessionInfo;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, code?: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

let session: ApiSession | null = readSession();
const sessionListeners = new Set<(s: ApiSession | null) => void>();

function readSession(): ApiSession | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as ApiSession) : null;
  } catch {
    return null;
  }
}

export function getSession() {
  return session;
}

export function setSession(next: ApiSession | null) {
  session = next;
  try {
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
  sessionListeners.forEach((l) => l(next));
}

export function onSessionChange(listener: (s: ApiSession | null) => void) {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

/** Absolute URL for a server path; leaves frontend assets (/img/...) alone. */
export function apiUrl(path: string) {
  if (!path) return path;
  if (/^https?:\/\//.test(path) || path.startsWith('data:') || path.startsWith('blob:')) return path;
  if (path.startsWith('/media/') || path.startsWith('/api/')) return `${getApiUrl()}${path}`;
  return path;
}

let refreshing: Promise<boolean> | null = null;

async function refreshTokens(): Promise<boolean> {
  if (!session?.refresh) return false;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${getApiUrl()}/api/v1/auth/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: session?.refresh }),
      });
      if (!res.ok) return false;
      const body = (await res.json()) as ApiSession;
      setSession({ ...session!, access: body.access, refresh: body.refresh, user: { ...session!.user, ...body.user } });
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  form?: FormData;
  auth?: boolean;
  raw?: boolean;
  onProgress?: (fraction: number) => void;
}

async function parseError(res: Response): Promise<ApiError> {
  let body: { error?: string; code?: string; field_errors?: Record<string, string>; detail?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  const message =
    body.error ||
    body.detail ||
    (res.status === 0 ? 'The NBTE server could not be reached.' : `The server answered ${res.status}.`);
  return new ApiError(message, res.status, body.code, body.field_errors ?? {});
}

export async function request<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const doFetch = () => {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.auth !== false && session?.access) headers.Authorization = `Bearer ${session.access}`;
    return fetch(`${getApiUrl()}${path}`, {
      method: opts.method ?? (opts.body !== undefined || opts.form ? 'POST' : 'GET'),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
  };

  let res: Response;
  try {
    res = await doFetch();
  } catch {
    throw new ApiError('The NBTE server could not be reached. Check your connection and try again.', 0);
  }
  if (res.status === 401 && session) {
    const ok = await refreshTokens();
    if (ok) {
      res = await doFetch();
    } else {
      setSession(null);
    }
  }
  if (!res.ok) throw await parseError(res);
  if (opts.raw) return res as unknown as T;
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Multipart upload with progress (XMLHttpRequest — fetch has no upload progress). */
export function upload<T = unknown>(path: string, form: FormData, onProgress?: (f: number) => void, method = 'POST'): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${getApiUrl()}${path}`);
    if (session?.access) xhr.setRequestHeader('Authorization', `Bearer ${session.access}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      let body: any = {};
      try {
        body = JSON.parse(xhr.responseText || '{}');
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else reject(new ApiError(body.error || `Upload failed (${xhr.status}).`, xhr.status, body.code, body.field_errors));
    };
    xhr.onerror = () => reject(new ApiError('The upload could not reach the NBTE server.', 0));
    xhr.send(form);
  });
}

/** Download a file the API streams (documents, exports) and save it with its server name. */
export async function downloadFile(path: string, fallbackName = 'download') {
  const res = await request<Response>(path, { raw: true });
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = match ? decodeURIComponent(match[1]) : fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const api = {
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body: unknown = {}) => request<T>(path, { method: 'POST', body }),
  patch: <T,>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T,>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body }),
  del: <T,>(path: string) => request<T>(path, { method: 'DELETE' }),
};
