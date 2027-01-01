// ============================================================================
// NBTE TVET Innovation — System Settings
// Branding, workflow, access, appearance and data tools — all persisted.
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { API_ENABLED } from '../../data/config';
import { AccountRequestsPanel, SmartSettingsPanel } from '../../components/portal/SmartSettingsPanel';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { ThemeToggle } from '../../components/layout/ThemeToggle';
import {
  PERMISSION_MODULES,
  resetAllData,
  updateSettings,
  usePortalData,
} from '../../store/portalStore';
import type { PortalSettings } from '../../store/portalStore';
import { ROLE_LABELS } from '../../store/authStore';
import type { UserRole } from '../../types';
import { toast } from '../../store/toastStore';
import { SystemStatusPanel } from '../../components/portal/SystemStatusPanel';
import { downloadAllWorkbook, EXCEL_TABLES } from '../../utils/excel';

type TabKey = 'general' | 'workflow' | 'access' | 'appearance' | 'data' | 'limits' | 'requests' | 'system';

const ALL_TABS: Array<{ key: TabKey; label: string; hint: string; api?: boolean }> = [
  { key: 'general', label: 'General', hint: 'Brand & contact' },
  { key: 'workflow', label: 'Workflow', hint: 'Gates & defaults' },
  { key: 'access', label: 'Access', hint: 'Roles & permissions' },
  { key: 'appearance', label: 'Appearance', hint: 'Theme & display' },
  { key: 'limits', label: 'Smart settings', hint: 'Security · media · limits', api: true },
  { key: 'requests', label: 'Account requests', hint: 'Deletion requests', api: true },
  { key: 'data', label: 'Data & backup', hint: 'Export & reset' },
  { key: 'system', label: 'System connection', hint: 'API · database · email', api: true },
];
const TABS = ALL_TABS.filter((t) => !t.api || API_ENABLED);

interface SettingsForm {
  portalName: string;
  organisation: string;
  brandTagline: string;
  supportEmail: string;
  contactPhone: string;
  contactAddress: string;
  academicYear: string;
}

const toForm = (settings: PortalSettings): SettingsForm => ({
  portalName: settings.portalName,
  organisation: settings.organisation,
  brandTagline: settings.brandTagline,
  supportEmail: settings.supportEmail,
  contactPhone: settings.contactPhone,
  contactAddress: settings.contactAddress,
  academicYear: settings.academicYear,
});

const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

