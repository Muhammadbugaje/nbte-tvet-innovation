// ============================================================================
// People & access — user management to the eehub-2 / NBTE ICT standard.
// Stat tiles that filter · group segments · search (all words) · role, status
// and institution filters · sortable columns · 25 per page · bulk select with
// a glass action bar (optimistic, reports skipped rows) · row action menus ·
// person drawer · add/edit · import wizard · CSV/Excel export of the view.
// ============================================================================

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '../../components/ui/Menu';
import { Icon, initials, relativeTime } from '../../components/ui/icons';
import { spring } from '../../components/ui/motion';
import { confirmDialog } from '../../components/ui/ConfirmDialog';
import { openActAs } from '../../components/portal/ActAsDialog';
import { usePortalData, updateUser, deleteUser } from '../../store/portalStore';
import type { UserRecord } from '../../store/portalStore';
import { auth, ROLE_LABELS } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { api, ApiError, downloadFile } from '../../data/apiClient';
import { scheduleHydrate } from '../../data/apiSync';
import { API_ENABLED } from '../../data/config';
import type { UserRole } from '../../types';
import { PersonDrawer } from './PersonDrawer';
import { PersonFormModal } from './PersonFormModal';
import { UserImportWizard } from './UserImportWizard';

const ROLES = Object.keys(ROLE_LABELS) as UserRole[];
const GROUPS: Array<{ key: string; label: string; roles: UserRole[] | null }> = [
  { key: 'all', label: 'Everyone', roles: null },
  { key: 'staff', label: 'NBTE staff', roles: ['superadmin', 'nbte_desk_officer', 'ir_officer', 'review_committee', 'ict_publisher'] as UserRole[] },
  { key: 'inst', label: 'Institutions', roles: ['institution_desk_officer'] as UserRole[] },
  { key: 'industry', label: 'Industry', roles: ['industry_partner'] as UserRole[] },
];
const PAGE = 25;
type SortKey = 'name' | 'role' | 'status' | 'last_login' | 'created';
type Quick = 'all' | 'active' | 'inactive' | 'never' | 'new';
type BulkAction = 'activate' | 'deactivate' | 'delete' | 'sign_out';

