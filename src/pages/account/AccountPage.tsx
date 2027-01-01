// ============================================================================
// My account — profile, security & devices, preferences, privacy.
// Every signed-in person has this page (pattern from NBTE ICT "Security" and
// eehub "Privacy" pages). Server-backed parts only appear in API mode.
// ============================================================================

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { API_ENABLED } from '../../data/config';
import { ApiError, api, downloadFile } from '../../data/apiClient';
import { auth, ROLE_LABELS, useAuthUser, useImpersonator } from '../../store/authStore';
import { updateUser } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import {
  updatePreferences,
  usePreferences,
  type DensityPref,
  type LandingPref,
  type PalettePref,
  type ThemePref,
} from '../../store/preferencesStore';

type TabKey = 'profile' | 'security' | 'preferences' | 'privacy';

const TABS: Array<{ key: TabKey; label: string; hint: string; api?: boolean }> = [
  { key: 'profile', label: 'Profile', hint: 'Name & contact' },
  { key: 'security', label: 'Security', hint: 'Password & devices' },
  { key: 'preferences', label: 'Preferences', hint: 'Look & notices' },
  { key: 'privacy', label: 'Privacy', hint: 'Your data', api: true },
];

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

export default function AccountPage() {
  const user = useAuthUser();
  const [tab, setTab] = useState<TabKey>(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    return (['profile', 'security', 'preferences', 'privacy'] as TabKey[]).includes(t as TabKey) ? (t as TabKey) : 'profile';
  });
  if (!user) return null;
  const tabs = TABS.filter((t) => !t.api || API_ENABLED);

  return (
    <div className="settings-page account-page">
      <div className="page-header">
        <div>
          <h1>My account</h1>
          <p>
            {user.full_name} · {ROLE_LABELS[user.role]}
          </p>
        </div>
      </div>
      <div className="settings-shell">
        <nav className="settings-nav" aria-label="Account sections">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`settings-nav__item ${tab === t.key ? 'is-active' : ''}`}
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key ? 'page' : undefined}
            >
              <span className="settings-nav__label">{t.label}</span>
              <small>{t.hint}</small>
            </button>
          ))}
        </nav>
        <motion.div
          key={tab}
          className="settings-content"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        >
          {tab === 'profile' && <ProfileTab />}
          {tab === 'security' && <SecurityTab />}
          {tab === 'preferences' && <PreferencesTab />}
          {tab === 'privacy' && <PrivacyTab />}
        </motion.div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ profile */
