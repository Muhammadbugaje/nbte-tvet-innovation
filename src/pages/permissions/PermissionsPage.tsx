// ============================================================================
// NBTE TVET Innovation — Permissions Management
// Role-based access matrix with instant, persisted updates.
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  resetPermissions,
  setRolePermissions,
  togglePermission,
  usePortalData,
} from '../../store/portalStore';
import type { PermissionAction, PermissionModule } from '../../store/portalStore';
import { ROLE_LABELS } from '../../store/authStore';
import type { UserRole } from '../../types';
import { toast } from '../../store/toastStore';

const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

const ROLE_BADGE: Record<UserRole, 'danger' | 'info' | 'warning' | 'success' | 'primary' | 'neutral'> = {
  superadmin: 'danger',
  nbte_desk_officer: 'info',
  ir_officer: 'warning',
  review_committee: 'success',
  ict_publisher: 'primary',
  institution_desk_officer: 'neutral',
  industry_partner: 'info',
};

const GROUP_ORDER: PermissionModule['group'][] = ['Workspace', 'Registry', 'Quality', 'System'];

export default function PermissionsPage() {
  const data = usePortalData();
  const [role, setRole] = useState<UserRole>('nbte_desk_officer');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState('');

  const modules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PERMISSION_MODULES.filter(
      (m) =>
        !q ||
        m.label.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.group.toLowerCase().includes(q),
    );
  }, [query]);

  const grouped = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        modules: modules.filter((m) => m.group === group),
      })).filter((g) => g.modules.length > 0),
    [modules],
  );

  const grants = data.permissions[role] ?? {};
  const isSuper = role === 'superadmin';

  const totalGranted = PERMISSION_MODULES.reduce(
    (sum, m) => sum + (grants[m.key]?.length ?? 0),
    0,
  );
  const totalPossible = PERMISSION_MODULES.length * PERMISSION_ACTIONS.length;
  const coverage = Math.round((totalGranted / totalPossible) * 100);

  const flash = (label: string) => {
    setSaving(label);
    window.setTimeout(() => setSaving(''), 1600);
  };

  const onToggle = (module: PermissionModule, action: PermissionAction) => {
    if (isSuper) return;
    togglePermission(role, module.key, action);
    flash(`${module.label} · ${action}`);
  };

  const grantAll = () => {
    if (isSuper) return;
    PERMISSION_MODULES.forEach((m) =>
      setRolePermissions(role, m.key, PERMISSION_ACTIONS.map((a) => a.key)),
    );
    toast.success('Full access granted', `${ROLE_LABELS[role]} now has every action on every module.`);
  };

  const clearAll = () => {
    if (isSuper) return;
    PERMISSION_MODULES.forEach((m) => setRolePermissions(role, m.key, []));
    toast.warning('Access cleared', `${ROLE_LABELS[role]} now has no module access.`);
  };

  const resetDefaults = () => {
    resetPermissions();
    toast.success('Permissions reset', 'The default role matrix has been restored.');
  };

  return (
    <div className="management-page permissions-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Permissions</h1>
          <p>Control exactly what each role can view, create, edit, approve and publish.</p>
        </div>
        <div className="page-header__actions">
          <Button variant="ghost" onClick={resetDefaults}>Reset defaults</Button>
        </div>
      </div>

      <div className="perm-role-tabs" role="tablist" aria-label="Select role" data-tour="perm-roles">
        {ROLES.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={role === r}
            className={`perm-role-tab ${role === r ? 'is-active' : ''}`}
            onClick={() => setRole(r)}
          >
            <span className="perm-role-tab__dot" data-role={r} />
            <span>{ROLE_LABELS[r]}</span>
            <Badge variant={ROLE_BADGE[r]}>
              {(data.permissions[r]
                ? PERMISSION_MODULES.reduce((s, m) => s + (data.permissions[r][m.key]?.length ?? 0), 0)
                : 0)}
            </Badge>
          </button>
        ))}
      </div>

      <div className="perm-summary" data-tour="perm-summary">
        <Card className="perm-summary__card">
          <div className="perm-summary__value">{PERMISSION_MODULES.length}</div>
          <div className="perm-summary__label">Modules</div>
        </Card>
        <Card className="perm-summary__card">
          <div className="perm-summary__value">{totalGranted}</div>
          <div className="perm-summary__label">Actions granted</div>
        </Card>
        <Card className="perm-summary__card">
          <div className="perm-summary__value">{coverage}%</div>
          <div className="perm-summary__label">Role coverage</div>
        </Card>
        <Card className={`perm-summary__card ${isSuper ? 'is-locked' : ''}`}>
          <div className="perm-summary__value">{isSuper ? 'Full' : 'Editable'}</div>
          <div className="perm-summary__label">{isSuper ? 'Superadmin is locked to full access' : 'Changes save automatically'}</div>
        </Card>
      </div>

      <div className="management-toolbar">
        <Input
          label="Find a module"
          id="perm-search"
          placeholder="Search modules, e.g. reviews…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="management-toolbar__actions">
          <Button variant="ghost" onClick={grantAll} disabled={isSuper}>Grant all</Button>
          <Button variant="ghost" onClick={clearAll} disabled={isSuper}>Clear all</Button>
        </div>
      </div>

      {isSuper && (
        <div className="alert alert-info" role="note">
          The super administrator always has full access to every module. Choose another role to edit
          its permissions.
        </div>
      )}

      <Card className="perm-matrix-card" data-tour="perm-matrix">
        <div className="table-wrap">
          <table className="perm-matrix">
            <thead>
              <tr>
                <th className="perm-matrix__module">Module</th>
                {PERMISSION_ACTIONS.map((a) => (
                  <th key={a.key}>{a.label}</th>
                ))}
              </tr>
            </thead>
            {grouped.map((group) => (
              <tbody key={group.group}>
                <tr className="perm-group-row">
                  <td colSpan={PERMISSION_ACTIONS.length + 1}>{group.group}</td>
                </tr>
                {group.modules.map((module) => {
                  const actions = grants[module.key] ?? [];
                  return (
                    <tr key={module.key}>
                      <td className="perm-matrix__module">
                        <span className="cell-strong">{module.label}</span>
                        <span className="cell-sub">{module.description}</span>
                      </td>
                      {PERMISSION_ACTIONS.map((action) => {
                        const on = isSuper || actions.includes(action.key);
                        return (
                          <td key={action.key} className="perm-matrix__cell">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={on}
                              aria-label={`${action.label} ${module.label}`}
                              className={`perm-check ${on ? 'is-on' : ''}`}
                              disabled={isSuper}
                              onClick={() => onToggle(module, action.key)}
                            >
                              <span className="perm-check__dot" />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
        {modules.length === 0 && (
          <div className="empty-state">
            <p>No modules match “{query}”.</p>
            <Button variant="ghost" size="sm" onClick={() => setQuery('')}>Clear search</Button>
          </div>
        )}
      </Card>

      <p className="management-save-hint" aria-live="polite">
        {saving ? `Saved: ${saving}` : `Editing ${ROLE_LABELS[role]} · changes save instantly to this browser.`}
      </p>
    </div>
  );
}
