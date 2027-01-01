// ============================================================================
// Person drawer — everything about one account without leaving the list:
// Overview (facts + actions) · Activity (audit timeline) · Devices · Security
// (reset password: generated and shown once, or set with a strength meter).
// Server-only tabs appear in API mode.
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Icon, initials, relativeTime } from '../../components/ui/icons';
import { spring } from '../../components/ui/motion';
import { PasswordStrength, generatePassword } from '../../components/security/PasswordStrength';
import { confirmDialog } from '../../components/ui/ConfirmDialog';
import { openActAs } from '../../components/portal/ActAsDialog';
import { api, ApiError } from '../../data/apiClient';
import { scheduleHydrate } from '../../data/apiSync';
import { API_ENABLED } from '../../data/config';
import { auth, ROLE_LABELS } from '../../store/authStore';
import { updateUser, usePortalData } from '../../store/portalStore';
import type { UserRecord } from '../../store/portalStore';
import { toast } from '../../store/toastStore';

interface Activity { id: number; action: string; actor: string; object: string; note: string; created_at: string; by_user: boolean; impersonated: boolean }
interface Device { id: string; device: string; ip: string; created_at: string; last_seen_at: string }

const TABS = API_ENABLED ? ['Overview', 'Activity', 'Devices', 'Security'] : ['Overview', 'Security'];
const ACTION_WORDS: Record<string, string> = {
  login: 'Signed in', create: 'Created', update: 'Updated', delete: 'Deleted', password_change: 'Changed their password',
  password_reset_by_admin: 'Password reset by an administrator', sessions_revoked_by_admin: 'Signed out everywhere by an administrator',
  impersonation_start: 'Act-as started', impersonation_stop: 'Act-as ended', user_bulk: 'Bulk change',
};

interface Props { person: UserRecord | null; onClose: () => void; onEdit: (u: UserRecord) => void; onDelete: (u: UserRecord) => void }