export default function SettingsPage() {
  const data = usePortalData();
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get('tab') as TabKey | null;
  const [tab, setTabState] = useState<TabKey>(TABS.some((t) => t.key === fromUrl) ? fromUrl! : 'general');
  const setTab = (next: TabKey) => {
    setTabState(next);
    setParams(next === 'general' ? {} : { tab: next }, { replace: true });
  };
  const [form, setForm] = useState<SettingsForm>(() => toForm(data.settings));
  const [resetConfirm, setResetConfirm] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm(toForm(data.settings));
  }, [data.settings]);

  const counts = useMemo(
    () => ({
      institutions: data.institutions.length,
      projects: data.projects.length,
      users: data.users.length,
      reviews: data.reviews.length,
      enquiries: data.enquiries.length,
      categories: data.categories.length,
      requestTypes: data.requestTypes.length,
      rules: data.rules.length,
    }),
    [data],
  );

  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const saveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.portalName.trim() || !form.supportEmail.trim()) {
      toast.error('Missing details', 'Portal name and support email are required.');
      return;
    }
    updateSettings(form);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
    toast.success('Settings saved', 'Your branding and contact details are up to date.');
  };

  const handleReset = () => {
    if (!resetConfirm) {
      setResetConfirm(true);
      window.setTimeout(() => setResetConfirm(false), 6000);
      return;
    }
    resetAllData();
    setResetConfirm(false);
    toast.success('Demo data restored', 'Institutions, projects, users and settings were reset.');
  };

  return (
    <div className="settings-page">
      <div className="page-header page-header--row">
        <div>
          <h1>System Settings</h1>
          <p>Configure branding, workflow gates, access, appearance and portal data.</p>
        </div>
        <div className="page-header__actions">
          {saved && <Badge variant="success">Saved</Badge>}
          <Link to="/settings/import-export" className="btn btn-ghost">Import / Export</Link>
        </div>
      </div>

      <div className="settings-shell">
        <nav className="settings-nav" aria-label="Settings sections" data-tour="settings-nav">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`settings-nav__item ${tab === t.key ? 'is-active' : ''}`}
              data-tour={t.key === 'data' ? 'settings-data' : undefined}
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key ? 'page' : undefined}
            >
              <span className="settings-nav__label">{t.label}</span>
              <small>{t.hint}</small>
            </button>
          ))}
        </nav>

        <div className="settings-content" data-tour="settings-content">
          {tab === 'general' && (
            <form onSubmit={saveGeneral} className="settings-stack">
              <Card>
                <div className="card-header">
                  <div>
                    <h3>Brand & identity</h3>
                    <p className="dash-subtle">Shown on the public landing page, login and portal chrome.</p>
                  </div>
                  <Badge variant="info">Public</Badge>
                </div>
                <div className="card-body">
                  <div className="form-grid">
                    <div className="field field--full">
                      <Input label="Portal name" id="setting-portalName" value={form.portalName} onChange={(e) => set('portalName', e.target.value)} placeholder="NBTE TVET Innovation Portal" required />
                    </div>
                    <div className="field field--full">
                      <Input label="Organisation" id="setting-organisation" value={form.organisation} onChange={(e) => set('organisation', e.target.value)} placeholder="National Board for Technical Education" />
                    </div>
                    <Input label="Brand tagline" id="setting-brandTagline" value={form.brandTagline} onChange={(e) => set('brandTagline', e.target.value)} placeholder="Research & Innovation" />
                    <Input label="Academic year" id="setting-academicYear" value={form.academicYear} onChange={(e) => set('academicYear', e.target.value)} placeholder="2026" />
                    <Input label="Support email" id="setting-supportEmail" type="email" value={form.supportEmail} onChange={(e) => set('supportEmail', e.target.value)} placeholder="innovation@nbte.gov.ng" required />
                    <Input label="Contact phone" id="setting-contactPhone" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="+234 …" />
                    <div className="field field--full">
                      <label className="field-label" htmlFor="setting-contactAddress">Contact address</label>
                      <textarea
                        id="setting-contactAddress"
                        value={form.contactAddress}
                        onChange={(e) => set('contactAddress', e.target.value)}
                        placeholder="Plot B, Bida Road, Garki, Abuja, FCT, Nigeria"
                        rows={2}
                      />
                    </div>
                  </div>
                </div>
                <div className="settings-savebar">
                  <span className="field-hint">Changes take effect immediately across the portal.</span>
                  <Button variant="primary" type="submit">Save changes</Button>
                </div>
              </Card>

              <Card>
                <div className="card-header">
                  <div>
                    <h3>Demo & notifications</h3>
                    <p className="dash-subtle">Safe switches for demonstrations and training.</p>
                  </div>
                </div>
                <div className="card-body settings-list">
                  <label className="settings-row">
                    <span>
                      <strong>Simulated email</strong>
                      <small>Show email actions in the UI without sending real mail.</small>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.settings.simulatedEmail}
                      className={`switch ${data.settings.simulatedEmail ? 'is-on' : ''}`}
                      onClick={() => updateSettings({ simulatedEmail: !data.settings.simulatedEmail })}
                    >
                      <span className="switch__thumb" />
                    </button>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>Show demo credentials</strong>
                      <small>Display the demo accounts on the sign-in screen.</small>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.settings.showDemoCredentials}
                      className={`switch ${data.settings.showDemoCredentials ? 'is-on' : ''}`}
                      onClick={() => updateSettings({ showDemoCredentials: !data.settings.showDemoCredentials })}
                    >
                      <span className="switch__thumb" />
                    </button>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>Maintenance mode</strong>
                      <small>Advise users that the portal is temporarily read-only.</small>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.settings.maintenanceMode}
                      className={`switch ${data.settings.maintenanceMode ? 'is-on' : ''}`}
                      onClick={() => {
                        updateSettings({ maintenanceMode: !data.settings.maintenanceMode });
                        toast.info('Maintenance mode', data.settings.maintenanceMode ? 'Maintenance mode is now off.' : 'Maintenance mode is now on.');
                      }}
                    >
                      <span className="switch__thumb" />
                    </button>
                  </label>
                </div>
              </Card>
            </form>
          )}

          {tab === 'workflow' && (
            <div className="settings-stack">
              <Card>
                <div className="card-header">
                  <div>
                    <h3>Workflow gates</h3>
                    <p className="dash-subtle">Controls that protect the review and publication pipeline.</p>
                  </div>
                  <Badge variant="warning">Core</Badge>
                </div>
                <div className="card-body settings-list">
                  <label className="settings-row">
                    <span>
                      <strong>Publication gate</strong>
                      <small>Block publishing until summary and photo are both cleared.</small>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.settings.publicationGate}
                      className={`switch ${data.settings.publicationGate ? 'is-on' : ''}`}
                      onClick={() => updateSettings({ publicationGate: !data.settings.publicationGate })}
                    >
                      <span className="switch__thumb" />
                    </button>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>Submissions open</strong>
                      <small>Allow institutions to start and submit new projects.</small>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.settings.submissionOpen}
                      className={`switch ${data.settings.submissionOpen ? 'is-on' : ''}`}
                      onClick={() => updateSettings({ submissionOpen: !data.settings.submissionOpen })}
                    >
                      <span className="switch__thumb" />
                    </button>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>Review pass mark</strong>
                      <small>A clearance recommendation requires at least this score out of 10.</small>
                    </span>
                    <div className="settings-inline-control">
                      <input
                        type="range"
                        min={1}
                        max={10}
                        step={1}
                        value={data.settings.reviewPassScore}
                        onChange={(e) => updateSettings({ reviewPassScore: Number(e.target.value) })}
                        aria-label="Review pass mark"
                      />
                      <strong>{data.settings.reviewPassScore}/10</strong>
                    </div>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>Rows per page</strong>
                      <small>Default table page size across management screens.</small>
                    </span>
                    <select
                      className="input settings-small-select"
                      value={data.settings.itemsPerPage}
                      onChange={(e) => updateSettings({ itemsPerPage: Number(e.target.value) })}
                      aria-label="Rows per page"
                    >
                      {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                </div>
              </Card>

              <Card>
                <div className="card-header">
                  <div>
                    <h3>Registration defaults</h3>
                    <p className="dash-subtle">How new accounts enter the portal.</p>
                  </div>
                </div>
                <div className="card-body settings-list">
                  <label className="settings-row">
                    <span>
                      <strong>Self-registration</strong>
                      <small>Allow institutions to request an account without NBTE invitation.</small>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.settings.allowSelfRegistration}
                      className={`switch ${data.settings.allowSelfRegistration ? 'is-on' : ''}`}
                      onClick={() => updateSettings({ allowSelfRegistration: !data.settings.allowSelfRegistration })}
                    >
                      <span className="switch__thumb" />
                    </button>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>Email verification</strong>
                      <small>Require new users to verify their address before signing in.</small>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.settings.requireEmailVerification}
                      className={`switch ${data.settings.requireEmailVerification ? 'is-on' : ''}`}
                      onClick={() => updateSettings({ requireEmailVerification: !data.settings.requireEmailVerification })}
                    >
                      <span className="switch__thumb" />
                    </button>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>Default role</strong>
                      <small>Assigned to accounts created through the import tool.</small>
                    </span>
                    <select
                      className="input settings-small-select"
                      value={data.settings.defaultRole}
                      onChange={(e) => updateSettings({ defaultRole: e.target.value as UserRole })}
                      aria-label="Default role"
                    >
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </select>
                  </label>
                </div>
              </Card>

              <div className="settings-quicklinks">
                <Link to="/rules" className="settings-quicklink">
                  <strong>Business rules</strong>
                  <span>{counts.rules} guardrails · configure</span>
                </Link>
                <Link to="/request-types" className="settings-quicklink">
                  <strong>Request types</strong>
                  <span>{counts.requestTypes} catalogue entries</span>
                </Link>
                <Link to="/categories" className="settings-quicklink">
                  <strong>Categories</strong>
                  <span>{counts.categories} project categories</span>
                </Link>
              </div>
            </div>
          )}

          {tab === 'access' && (
            <div className="settings-stack">
              <Card>
                <div className="card-header">
                  <div>
                    <h3>Role access</h3>
                    <p className="dash-subtle">A summary of module access by role. Edit the full matrix in Permissions.</p>
                  </div>
                  <Link to="/permissions" className="btn btn-primary btn-sm">Open permissions</Link>
                </div>
                <div className="card-body">
                  <div className="role-access-list">
                    {ROLES.map((role) => {
                      const grants = data.permissions[role] ?? {};
                      const modules = PERMISSION_MODULES.filter((m) => (grants[m.key]?.length ?? 0) > 0);
                      return (
                        <div className="role-access" key={role}>
                          <div className="role-access__head">
                            <strong>{ROLE_LABELS[role]}</strong>
                            <Badge variant={role === 'superadmin' ? 'danger' : 'neutral'}>
                              {role === 'superadmin' ? 'Full access' : `${modules.length} modules`}
                            </Badge>
                          </div>
                          <div className="role-access__chips">
                            {modules.length ? modules.map((m) => (
                              <span key={m.key} className="role-access__chip">{m.label}</span>
                            )) : <span className="muted">No module access</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Card>

              <div className="settings-quicklinks">
                <Link to="/users" className="settings-quicklink">
                  <strong>User accounts</strong>
                  <span>{counts.users} users · manage</span>
                </Link>
                <Link to="/institutions" className="settings-quicklink">
                  <strong>Institution registry</strong>
                  <span>{counts.institutions} institutions</span>
                </Link>
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="settings-stack">
              <Card>
                <div className="card-header">
                  <div>
                    <h3>Theme</h3>
                    <p className="dash-subtle">The portal supports a light and dark presentation.</p>
                  </div>
                  <ThemeToggle />
                </div>
                <div className="card-body">
                  <div className="theme-preview-grid">
                    <div className="theme-preview theme-preview--light">
                      <span className="theme-preview__bar" />
                      <span className="theme-preview__line" />
                      <span className="theme-preview__line short" />
                      <strong>Light</strong>
                    </div>
                    <div className="theme-preview theme-preview--dark">
                      <span className="theme-preview__bar" />
                      <span className="theme-preview__line" />
                      <span className="theme-preview__line short" />
                      <strong>Dark</strong>
                    </div>
                  </div>
                  <p className="field-hint" style={{ marginTop: 'var(--space-4)' }}>
                    The choice is remembered on this device. System preference is used the first time.
                  </p>
                </div>
              </Card>

              <Card>
                <div className="card-header">
                  <div>
                    <h3>Brand colours</h3>
                    <p className="dash-subtle">NBTE green is fixed as the institutional identity colour.</p>
                  </div>
                </div>
                <div className="card-body">
                  <div className="brand-swatches">
                    {[
                      ['NBTE Green', '#1f6b3e'],
                      ['Deep Green', '#134326'],
                      ['Glow Green', '#4fbf80'],
                      ['Mint', '#13a37c'],
                      ['Sky', '#2a9df4'],
                      ['Amber', '#d99a00'],
                    ].map(([label, hex]) => (
                      <div className="brand-swatch" key={hex}>
                        <span style={{ background: hex }} />
                        <div>
                          <strong>{label}</strong>
                          <small>{hex}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          )}

          {tab === 'limits' && <SmartSettingsPanel />}
          {tab === 'system' && <SystemStatusPanel />}
          {tab === 'requests' && <AccountRequestsPanel />}

          {tab === 'data' && (
            <div className="settings-stack">
              <Card>
                <div className="card-header">
                  <div>
                    <h3>Portal data</h3>
                    <p className="dash-subtle">Everything is stored locally in this browser for the demo.</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => { downloadAllWorkbook(); toast.success('Full export ready', 'All tables downloaded as one workbook.'); }}>
                    Export everything
                  </Button>
                </div>
                <div className="card-body">
                  <div className="data-count-grid">
                    {[
                      ['Institutions', counts.institutions],
                      ['Projects', counts.projects],
                      ['Users', counts.users],
                      ['Reviews', counts.reviews],
                      ['Enquiries', counts.enquiries],
                      ['Categories', counts.categories],
                      ['Request types', counts.requestTypes],
                      ['Rules', counts.rules],
                    ].map(([label, value]) => (
                      <div className="data-count" key={String(label)}>
                        <strong>{value}</strong>
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="settings-actions-row">
                    <Link to="/settings/import-export" className="btn btn-ghost">Open import / export</Link>
                    <span className="field-hint">{EXCEL_TABLES.length} tables available as Excel.</span>
                  </div>
                </div>
              </Card>

              <Card className="danger-card">
                <div className="card-header">
                  <div>
                    <h3>Reset demo data</h3>
                    <p className="dash-subtle">Restore the original NBTE seed state. This cannot be undone.</p>
                  </div>
                  <Badge variant="danger">Danger zone</Badge>
                </div>
                <div className="card-body">
                  <p>
                    Resetting restores 10 institutions, 25 projects, the demo users and all default
                    settings, categories, request types and rules.
                  </p>
                  <div className="settings-actions-row">
                    <Button
                      variant={resetConfirm ? 'danger' : 'ghost'}
                      onClick={handleReset}
                    >
                      {resetConfirm ? 'Click again to confirm reset' : 'Reset seed data'}
                    </Button>
                    <Button variant="ghost" onClick={() => { downloadAllWorkbook(); toast.success('Backup downloaded', 'Keep this file before resetting.'); }}>
                      Download backup first
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
