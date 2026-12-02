// ============================================================================
// NBTE TVET Innovation Portal — Auth Store
// Reactive session on top of the persisted portal user directory.
// ============================================================================

import { useSyncExternalStore } from 'react';
import { findUserByEmail, getPortalState } from './portalStore';
import type { UserRole } from '../types';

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

let currentUser: AuthUser | null = loadPersistedUser();

function persist() {
  if (typeof localStorage === 'undefined') return;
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

export const auth = {
  get user(): AuthUser | null {
    return currentUser;
  },

  get isAuthenticated(): boolean {
    return currentUser !== null;
  },

  async login(email: string, password: string): Promise<AuthUser> {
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
    currentUser = null;
    persist();
    emit();
  },

  switchRole(role: UserRole): void {
    if (!currentUser) return;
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

/** React hook — re-renders whenever the signed-in user changes. */
export function useAuthUser(): AuthUser | null {
  return useSyncExternalStore(
    auth.subscribe,
    () => currentUser,
    () => currentUser,
  );
}