function ProfileTab() {
  const user = useAuthUser()!;
  const [form, setForm] = useState({
    full_name: user.full_name,
    phone: user.phone ?? '',
    organisation: user.organisation ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isPartner = user.role === 'industry_partner';

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setError('Your name cannot be empty.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (API_ENABLED) {
        await api.patch('/api/v1/auth/me/', form);
        auth.refresh();
      } else {
        updateUser(user.id, { full_name: form.full_name.trim() });
        auth.refresh();
      }
      toast.success('Profile saved', 'Your details are up to date.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="settings-stack" onSubmit={save}>
      <Card>
        <div className="card-header">
          <div>
            <h3>Your details</h3>
            <p className="dash-subtle">How you appear to NBTE staff and in the audit trail.</p>
          </div>
        </div>
        <div className="card-body account-grid">
          <Input
            label="Full name"
            required
            value={form.full_name}
            error={error}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <Input label="Email" value={user.email} disabled hint="Ask a superadmin to change your sign-in email." />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          {isPartner && (
            <Input
              label="Organisation"
              value={form.organisation}
              onChange={(e) => setForm({ ...form, organisation: e.target.value })}
            />
          )}
        </div>
        <div className="card-footer">
          <Button type="submit" isBusy={busy}>
            Save profile
          </Button>
        </div>
      </Card>
    </form>
  );
}

/* ------------------------------------------------------------------ security */
interface DeviceRow {
  id: string;
  device: string;
  ip: string;
  created_at: string;
  last_seen_at: string;
  current: boolean;
}

function SecurityTab() {
  const impersonator = useImpersonator();
  return (
    <div className="settings-stack">
      {API_ENABLED && !impersonator && <PasswordCard />}
      {API_ENABLED && <DevicesCard />}
      {!API_ENABLED && (
        <Card>
          <div className="card-body">
            <p className="dash-subtle">
              Password changes and signed-in devices are managed by the NBTE server. They are available once the
              portal is connected to it.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}

function PasswordCard() {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (!form.current) found.current = 'Enter your current password.';
    if (form.next.length < 8) found.next = 'Use at least 8 characters.';
    if (form.next !== form.confirm) found.confirm = 'The two passwords do not match.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await auth.changePassword(form.current, form.next);
      setForm({ current: '', next: '', confirm: '' });
      toast.success('Password changed', 'Use the new password next time you sign in.');
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors({ current: err.fieldErrors.current ?? '', next: err.fieldErrors.password ?? err.fieldErrors.new ?? '' });
      } else {
        toast.error('Password not changed', errorText(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save}>
      <Card>
        <div className="card-header">
          <div>
            <h3>Password</h3>
            <p className="dash-subtle">At least 8 characters. Avoid one you use elsewhere.</p>
          </div>
        </div>
        <div className="card-body account-grid">
          <Input
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={form.current}
            error={errors.current}
            onChange={(e) => setForm({ ...form, current: e.target.value })}
          />
          <span />
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={form.next}
            error={errors.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            error={errors.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
          />
        </div>
        <div className="card-footer">
          <Button type="submit" isBusy={busy}>
            Change password
          </Button>
        </div>
      </Card>
    </form>
  );
}

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 2) return 'Active now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function DevicesCard() {
  const [rows, setRows] = useState<DeviceRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ results: DeviceRow[] }>('/api/v1/auth/sessions/');
      setRows(res.results);
    } catch (err) {
      toast.error('Could not load devices', errorText(err));
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = async (row: DeviceRow) => {
    setBusy(row.id);
    try {
      await api.post(`/api/v1/auth/sessions/${row.id}/revoke/`);
      toast.success('Device signed out', `${row.device} must sign in again.`);
      await load();
    } catch (err) {
      toast.error('Not signed out', errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const revokeOthers = async () => {
    setBusy('others');
    try {
      const res = await api.post<{ revoked: number }>('/api/v1/auth/sessions/revoke-others/');
      toast.success('Signed out elsewhere', `${res.revoked} other device${res.revoked === 1 ? '' : 's'} signed out.`);
      await load();
    } catch (err) {
      toast.error('Not signed out', errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const others = (rows ?? []).filter((r) => !r.current).length;

  return (
    <Card>
      <div className="card-header">
        <div>
          <h3>Signed-in devices</h3>
          <p className="dash-subtle">Sign out anything you do not recognise.</p>
        </div>
        {others > 0 && (
          <Button variant="ghost-danger" size="sm" isBusy={busy === 'others'} onClick={revokeOthers}>
            Sign out all others
          </Button>
        )}
      </div>
      <div className="card-body">
        {rows === null ? (
          <div className="skeleton-lines" aria-busy="true">
            <span className="skeleton" />
            <span className="skeleton" />
          </div>
        ) : rows.length === 0 ? (
          <p className="dash-subtle">No signed-in devices recorded yet. Sign in again to start tracking.</p>
        ) : (
          <ul className="device-list">
            {rows.map((row) => (
              <li key={row.id} className="device-row">
                <span className="device-row__icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    {/iPhone|Android/.test(row.device) ? (
                      <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>
                    ) : (
                      <><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></>
                    )}
                  </svg>
                </span>
                <div className="device-row__text">
                  <strong>
                    {row.device}
                    {row.current && <Badge variant="success">This device</Badge>}
                  </strong>
                  <small>
                    {when(row.last_seen_at)}
                    {row.ip ? ` · ${row.ip}` : ''} · signed in {new Date(row.created_at).toLocaleDateString()}
                  </small>
                </div>
                {!row.current && (
                  <Button variant="ghost" size="sm" isBusy={busy === row.id} onClick={() => revoke(row)}>
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ preferences */
function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<[T, string]>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          className={`segmented__item ${value === key ? 'is-active' : ''}`}
          onClick={() => onChange(key)}
        >
          {value === key && (
            <motion.span layoutId={`seg-${label}`} className="segmented__thumb" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
          )}
          <span className="segmented__text">{text}</span>
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <div className="pref-row">
      <span className="pref-row__text">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`perm-toggle ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}

const PALETTES: Array<[PalettePref, string, string]> = [
  ['green', 'NBTE green', '#1f6b3e'],
  ['blue', 'Blue', '#1d4ed8'],
  ['teal', 'Teal', '#0d7377'],
  ['gold', 'Gold', '#9a6206'],
  ['plum', 'Plum', '#6d2a85'],
  ['graphite', 'Graphite', '#2b3138'],
];

function PreferencesTab() {
  const prefs = usePreferences();
  const set = (patch: Parameters<typeof updatePreferences>[0]) =>
    updatePreferences(patch).catch((err) => toast.error('Preference not saved', errorText(err)));

  return (
    <div className="settings-stack">
      <Card>
        <div className="card-header">
          <div>
            <h3>Appearance</h3>
            <p className="dash-subtle">
              {API_ENABLED ? 'Saved to your account and used on every device you sign in on.' : 'Saved on this device.'}
            </p>
          </div>
        </div>
        <div className="card-body pref-list">
          <div className="pref-row">
            <span className="pref-row__text">
              <strong>Theme</strong>
              <small>System follows your device's light or dark setting.</small>
            </span>
            <Segmented<ThemePref>
              label="Theme"
              value={prefs.theme}
              onChange={(theme) => set({ theme })}
              options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]}
            />
          </div>
          <div className="pref-row">
            <span className="pref-row__text">
              <strong>Density</strong>
              <small>Compact fits more rows on screen.</small>
            </span>
            <Segmented<DensityPref>
              label="Density"
              value={prefs.density}
              onChange={(density) => set({ density })}
              options={[['comfortable', 'Comfortable'], ['compact', 'Compact']]}
            />
          </div>
          <div className="pref-row">
            <span className="pref-row__text">
              <strong>Accent colour</strong>
              <small>Buttons, links and highlights.</small>
            </span>
            <div className="palette-picker" role="radiogroup" aria-label="Accent colour">
              {PALETTES.map(([key, name, hex]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={prefs.palette === key}
                  aria-label={name}
                  title={name}
                  className={`palette-dot ${prefs.palette === key ? 'is-active' : ''}`}
                  style={{ background: hex }}
                  onClick={() => set({ palette: key })}
                />
              ))}
            </div>
          </div>
          <Toggle
            label="Reduce motion"
            hint="Turns off page transitions and animated numbers."
            checked={prefs.reduce_motion}
            onChange={(reduce_motion) => set({ reduce_motion })}
          />
          <div className="pref-row">
            <span className="pref-row__text">
              <strong>Start page</strong>
              <small>Where you land after signing in.</small>
            </span>
            <Segmented<LandingPref>
              label="Start page"
              value={prefs.landing}
              onChange={(landing) => set({ landing })}
              options={[['dashboard', 'Home'], ['projects', 'Projects'], ['notifications', 'Notifications']]}
            />
          </div>
        </div>
      </Card>

      <Card>
        <div className="card-header">
          <div>
            <h3>E-mail notifications</h3>
            <p className="dash-subtle">Notices always appear in the portal; choose which also arrive by e-mail.</p>
          </div>
        </div>
        <div className="card-body pref-list">
          <Toggle
            label="Projects"
            hint="Submissions, reviews, approvals and publication."
            checked={prefs.notifications.email.projects}
            onChange={(projects) => set({ notifications: { email: { projects } } })}
          />
          <Toggle
            label="Industry enquiries"
            hint="New, routed and answered enquiries."
            checked={prefs.notifications.email.enquiries}
            onChange={(enquiries) => set({ notifications: { email: { enquiries } } })}
          />
          <Toggle
            label="Announcements"
            hint="Showcase news and portal-wide notices."
            checked={prefs.notifications.email.announcements}
            onChange={(announcements) => set({ notifications: { email: { announcements } } })}
          />
          <Toggle
            label="Notification sound"
            hint="A soft chime when a new notice arrives while the portal is open."
            checked={prefs.notifications.sound}
            onChange={(sound) => set({ notifications: { sound } })}
          />
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ privacy */
interface DeletionState {
  id?: number;
  status: 'none' | 'pending' | 'approved' | 'declined' | 'withdrawn';
  reason?: string;
  created_at?: string;
  decision_note?: string;
}

function PrivacyTab() {
  const user = useAuthUser()!;
  const impersonator = useImpersonator();
  const [req, setReq] = useState<DeletionState | null>(null);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setReq(await api.get<DeletionState>('/api/v1/auth/me/deletion-request/'));
    } catch {
      setReq({ status: 'none' });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const download = async () => {
    setBusy('export');
    try {
      await downloadFile('/api/v1/auth/me/export/', 'my-nbte-data.json');
      toast.success('Download started', 'Your data is saved as a JSON file.');
    } catch (err) {
      toast.error('Download failed', errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    setBusy('delete');
    try {
      await api.post('/api/v1/auth/me/deletion-request/', { reason });
      toast.success('Request sent', 'A superadmin will review it. You can withdraw it until then.');
      setConfirming(false);
      setReason('');
      await load();
    } catch (err) {
      toast.error('Request not sent', errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const withdraw = async () => {
    setBusy('withdraw');
    try {
      await api.del('/api/v1/auth/me/deletion-request/');
      toast.success('Request withdrawn', 'Your account stays open.');
      await load();
    } catch (err) {
      toast.error('Not withdrawn', errorText(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="settings-stack">
      <Card>
        <div className="card-header">
          <div>
            <h3>Download my data</h3>
            <p className="dash-subtle">
              Your profile, preferences, devices, notifications, enquiries and the actions you took — never anyone
              else's records.
            </p>
          </div>
          <Button variant="ghost" isBusy={busy === 'export'} onClick={download} disabled={Boolean(impersonator)}>
            Download (.json)
          </Button>
        </div>
        {impersonator && (
          <div className="card-body">
            <p className="dash-subtle">Only {user.full_name} can download their own data.</p>
          </div>
        )}
      </Card>

      <Card>
        <div className="card-header">
          <div>
            <h3>Close my account</h3>
            <p className="dash-subtle">
              A superadmin reviews every request. Records NBTE must keep — submissions, reviews and the audit trail —
              stay; your sign-in, phone number and photo are removed.
            </p>
          </div>
        </div>
        <div className="card-body">
          {req === null ? (
            <span className="skeleton" style={{ display: 'block', height: 18, width: '40%' }} />
          ) : req.status === 'pending' ? (
            <div className="pref-row">
              <span className="pref-row__text">
                <strong>
                  Request pending <Badge variant="warning">Waiting</Badge>
                </strong>
                <small>Sent {req.created_at ? new Date(req.created_at).toLocaleDateString() : ''}</small>
              </span>
              <Button variant="ghost" isBusy={busy === 'withdraw'} onClick={withdraw}>
                Withdraw request
              </Button>
            </div>
          ) : user.role === 'superadmin' ? (
            <p className="dash-subtle">A superadmin account is closed by another superadmin from User Management.</p>
          ) : confirming ? (
            <div className="settings-stack">
              <label className="field">
                <span className="field-label">Reason (optional)</span>
                <textarea
                  className="input"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Tell NBTE why, if you like."
                />
              </label>
              <div className="cell-actions" style={{ justifyContent: 'flex-start' }}>
                <Button variant="danger" isBusy={busy === 'delete'} onClick={submit} disabled={Boolean(impersonator)}>
                  Send deletion request
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <>
              {req.status === 'declined' && (
                <p className="dash-subtle">
                  Your last request was declined{req.decision_note ? `: ${req.decision_note}` : '.'}
                </p>
              )}
              <Button variant="ghost-danger" onClick={() => setConfirming(true)} disabled={Boolean(impersonator)}>
                Request account deletion…
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
