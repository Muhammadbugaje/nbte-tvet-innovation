// ============================================================================
// NBTE TVET Innovation Portal — Auth Store
// Reactive session on top of the persisted portal user directory.
// ============================================================================

import { useSyncExternalStore } from 'react';
import { findUserByEmail, getPortalState } from './portalStore';
import type { UserRole } from '../types';
import { API_ENABLED } from '../data/config';
import { api, getSession, onSessionChange, request, setSession, type ApiSession, type ApiUser } from '../data/apiClient';

export type { UserRole };

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  institution_id?: string;
  /** Industry partners — the organisation they represent. */
  organisation?: string;
  phone?: string;
  account_type?: 'organisation' | 'personal';
  avatar_url?: string;
  /** Set after an administrator reset the password: ask for a new one. */
  must_change_password?: boolean;
}

/** The staff member behind an act-as session (API mode only). */
export interface Impersonator {
  id: string;
  full_name: string;
  email: string;
  expires_at?: string;
  started_at?: string;
  mode?: 'read' | 'write';
  reason?: string;
  session_id?: number;
}

export interface ActAsOptions {
  reason: string;
  password: string;
  minutes?: number;
  mode?: 'read' | 'write';
}

export interface RegistrationInput {
  accountType: 'organisation' | 'personal';
  organisation: string;
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

export const AVAILABLE_ROLES: UserRole[] = [
  'superadmin',
  'nbte_desk_officer',
  'ir_officer',
  'review_committee',
  'ict_publisher',
  'institution_desk_officer',
  'industry_partner',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: 'Super Administrator',
  nbte_desk_officer: 'NBTE Desk Officer',
  ir_officer: 'IR Officer',
  review_committee: 'Review Committee',
  ict_publisher: 'ICT Publisher',
  institution_desk_officer: 'Institution Desk Officer',
  industry_partner: 'Industry Partner',
};

const STORAGE_KEY = 'nbte-auth-user';

function loadPersistedUser(): AuthUser | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (parsed && typeof parsed.email === 'string' && AVAILABLE_ROLES.includes(parsed.role)) {
      // Keep the session if the directory still contains the account.
      const record = findUserByEmail(parsed.email);
      if (!record || record.status === 'inactive') return null;
      return {
        id: record.id,
        email: record.email,
        full_name: record.full_name,
        role: record.role,
        institution_id: record.institution_id,
      };
    }
  } catch {
    /* ignore malformed storage */
  }
  return null;
}

function fromApi(u: ApiUser): AuthUser {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role as UserRole,
    institution_id: u.institution_id || undefined,
    organisation: u.organisation || undefined,
    phone: u.phone || undefined,
    account_type: u.account_type,
    avatar_url: u.avatar_url || undefined,
    must_change_password: u.must_change_password || undefined,
  };
}

function impersonatorOf(s: ApiSession | null): Impersonator | null {
  if (!s?.impersonator) return null;
  return {
    id: s.impersonator.id, full_name: s.impersonator.full_name, email: s.impersonator.email,
    expires_at: s.session?.expires_at ?? s.expires_at, started_at: s.session?.started_at,
    mode: s.session?.mode ?? 'write', reason: s.session?.reason, session_id: s.session?.id,
  };
}

let currentUser: AuthUser | null = API_ENABLED
  ? (getSession() ? fromApi(getSession()!.user) : null)
  : loadPersistedUser();
let currentImpersonator: Impersonator | null = API_ENABLED ? impersonatorOf(getSession()) : null;