export function PersonDrawer({ person, onClose, onEdit, onDelete }: Props) {
  const data = usePortalData();
  const [tab, setTab] = useState('Overview');
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [temp, setTemp] = useState('');
  const [setPw, setSetPw] = useState('');
  const [busy, setBusy] = useState('');
  // Keep showing the last person while the drawer animates out.
  const last = useRef<UserRecord | null>(person);
  if (person) last.current = person;
  const shown = last.current;
  const live = shown ? data.users.find((u) => u.id === shown.id) ?? shown : null;
  const self = !!live && auth.user?.id === live.id;
  const protectedAcct = !!live && live.role === 'superadmin' && !self;

  useEffect(() => { if (!person) return; setTab('Overview'); setTemp(''); setSetPw(''); setActivity(null); setDevices(null); }, [person?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!person) setTemp(''); }, [person]);

  useEffect(() => {
    if (!API_ENABLED || !live) return;
    if (tab === 'Activity' && activity === null) api.get<Activity[]>(`/api/v1/users/${live.id}/activity/`).then(setActivity).catch(() => setActivity([]));
    if (tab === 'Devices' && devices === null) api.get<Device[]>(`/api/v1/users/${live.id}/sessions/`).then(setDevices).catch(() => setDevices([]));
  }, [tab, live, activity, devices]);

  if (!live) return <Modal open={false} onClose={onClose}>{null}</Modal>;
  const inst = data.institutions.find((i) => i.id === live.institution_id);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (err) { toast.error('Could not do that', err instanceof ApiError ? err.message : 'Try again.'); } finally { setBusy(''); }
  };

  const toggleActive = () => run('status', async () => {
    const next = live.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive' && !(await confirmDialog({ title: `Deactivate ${live.full_name}?`, body: 'They are signed out everywhere and cannot sign in until reactivated.', tone: 'warning', confirmLabel: 'Deactivate' }))) return;
    if (API_ENABLED) {
      await api.post('/api/v1/users/bulk/', { action: next === 'active' ? 'activate' : 'deactivate', ids: [live.id] });
      scheduleHydrate(0);
    } else {
      updateUser(live.id, { status: next });
    }
    toast.success(next === 'active' ? 'Reactivated' : 'Deactivated', `${live.full_name} is now ${next}.`);
  });

  const signOutAll = () => run('signout', async () => {
    if (!(await confirmDialog({ title: `Sign ${live.full_name} out everywhere?`, body: 'Every device they use is signed out at once.', tone: 'warning', confirmLabel: 'Sign out everywhere' }))) return;
    const r = await api.post<{ revoked: number }>(`/api/v1/users/${live.id}/sign-out/`, {});
    setDevices([]);
    toast.success('Signed out everywhere', `${r.revoked} device${r.revoked === 1 ? '' : 's'} signed out.`);
  });

  const generate = () => run('gen', async () => {
    if (!(await confirmDialog({ title: `Reset ${live.full_name}'s password?`, body: 'A new temporary password is made and shown to you once. They are signed out everywhere and must choose a new one at sign-in.', tone: 'warning', confirmLabel: 'Reset password' }))) return;
    if (API_ENABLED) {
      const r = await api.post<{ temporary_password: string }>(`/api/v1/users/${live.id}/reset-password/`, { mode: 'generate' });
      setTemp(r.temporary_password);
    } else {
      const pw = generatePassword();
      updateUser(live.id, { password: pw });
      setTemp(pw);
    }
  });

  const setPassword = (e: React.FormEvent) => {
    e.preventDefault();
    void run('set', async () => {
      if (setPw.length < 8) throw new ApiError('Use at least 8 characters.', 400);
      if (API_ENABLED) await api.post(`/api/v1/users/${live.id}/reset-password/`, { mode: 'set', password: setPw });
      else updateUser(live.id, { password: setPw });
      setSetPw('');
      toast.success('Password set', `${live.full_name} must change it at next sign-in.`);
    });
  };

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success('Copied', 'Share it privately — it is not shown again.'); } catch { /* clipboard blocked */ }
  };

  return (
    <Modal open={!!person} onClose={onClose} variant="drawer" title="Person" description={live.email}>
      <div className="person-hero">
        <span className="avatar-chip avatar-chip--xl" aria-hidden="true">{initials(live.full_name)}</span>
        <div>
          <h3>{live.full_name}{self && <span className="chip chip--blue" style={{ marginLeft: 8 }}>You</span>}</h3>
          <p>{ROLE_LABELS[live.role]}{inst ? ` · ${inst.name}` : live.organisation ? ` · ${live.organisation}` : ''}</p>
          <span className={`chip ${live.status === 'active' ? 'chip--green' : 'chip--red'}`}><span className="dot" />{live.status === 'active' ? 'Active' : 'Inactive'}</span>
          {live.must_change_password && <span className="chip chip--amber" style={{ marginLeft: 6 }}>Temporary password</span>}
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`tabs__item ${tab === t ? 'is-active' : ''}`} onClick={() => setTab(t)}>
            {t}
            {tab === t && <motion.span className="tabs__line" initial={{ scaleX: 0 }} animate={{ scaleX: 1, transition: spring.snappy }} />}
          </button>
        ))}
      </div>

      <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: spring.snappy }}>
          {tab === 'Overview' && (
            <>
              <dl className="facts">
                <div><dt>Email</dt><dd>{live.email}</dd></div>
                <div><dt>Role</dt><dd>{ROLE_LABELS[live.role]}</dd></div>
                <div><dt>{live.role === 'industry_partner' ? 'Organisation' : 'Institution'}</dt><dd>{inst?.name ?? live.organisation ?? '—'}</dd></div>
                <div><dt>Phone</dt><dd>{live.phone || '—'}</dd></div>
                <div><dt>Last sign-in</dt><dd>{API_ENABLED ? relativeTime(live.last_login) : '—'}</dd></div>
                <div><dt>Joined</dt><dd>{new Date(live.created_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
              </dl>
              {protectedAcct && <p className="field-hint" style={{ marginTop: 12 }}><Icon name="shield" size={13} /> Protected account — superadmins can only be changed by their owner.</p>}
              <div className="action-grid">
                <button type="button" className="action-tile" onClick={() => onEdit(live)} disabled={protectedAcct}><Icon name="edit" /> Edit details</button>
                {API_ENABLED && <button type="button" className="action-tile" onClick={() => { onClose(); openActAs(live.id); }} disabled={self || live.role === 'superadmin' || live.status !== 'active'}><Icon name="mask" /> Act as</button>}
                <button type="button" className="action-tile" onClick={() => setTab('Security')} disabled={self || protectedAcct}><Icon name="key" /> Reset password</button>
                {API_ENABLED && <button type="button" className="action-tile" onClick={signOutAll} disabled={self || busy === 'signout'}><Icon name="logout" /> Sign out everywhere</button>}
                <button type="button" className="action-tile" onClick={toggleActive} disabled={self || protectedAcct || busy === 'status'}><Icon name={live.status === 'active' ? 'pause' : 'play'} /> {live.status === 'active' ? 'Deactivate' : 'Reactivate'}</button>
                <button type="button" className="action-tile is-danger" onClick={() => onDelete(live)} disabled={self || protectedAcct}><Icon name="trash" /> Delete account</button>
              </div>
            </>
          )}

          {tab === 'Activity' && (
            activity === null ? <div className="skeleton skeleton--line" style={{ height: 120 }} /> :
            activity.length === 0 ? <div className="empty"><span className="empty__icon"><Icon name="activity" size={22} /></span><h3>No activity yet</h3></div> : (
              <ol className="timeline">
                {activity.map((a) => (
                  <li key={a.id} className={a.impersonated ? 'is-imp' : ''}>
                    <strong>{ACTION_WORDS[a.action] ?? a.action.replace(/_/g, ' ')}</strong> {a.object && <span className="muted">· {a.object}</span>}
                    {a.note && <div className="muted">{a.note}</div>}
                    <small>{a.by_user ? 'By them' : `By ${a.actor}`}{a.impersonated ? ' · during act-as' : ''} · {relativeTime(a.created_at)}</small>
                  </li>
                ))}
              </ol>
            )
          )}

          {tab === 'Devices' && (
            <>
              {devices === null ? <div className="skeleton skeleton--line" style={{ height: 90 }} /> :
                devices.length === 0 ? <div className="empty"><span className="empty__icon"><Icon name="device" size={22} /></span><h3>No signed-in devices</h3></div> : (
                  <ul className="actas__list">
                    {devices.map((d) => (
                      <li key={d.id} className="actas__row" style={{ cursor: 'default' }}>
                        <span className="dh-card__icon"><Icon name="device" /></span>
                        <span className="actas__who"><strong>{d.device || 'Unknown device'}</strong><small>{d.ip || 'IP hidden'} · active {relativeTime(d.last_seen_at)}</small></span>
                      </li>
                    ))}
                  </ul>
                )}
              <div style={{ marginTop: 12 }}><Button variant="ghost" onClick={signOutAll} disabled={self || busy === 'signout'}><Icon name="logout" /> Sign out everywhere</Button></div>
            </>
          )}

          {tab === 'Security' && (
            <div style={{ display: 'grid', gap: 18 }}>
              <section>
                <h4 style={{ margin: '0 0 4px' }}>Generate a temporary password</h4>
                <p className="muted" style={{ margin: '0 0 10px', fontSize: 'var(--fs-sm)' }}>Shown once. They are signed out everywhere and must pick their own at next sign-in.</p>
                <Button variant="primary" onClick={generate} isBusy={busy === 'gen'} disabled={self || protectedAcct}><Icon name="wand" /> Generate password</Button>
                {temp && (
                    <motion.div key={temp} className="secret-box" initial={{ opacity: 0, scale: 0.96, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0, transition: spring.layer }}>
                      <code>{temp}</code>
                      <button type="button" className="icon-btn" onClick={() => copy(temp)} aria-label="Copy password"><Icon name="copy" /></button>
                    </motion.div>
                  )}
                {temp && <p className="field-hint">This password will not be shown again once you close this panel.</p>}
              </section>
              <form onSubmit={setPassword}>
                <h4 style={{ margin: '0 0 4px' }}>Or set one yourself</h4>
                <div className="inline-input">
                  <input className="input" type="text" value={setPw} onChange={(e) => setSetPw(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" spellCheck={false} disabled={self || protectedAcct} />
                  <Button type="submit" variant="ghost" isBusy={busy === 'set'} disabled={self || protectedAcct || !setPw}>Set password</Button>
                </div>
                <PasswordStrength value={setPw} />
              </form>
              {self && <p className="field-hint">Change your own password in My account → Security.</p>}
            </div>
          )}
      </motion.div>
    </Modal>
  );
}
