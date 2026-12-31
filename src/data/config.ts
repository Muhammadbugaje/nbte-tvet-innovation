// ============================================================================
// Data backend configuration
//
// The portal runs against one of two backends, selected at build/dev time:
//
//   VITE_DATA_BACKEND=local      browser localStorage (default, offline)
//   VITE_DATA_BACKEND=supabase   Supabase (Postgres) via the PostgREST API
//   VITE_DATA_BACKEND=api        Django REST backend (backend/) — the real system:
//                                server-side auth, rules, files and documents
//
// Switching is a one-line change in .env + restart of the dev server
// (or a rebuild for production). See supabase/README.md.
// ============================================================================

export type DataBackend = 'local' | 'supabase' | 'api';

// Note: optional chaining keeps this file importable from plain Node/tsx
// scripts (db:export), where `import.meta.env` does not exist. Vite always
// defines it in the browser.
const env = import.meta.env ?? ({} as ImportMetaEnv);

const rawBackend = (env.VITE_DATA_BACKEND ?? 'local').toLowerCase();

export const DATA_BACKEND: DataBackend =
  rawBackend === 'supabase' ? 'supabase' : rawBackend === 'api' ? 'api' : 'local';

export const SUPABASE_URL = (env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '');

export const SUPABASE_ANON_KEY = env.VITE_SUPABASE_ANON_KEY ?? '';

/** True only when the backend is 'supabase' AND credentials are present. */
export const SUPABASE_ENABLED =
  DATA_BACKEND === 'supabase' && Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Django API origin, e.g. https://nbte-tvet-api.onrender.com (no trailing slash). */
export const API_URL = (env.VITE_API_URL ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');

/** True when the Django backend is the source of truth. */
export const API_ENABLED = DATA_BACKEND === 'api';

/** Human-readable backend name for the status bar / logs. */
export const BACKEND_LABEL = API_ENABLED ? 'NBTE API' : SUPABASE_ENABLED ? 'Supabase' : 'Local storage';