export default function UsersListPage() {
  const data = usePortalData();
  const me = auth.user;
  const [group, setGroup] = useState('all');
  const [quick, setQuick] = useState<Quick>('all');
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query);
  const [role, setRole] = useState('');
  const [inst, setInst] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [viewing, setViewing] = useState<UserRecord | null>(null);
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const users = useMemo(() => data.users.filter((u) => !hidden.has(u.id)), [data.users, hidden]);
  const monthAgo = Date.now() - 30 * 86400000;
  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter((u) => u.status === 'active').length,
    inactive: users.filter((u) => u.status !== 'active').length,
    never: users.filter((u) => !u.last_login).length,
    fresh: users.filter((u) => new Date(u.created_at).getTime() >= monthAgo).length,
  }), [users, monthAgo]);
  const groupCount = (g: (typeof GROUPS)[number]) => (g.roles ? users.filter((u) => g.roles!.includes(u.role)).length : users.length);

  const filtered = useMemo(() => {
    const g = GROUPS.find((x) => x.key === group)!;
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
    const instName = (id?: string) => data.institutions.find((i) => i.id === id)?.name ?? '';
    const rows = users.filter((u) => {
      if (g.roles && !g.roles.includes(u.role)) return false;
      if (role && u.role !== role) return false;
      if (inst && u.institution_id !== inst) return false;
      if (quick === 'active' && u.status !== 'active') return false;
      if (quick === 'inactive' && u.status === 'active') return false;
      if (quick === 'never' && u.last_login) return false;
      if (quick === 'new' && new Date(u.created_at).getTime() < monthAgo) return false;
      const hay = `${u.full_name} ${u.email} ${u.organisation ?? ''} ${instName(u.institution_id)} ${ROLE_LABELS[u.role]}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    const val = (u: UserRecord): string | number => {
      switch (sort.key) {
        case 'role': return ROLE_LABELS[u.role];
        case 'status': return u.status;
        case 'last_login': return u.last_login ? new Date(u.last_login).getTime() : 0;
        case 'created': return new Date(u.created_at).getTime();
        default: return u.full_name.toLowerCase();
      }
    };
    return [...rows].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir);
  }, [users, group, role, inst, quick, q, sort, data.institutions, monthAgo]);

  useEffect(() => { setPage(0); }, [group, role, inst, quick, q]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const pageIds = rows.map((u) => u.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const someOnPage = pageIds.some((id) => selected.has(id));

  useEffect(() => {
    if (!selected.size) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal')) setSelected(new Set()); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected.size]);

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const togglePage = () => setSelected((s) => { const n = new Set(s); if (allOnPage) pageIds.forEach((id) => n.delete(id)); else pageIds.forEach((id) => n.add(id)); return n; });
  const sortBy = (key: SortKey) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }));
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none') as 'ascending' | 'descending' | 'none';

  const runBulk = async (action: BulkAction, ids: string[]) => {
    if (!ids.length) return;
    const n = ids.length;
    const words: Record<BulkAction, [string, string, 'danger' | 'warning' | 'brand']> = {
      activate: ['Reactivate', 'They can sign in again.', 'brand'],
      deactivate: ['Deactivate', 'They are signed out everywhere and cannot sign in until reactivated.', 'warning'],
      sign_out: ['Sign out everywhere', 'Every device they use is signed out.', 'warning'],
      delete: ['Delete', 'Their accounts are removed for good. Projects and records they touched stay.', 'danger'],
    };
    const [verb, body, tone] = words[action];
    const ok = await confirmDialog({
      title: `${verb} ${n} ${n === 1 ? 'person' : 'people'}?`, body, tone, confirmLabel: verb,
      typeToConfirm: action === 'delete' && n > 1 ? `DELETE ${n}` : undefined,
    });
    if (!ok) return;
    if (action === 'delete') setHidden((h) => new Set([...h, ...ids.filter((id) => id !== me?.id)]));
    setSelected(new Set());
    if (!API_ENABLED) {
      let done = 0;
      ids.forEach((id) => {
        if (id === me?.id) return;
        if (action === 'delete') deleteUser(id);
        else if (action !== 'sign_out') updateUser(id, { status: action === 'activate' ? 'active' : 'inactive' });
        done++;
      });
      auth.refresh();
      toast.success('Done', `${done} ${done === 1 ? 'person' : 'people'} updated.`);
      return;
    }
    try {
      const r = await api.post<{ done: number; skipped: Array<{ id: string; reason: string }>; message: string }>('/api/v1/users/bulk/', { action, ids });
      if (r.skipped.length) {
        setHidden((h) => { const n2 = new Set(h); r.skipped.forEach((s) => n2.delete(s.id)); return n2; });
        toast.warning(r.message, r.skipped.slice(0, 2).map((s) => s.reason).join(' '));
      } else {
        toast.success('Done', r.message);
      }
      scheduleHydrate(0);
    } catch (err) {
      setHidden(new Set());
      toast.error('Nothing was changed', err instanceof ApiError ? err.message : 'Try again.');
    }
  };

  const removeOne = async (u: UserRecord) => {
    const ok = await confirmDialog({ title: `Delete ${u.full_name}?`, body: 'Their account is removed for good. Projects and records they touched stay.', tone: 'danger', confirmLabel: 'Delete account', typeToConfirm: u.email });
    if (!ok) return;
    setViewing(null);
    if (API_ENABLED) {
      setHidden((h) => new Set([...h, u.id]));
      try {
        const r = await api.post<{ done: number; skipped: Array<{ reason: string }> }>('/api/v1/users/bulk/', { action: 'delete', ids: [u.id] });
        if (r.skipped.length) { setHidden((h) => { const n = new Set(h); n.delete(u.id); return n; }); toast.warning('Not deleted', r.skipped[0].reason); return; }
        scheduleHydrate(0);
      } catch (err) {
        setHidden((h) => { const n = new Set(h); n.delete(u.id); return n; });
        toast.error('Not deleted', err instanceof ApiError ? err.message : 'Try again.');
        return;
      }
    } else {
      deleteUser(u.id);
      auth.refresh();
    }
    toast.success('Deleted', `${u.full_name}'s account was removed.`);
  };

  const exportView = (as: 'csv' | 'xlsx', ids?: string[]) => {
    if (!API_ENABLED) { toast.info('Export needs the live server', 'Export runs on the NBTE server in live mode.'); return; }
    const params = new URLSearchParams({ as });
    if (ids?.length) params.set('ids', ids.join(','));
    else {
      if (role) params.set('role', role);
      if (inst) params.set('institution', inst);
      if (quick === 'active' || quick === 'inactive') params.set('status', quick);
      if (q.trim()) params.set('q', q.trim());
    }
    void downloadFile(`/api/v1/users/export/?${params}`, `nbte-users.${as}`).catch(() => toast.error('Export failed', 'Try again.'));
  };

  const openEdit = (u: UserRecord) => { setEditing(u); setFormOpen(true); };
  const instName = (id?: string) => data.institutions.find((i) => i.id === id)?.name;
  const filtersOn = !!(q || role || inst || quick !== 'all' || group !== 'all');

  return (
    <div className="users-page">
      <div className="mgmt-head" data-tour="page-header">
        <div>
          <h1>People &amp; access</h1>
          <p>Accounts, roles and sign-in for everyone on the portal.</p>
        </div>
        <div className="mgmt-head__actions">
          {API_ENABLED && <Button variant="ghost" onClick={() => setImportOpen(true)}><Icon name="upload" /> Import</Button>}
          <Menu label="Export" trigger={(p) => <Button variant="ghost" {...p}><Icon name="download" /> Export <Icon name="arrow" size={14} /></Button>}>
            <MenuLabel>This view ({filtered.length})</MenuLabel>
            <MenuItem icon={<Icon name="file" />} onSelect={() => exportView('csv')} hint=".csv">CSV</MenuItem>
            <MenuItem icon={<Icon name="sheet" />} onSelect={() => exportView('xlsx')} hint=".xlsx">Excel</MenuItem>
          </Menu>
          <Button variant="primary" data-tour="user-add" onClick={() => { setEditing(null); setFormOpen(true); }}><Icon name="plus" /> Add person</Button>
        </div>
      </div>

      <div className="stat-tiles" role="group" aria-label="Quick filters">
        {([
          ['all', 'People', stats.total, `${stats.active} can sign in`],
          ['active', 'Active', stats.active, 'Signing in allowed'],
          ['inactive', 'Inactive', stats.inactive, 'Sign-in blocked'],
          ['never', 'Never signed in', stats.never, API_ENABLED ? 'Invite them again' : 'Live mode only'],
          ['new', 'New this month', stats.fresh, 'Last 30 days'],
        ] as Array<[Quick, string, number, string]>).map(([key, label, value, sub]) => (
          <button key={key} type="button" className={`stat-tile ${quick === key ? 'is-active' : ''}`} aria-pressed={quick === key} onClick={() => setQuick(quick === key && key !== 'all' ? 'all' : key)}>
            <span className="stat-tile__label">{label}</span>
            <span className="stat-tile__value">{value}</span>
            <span className="stat-tile__sub">{sub}</span>
          </button>
        ))}
      </div>

      <div className="toolbar" data-tour="user-filters">
        <div className="segmented" role="tablist" aria-label="Group">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" role="tab" aria-selected={group === g.key} className={`segmented__item ${group === g.key ? 'is-active' : ''}`} onClick={() => setGroup(g.key)}>
              {group === g.key && <motion.span layoutId="users-group" className="segmented__thumb" transition={spring.snappy} />}
              <span className="segmented__label">{g.label}</span>
              <span className="segmented__count">{groupCount(g)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="toolbar">
        <label className="search-field">
          <Icon name="search" />
          <input className="search-field__input" placeholder="Search name, email, organisation or institution…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search people" />
          {query && <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setQuery('')} aria-label="Clear search"><Icon name="x" size={14} /></button>}
        </label>
        <select className="input" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
          <option value="">All roles</option>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
        <select className="input" value={inst} onChange={(e) => setInst(e.target.value)} aria-label="Institution">
          <option value="">All institutions</option>
          {data.institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
        <AnimatePresence>
          {filtersOn && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setRole(''); setInst(''); setQuick('all'); setGroup('all'); }}>Clear filters</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="panel" data-tour="user-table">
        <div className="table-wrap">
          <table className="dtable">
            <thead>
              <tr>
                <th className="col-check"><input type="checkbox" className="check" aria-label="Select this page" checked={allOnPage} ref={(el) => { if (el) el.indeterminate = !allOnPage && someOnPage; }} onChange={togglePage} /></th>
                <th aria-sort={ariaSort('name')}><button type="button" onClick={() => sortBy('name')}>Person <Icon name="arrow" size={12} className="sort-ind" /></button></th>
                <th aria-sort={ariaSort('role')}><button type="button" onClick={() => sortBy('role')}>Role <Icon name="arrow" size={12} className="sort-ind" /></button></th>
                <th>Organisation</th>
                <th aria-sort={ariaSort('status')}><button type="button" onClick={() => sortBy('status')}>Status <Icon name="arrow" size={12} className="sort-ind" /></button></th>
                <th aria-sort={ariaSort('last_login')}><button type="button" onClick={() => sortBy('last_login')}>Last sign-in <Icon name="arrow" size={12} className="sort-ind" /></button></th>
                <th className="col-actions"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {rows.map((u, i) => {
                  const self = me?.id === u.id;
                  const prot = u.role === 'superadmin' && !self;
                  return (
                    <motion.tr key={u.id} layout="position" className={selected.has(u.id) ? 'is-selected' : ''}
                      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { ...spring.snappy, delay: Math.min(i, 12) * 0.015 } }} exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}>
                      <td className="col-check"><input type="checkbox" className="check" aria-label={`Select ${u.full_name}`} checked={selected.has(u.id)} onChange={() => toggle(u.id)} /></td>
                      <td>
                        <button type="button" className="link-btn who" onClick={() => setViewing(u)}>
                          <span className="avatar-chip" aria-hidden="true">{initials(u.full_name)}</span>
                          <span className="who__text"><strong>{u.full_name}{self && <span className="chip chip--blue" style={{ marginLeft: 6 }}>You</span>}</strong><small>{u.email}</small></span>
                        </button>
                      </td>
                      <td><span className="chip">{ROLE_LABELS[u.role]}</span></td>
                      <td className="muted">{instName(u.institution_id) ?? u.organisation ?? '—'}</td>
                      <td>
                        <span className={`chip ${u.status === 'active' ? 'chip--green' : 'chip--red'}`}><span className="dot" />{u.status === 'active' ? 'Active' : 'Inactive'}</span>
                        {u.must_change_password && <span className="chip chip--amber" style={{ marginLeft: 4 }} title="Must choose a new password">Temp</span>}
                      </td>
                      <td className="muted tabular">{API_ENABLED ? relativeTime(u.last_login) : '—'}</td>
                      <td className="col-actions">
                        <Menu label={`Actions for ${u.full_name}`} trigger={(p) => <button type="button" className="icon-btn" aria-label={`Actions for ${u.full_name}`} {...p}><Icon name="more" /></button>}>
                          <MenuItem icon={<Icon name="eye" />} onSelect={() => setViewing(u)}>View details</MenuItem>
                          <MenuItem icon={<Icon name="edit" />} onSelect={() => openEdit(u)} disabled={prot}>Edit</MenuItem>
                          {API_ENABLED && <MenuItem icon={<Icon name="mask" />} onSelect={() => openActAs(u.id)} disabled={self || u.role === 'superadmin' || u.status !== 'active'} hint="audited">Act as</MenuItem>}
                          <MenuItem icon={<Icon name="key" />} onSelect={() => setViewing(u)} disabled={self || prot}>Reset password</MenuItem>
                          {API_ENABLED && <MenuItem icon={<Icon name="logout" />} onSelect={() => void runBulk('sign_out', [u.id])} disabled={self || prot}>Sign out everywhere</MenuItem>}
                          <MenuSeparator />
                          <MenuItem icon={<Icon name={u.status === 'active' ? 'pause' : 'play'} />} onSelect={() => void runBulk(u.status === 'active' ? 'deactivate' : 'activate', [u.id])} disabled={self || prot}>{u.status === 'active' ? 'Deactivate' : 'Reactivate'}</MenuItem>
                          <MenuItem icon={<Icon name="trash" />} danger onSelect={() => void removeOne(u)} disabled={self || prot}>Delete</MenuItem>
                        </Menu>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="empty">
            <span className="empty__icon"><Icon name="users" size={24} /></span>
            <h3>{filtersOn ? 'No one matches these filters' : 'No people yet'}</h3>
            <p>{filtersOn ? 'Try fewer words or clear the filters.' : 'Add the first person or import a spreadsheet.'}</p>
            {filtersOn && <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setRole(''); setInst(''); setQuick('all'); setGroup('all'); }}>Clear filters</Button>}
          </div>
        )}
        {filtered.length > 0 && (
          <div className="pager">
            <span className="tabular">{page * PAGE + 1}–{Math.min(filtered.length, page * PAGE + PAGE)} of {filtered.length}</span>
            <div className="pager__btns">
              <button type="button" onClick={() => setPage((p) => p - 1)} disabled={page === 0} aria-label="Previous page">‹</button>
              {Array.from({ length: pages }).slice(Math.max(0, page - 2), Math.max(0, page - 2) + 5).map((_, k) => {
                const n = Math.max(0, page - 2) + k;
                return <button key={n} type="button" className={n === page ? 'is-current' : ''} aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{n + 1}</button>;
              })}
              <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page >= pages - 1} aria-label="Next page">›</button>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div className="bulk-bar" role="toolbar" aria-label="Bulk actions"
            initial={{ y: 80, x: '-50%', opacity: 0, scale: 0.94 }} animate={{ y: 0, x: '-50%', opacity: 1, scale: 1, transition: spring.layer }} exit={{ y: 80, x: '-50%', opacity: 0, transition: spring.exit }}>
            <span className="bulk-bar__count">{selected.size} selected</span>
            <button type="button" onClick={() => void runBulk('activate', [...selected])}><Icon name="play" size={14} /> Activate</button>
            <button type="button" onClick={() => void runBulk('deactivate', [...selected])}><Icon name="pause" size={14} /> Deactivate</button>
            {API_ENABLED && <button type="button" onClick={() => void runBulk('sign_out', [...selected])}><Icon name="logout" size={14} /> Sign out</button>}
            {API_ENABLED && <button type="button" onClick={() => exportView('csv', [...selected])}><Icon name="download" size={14} /> Export</button>}
            <button type="button" className="is-danger" onClick={() => void runBulk('delete', [...selected])}><Icon name="trash" size={14} /> Delete</button>
            <button type="button" className="is-ghost" onClick={() => setSelected(new Set())} aria-label="Clear selection"><Icon name="x" size={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      <PersonDrawer person={viewing} onClose={() => setViewing(null)} onEdit={(u) => { setViewing(null); openEdit(u); }} onDelete={(u) => void removeOne(u)} />
      <PersonFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      {API_ENABLED && <UserImportWizard open={importOpen} onClose={() => setImportOpen(false)} />}
    </div>
  );
}