function persist() {
  if (API_ENABLED || typeof localStorage === 'undefined') return;
  try {
    if (currentUser) localStorage.setItem(STORAGE_KEY, JSON.stringify(currentUser));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore storage failures */
  }
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

if (API_ENABLED) {
  // Token refresh failure, sign-out in another tab, or act-as: follow the session.
  onSessionChange((s) => {
    currentUser = s ? fromApi(s.user) : null;
    currentImpersonator = impersonatorOf(s);
    emit();
  });
  if (getSession()) {
    // Confirm the stored session is still good and pick up profile changes.
    void request<ApiUser>('/api/v1/auth/me/')
      .then((me) => {
        const s = getSession();
        if (s) setSession({ ...s, user: { ...s.user, ...me } });
      })
      .catch(() => undefined);
  }
}

async function apiLogin(email: string, password: string): Promise<AuthUser> {
  const s = await request<ApiSession>('/api/v1/auth/login/', {
    method: 'POST',
    body: { email: email.trim(), password },
    auth: false,
  });
  setSession({ ...s, impersonator: null });
  return fromApi(s.user);
}

export const auth = {
  get user(): AuthUser | null {
    return currentUser;
  },

  get isAuthenticated(): boolean {
    return currentUser !== null;
  },

  /** In API mode: the superadmin acting as this user, if any. */
  get impersonator(): Impersonator | null {
    return currentImpersonator;
  },

  async login(email: string, password: string): Promise<AuthUser> {
    if (API_ENABLED) return apiLogin(email, password);
    await new Promise((resolve) => setTimeout(resolve, 350));

    const record = findUserByEmail(email);
    if (!record || record.password !== password) {
      throw new Error('Invalid email or password. Try admin@nbte.gov.ng / admin123.');
    }
    if (record.status === 'inactive') {
      throw new Error('This account is inactive. Contact the system administrator.');
    }

    currentUser = {
      id: record.id,
      email: record.email,
      full_name: record.full_name,
      role: record.role,
      institution_id: record.institution_id,
      organisation: record.organisation,
      phone: record.phone,
      account_type: record.account_type,
    };
    persist();
    emit();
    return currentUser;
  },

  logout(): void {
    if (API_ENABLED) {
      const refresh = getSession()?.refresh;
      if (refresh) void api.post('/api/v1/auth/logout/', { refresh }).catch(() => undefined);
      setSession(null);
      return;
    }
    currentUser = null;
    persist();
    emit();
  },

  /** API mode: create the account on the server, then sign in. */
  async register(input: RegistrationInput): Promise<AuthUser> {
    // The server signs the new partner in straight away (returns a session).
    const s = await request<ApiSession>('/api/v1/auth/register/', { method: 'POST', body: input, auth: false });
    setSession({ ...s, impersonator: null });
    return fromApi(s.user);
  },

  /** API mode (superadmin): act as another user — reason + password re-check,
   *  read-only unless mode 'write'; time-boxed and audited on the server. */
  async impersonate(userId: string, opts: ActAsOptions): Promise<AuthUser> {
    if (currentImpersonator) await auth.stopImpersonating();
    const s = await api.post<ApiSession>(`/api/v1/impersonate/${encodeURIComponent(userId)}/`, opts);
    setSession(s);
    return fromApi(s.user);
  },

  /** API mode: end act-as and return to the superadmin's own session. */
  async stopImpersonating(): Promise<AuthUser | null> {
    if (!currentImpersonator) return currentUser;
    const s = await api.post<ApiSession>('/api/v1/impersonate/stop/', {});
    setSession({ ...s, impersonator: null });
    return fromApi(s.user);
  },

  async requestPasswordReset(email: string): Promise<void> {
    await request('/api/v1/auth/password/reset/', { method: 'POST', body: { email }, auth: false });
  },

  async confirmPasswordReset(uid: string, token: string, password: string): Promise<void> {
    await request('/api/v1/auth/password/reset/confirm/', { method: 'POST', body: { uid, token, password }, auth: false });
  },

  async changePassword(current: string, password: string): Promise<void> {
    await api.post('/api/v1/auth/password/change/', { current, new: password });
    auth.refresh();
  },

  switchRole(role: UserRole): void {
    if (!currentUser) return;
    if (API_ENABLED) {
      // The demo role switcher becomes audited act-as. Returning to superadmin ends it.
      if (role === 'superadmin' && currentImpersonator) {
        void auth.stopImpersonating();
        return;
      }
      // Act-as needs a reason and the superadmin's password: open the dialog.
      const target = getPortalState().users.find((u) => u.role === role && u.status === 'active');
      if (target && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nbte:act-as', { detail: { userId: target.id, reason: `Preview as ${ROLE_LABELS[role]}` } }));
      }
      return;
    }
    // Pick the first active directory account for that role so the demo
    // identity matches the workspace being previewed.
    const record = getPortalState().users.find((u) => u.role === role && u.status === 'active');
    if (record) {
      currentUser = {
        id: record.id,
        email: record.email,
        full_name: record.full_name,
        role: record.role,
        institution_id: record.institution_id,
        organisation: record.organisation,
        phone: record.phone,
        account_type: record.account_type,
      };
    } else {
      currentUser = { ...currentUser, role };
    }
    persist();
    emit();
  },

  /** Re-sync the session after the user directory changes. */
  refresh(): void {
    if (!currentUser) return;
    if (API_ENABLED) {
      void request<ApiUser>('/api/v1/auth/me/')
        .then((me) => {
          const s = getSession();
          if (s) setSession({ ...s, user: { ...s.user, ...me } });
        })
        .catch(() => undefined);
      return;
    }
    const record = findUserByEmail(currentUser.email);
    if (!record || record.status === 'inactive') {
      currentUser = null;
    } else {
      currentUser = {
        id: record.id,
        email: record.email,
        full_name: record.full_name,
        role: record.role,
        institution_id: record.institution_id,
        organisation: record.organisation,
        phone: record.phone,
        account_type: record.account_type,
      };
    }
    persist();
    emit();
  },

  subscribe,
};

/** React hook — the superadmin behind an act-as session, or null. */
export function useImpersonator(): Impersonator | null {
  return useSyncExternalStore(
    auth.subscribe,
    () => currentImpersonator,
    () => currentImpersonator,
  );
}

/** React hook — re-renders whenever the signed-in user changes. */
export function useAuthUser(): AuthUser | null {
  return useSyncExternalStore(
    auth.subscribe,
    () => currentUser,
    () => currentUser,
  );
}
