// ============================================================================
// Personal preferences — theme, colour, density, motion, notifications.
//
// Applied to <html> as data-theme / data-palette / data-density / data-motion,
// which the design tokens already understand. Cached on this device so the
// first paint is right; in API mode the server copy (/auth/me/preferences/)
// is the source of truth and follows the person to every device.
// ============================================================================

import { useSyncExternalStore } from 'react';
import { API_ENABLED } from '../data/config';
import { api, getSession, onSessionChange } from '../data/apiClient';

export type ThemePref = 'system' | 'light' | 'dark';
export type DensityPref = 'comfortable' | 'compact';
export type PalettePref = 'green' | 'blue' | 'gold' | 'teal' | 'plum' | 'graphite';
export type LandingPref = 'dashboard' | 'projects' | 'notifications';

export interface Preferences {
  theme: ThemePref;
  density: DensityPref;
  palette: PalettePref;
  reduce_motion: boolean;
  landing: LandingPref;
  notifications: {
    email: { projects: boolean; enquiries: boolean; announcements: boolean };
    sound: boolean;
  };
}

export type PreferencesPatch = Partial<Omit<Preferences, 'notifications'>> & {
  notifications?: { email?: Partial<Preferences['notifications']['email']>; sound?: boolean };
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  density: 'comfortable',
  palette: 'green',
  reduce_motion: false,
  landing: 'dashboard',
  notifications: { email: { projects: true, enquiries: true, announcements: false }, sound: false },
};

const KEY = 'nbte-preferences';
const LEGACY_THEME_KEY = 'nbte-theme';
const listeners = new Set<() => void>();

function merge(base: Preferences, patch: PreferencesPatch): Preferences {
  return {
    ...base,
    ...patch,
    notifications: {
      ...base.notifications,
      ...(patch.notifications ?? {}),
      email: { ...base.notifications.email, ...(patch.notifications?.email ?? {}) },
    },
  } as Preferences;
}

function load(): Preferences {
  try {
    const raw = localStorage.getItem(KEY);
    let prefs = raw ? merge(DEFAULT_PREFERENCES, JSON.parse(raw)) : DEFAULT_PREFERENCES;
    // Respect a theme chosen with the old toggle before preferences existed.
    const legacy = localStorage.getItem(LEGACY_THEME_KEY);
    if (!raw && (legacy === 'light' || legacy === 'dark')) prefs = { ...prefs, theme: legacy };
    return prefs;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

let current: Preferences = typeof window === 'undefined' ? DEFAULT_PREFERENCES : load();

function systemDark() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function resolvedTheme(prefs: Preferences = current): 'light' | 'dark' {
  return prefs.theme === 'system' ? (systemDark() ? 'dark' : 'light') : prefs.theme;
}

export function applyPreferences(prefs: Preferences = current) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.add('theme-switching');
  root.setAttribute('data-theme', resolvedTheme(prefs));
  if (prefs.palette === 'green') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', prefs.palette);
  if (prefs.density === 'compact') root.setAttribute('data-density', 'compact');
  else root.removeAttribute('data-density');
  if (prefs.reduce_motion) root.setAttribute('data-motion', 'reduce');
  else root.removeAttribute('data-motion');
  requestAnimationFrame(() => root.classList.remove('theme-switching'));
}

function commit(next: Preferences) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    localStorage.setItem(LEGACY_THEME_KEY, resolvedTheme(next));
  } catch {
    /* private mode */
  }
  applyPreferences(next);
  listeners.forEach((l) => l());
}

export function getPreferences() {
  return current;
}

/** Change preferences now (optimistic); in API mode save them to the server. */
export async function updatePreferences(patch: PreferencesPatch): Promise<Preferences> {
  const before = current;
  commit(merge(current, patch));
  if (API_ENABLED && getSession()) {
    try {
      const saved = await api.patch<Preferences>('/api/v1/auth/me/preferences/', patch);
      commit(merge(DEFAULT_PREFERENCES, saved));
    } catch (err) {
      commit(before);
      throw err;
    }
  }
  return current;
}

/** Fetch the server copy now (API mode) and return the preferences in force. */
export async function syncPreferences(): Promise<Preferences> {
  await pull();
  return current;
}

/** The route a person lands on after signing in. */
export function landingPath(role: string, prefs: Preferences = current): string {
  if (prefs.landing === 'notifications') return '/notifications';
  if (prefs.landing === 'projects' && role !== 'industry_partner') return '/projects';
  return '/dashboard';
}

async function pull() {
  if (!API_ENABLED || !getSession()) return;
  try {
    const saved = await api.get<Preferences>('/api/v1/auth/me/preferences/');
    commit(merge(DEFAULT_PREFERENCES, saved));
  } catch {
    /* keep the device copy */
  }
}

export function initPreferences() {
  applyPreferences(current);
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (current.theme === 'system') applyPreferences(current);
  });
  if (API_ENABLED) {
    void pull();
    let lastUser = getSession()?.user.id;
    onSessionChange((s) => {
      if (s?.user.id && s.user.id !== lastUser) void pull();
      lastUser = s?.user.id;
    });
  }
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => DEFAULT_PREFERENCES,
  );
}
