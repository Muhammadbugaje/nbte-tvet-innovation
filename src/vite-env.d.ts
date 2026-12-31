/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Data backend: 'local' (default, localStorage) or 'supabase' */
  readonly VITE_DATA_BACKEND?: string;
  /** Supabase project URL, e.g. https://<ref>.supabase.co */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase anon (public) key — safe in the browser bundle */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** Django API origin when VITE_DATA_BACKEND=api */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
