// ============================================================================
// NBTE TVET Innovation — Role Switcher (demo/testing)
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { auth, AVAILABLE_ROLES, ROLE_LABELS, useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';

export function RoleSwitcher() {
  const user = useAuthUser();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  if (!user) return null;

  const choose = (role: typeof AVAILABLE_ROLES[number]) => {
    auth.switchRole(role);
    setOpen(false);
    toast.info('Role switched', `You are now viewing the portal as ${ROLE_LABELS[role]}.`);
  };

  return (
    <div className="role-switcher" ref={ref}>
      <button
        className="dropdown-item role-switcher__trigger"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>Switch role</span>
        <span className="role-switcher__current">{ROLE_LABELS[user.role]}</span>
      </button>

      {open && (
        <div className="role-switcher__menu" role="listbox" aria-label="Switch role">
          <p className="role-switcher__label">Preview as</p>
          {AVAILABLE_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              role="option"
              aria-selected={user.role === role}
              className={`role-switcher__item ${user.role === role ? 'is-active' : ''}`}
              onClick={() => choose(role)}
            >
              <span>{ROLE_LABELS[role]}</span>
              {user.role === role && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m20 6-11 11-5-5" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
