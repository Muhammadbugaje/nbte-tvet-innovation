// ============================================================================
// NBTE TVET Innovation — Role Switcher (demo/testing)
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { auth, AVAILABLE_ROLES, ROLE_LABELS, useAuthUser, useImpersonator } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { API_ENABLED } from '../../data/config';
import { usePortalData } from '../../store/portalStore';

/** API mode: superadmin acts as a real account — time-boxed and audited on the server. */
function ActAsSwitcher() {
  const user = useAuthUser();
  const imp = useImpersonator();
  const data = usePortalData();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  if (!user || (user.role !== 'superadmin' && !imp)) return null;

  const people = data.users
    .filter((u) => u.status === 'active' && u.id !== user.id && u.id !== imp?.id && u.role !== 'superadmin')
    .filter((u) => !q.trim() || `${u.full_name} ${u.email} ${u.organisation ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 40);

  const actAs = async (id: string, name: string) => {
    setOpen(false);
    try {
      await auth.impersonate(id);
      toast.info('Acting as ' + name, 'Every action is recorded under your name too. The session ends automatically.');
    } catch (err) {
      toast.error('Could not act as this user', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="role-switcher" ref={ref}>
      <button className="dropdown-item role-switcher__trigger" type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span>{imp ? 'Acting as…' : 'Act as a user'}</span>
        <span className="role-switcher__current">{ROLE_LABELS[user.role]}</span>
      </button>
      {open && (
        <div className="role-switcher__menu" role="listbox" aria-label="Act as a user">
          {imp && (
            <button type="button" className="role-switcher__item is-active" onClick={() => { setOpen(false); void auth.stopImpersonating(); }}>
              <span>Return to {imp.full_name}</span>
            </button>
          )}
          {!imp && (
            <>
              <input className="input role-switcher__search" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
              {people.map((u) => (
                <button key={u.id} type="button" role="option" aria-selected={false} className="role-switcher__item" onClick={() => actAs(u.id, u.full_name)}>
                  <span>{u.full_name}</span>
                  <small className="muted">{ROLE_LABELS[u.role]}</small>
                </button>
              ))}
              {people.length === 0 && <p className="role-switcher__label">No one matches.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function RoleSwitcher() {
  return API_ENABLED ? <ActAsSwitcher /> : <DemoRoleSwitcher />;
}

function DemoRoleSwitcher() {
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
