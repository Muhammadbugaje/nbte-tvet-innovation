// ============================================================================
// NBTE TVET Innovation — Users List Page
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { usePortalData, addUser, updateUser, deleteUser } from '../../store/portalStore';
import type { UserRecord } from '../../store/portalStore';
import { auth, ROLE_LABELS } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import type { UserRole } from '../../types';

const ROLE_BADGE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary'> = {
  superadmin: 'danger',
  nbte_desk_officer: 'info',
  ir_officer: 'warning',
  review_committee: 'success',
  ict_publisher: 'primary',
  institution_desk_officer: 'neutral',
};

const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

const EMPTY_FORM = {
  full_name: '',
  email: '',
  role: 'institution_desk_officer' as UserRole,
  institution_id: '',
  password: '',
  status: 'active' as 'active' | 'inactive',
};

type FormState = typeof EMPTY_FORM;

export default function UsersListPage() {
  const data = usePortalData();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.users.filter((u) => {
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchQuery = !q || u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [data.users, query, roleFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  };

  const openEdit = (user: UserRecord) => {
    setEditing(user);
    setForm({
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      institution_id: user.institution_id ?? '',
      password: '',
      status: user.status,
    });
    setError('');
    setOpen(true);
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.email.trim()) {
      setError('Name and email are required.');
      return;
    }
    try {
      if (editing) {
        updateUser(editing.id, {
          full_name: form.full_name,
          email: form.email,
          role: form.role,
          institution_id: form.institution_id || undefined,
          status: form.status,
          ...(form.password ? { password: form.password } : {}),
        });
        auth.refresh();
        toast.success('User updated', `${form.full_name}'s account was saved.`);
      } else {
        addUser({
          full_name: form.full_name,
          email: form.email,
          role: form.role,
          institution_id: form.institution_id || undefined,
          status: form.status,
          password: form.password || 'password123',
        });
        toast.success('User added', `${form.full_name} can now sign in.`);
      }
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save user.');
    }
  };

  const toggleStatus = (user: UserRecord) => {
    const next = user.status === 'active' ? 'inactive' : 'active';
    updateUser(user.id, { status: next });
    auth.refresh();
    toast.info('Account status changed', `${user.full_name} is now ${next}.`);
  };

  const remove = (user: UserRecord) => {
    if (!window.confirm(`Delete the account for ${user.full_name}?`)) return;
    deleteUser(user.id);
    auth.refresh();
    toast.warning('User deleted', `${user.full_name}'s account was removed.`);
  };

  return (
    <div className="users-list-page">
      <div className="page-header" data-tour="page-header">
        <h1>User Management</h1>
        <p>Manage portal users, roles and access</p>
      </div>

      <div className="filters-bar" data-tour="user-filters">
        <div className="filter-group">
          <label className="filter-label" htmlFor="user-role">Role</label>
          <select id="user-role" className="input filter-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="all">All roles ({data.users.length})</option>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
        </div>
        <div className="filter-group search-group">
          <Input
            label="Search"
            id="user-search"
            placeholder="Search by name or email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button variant="primary" data-tour="user-add" onClick={openAdd}>Add User</Button>
      </div>

      <Card>
        <div className="card-body">
          <div className="table-wrap" data-tour="user-table">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const self = auth.user?.id === u.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <span className="cell-strong">{u.full_name}</span>
                        {self && <span className="cell-sub">You</span>}
                      </td>
                      <td>{u.email}</td>
                      <td><Badge variant={ROLE_BADGE[u.role]}>{ROLE_LABELS[u.role]}</Badge></td>
                      <td>
                        <Badge variant={u.status === 'active' ? 'success' : 'neutral'}>{u.status}</Badge>
                      </td>
                      <td>
                        <div className="row-actions">
                          <Button variant="subtle" size="sm" onClick={() => openEdit(u)}>Edit</Button>
                          <Button variant="subtle" size="sm" onClick={() => toggleStatus(u)} disabled={self}>
                            {u.status === 'active' ? 'Disable' : 'Enable'}
                          </Button>
                          <Button variant="subtle" size="sm" className="text-danger" onClick={() => remove(u)} disabled={self}>
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 && (
            <div className="empty-state">
              <p>No users match your filters.</p>
              <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setRoleFilter('all'); }}>Clear filters</Button>
            </div>
          )}
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit user' : 'Add user'}
        description={editing ? `Update ${editing.full_name}'s account.` : 'Create a portal account and assign a role.'}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="user-form">{editing ? 'Save changes' : 'Add user'}</Button>
          </>
        }
      >
        <form id="user-form" className="form-grid" onSubmit={save} noValidate>
          {error && <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</div>}
          <Input label="Full name" id="user-name" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="e.g. Dr. Amina Bello" required />
          <Input label="Email address" id="user-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="name@nbte.gov.ng" required />
          <div className="field">
            <label className="field-label" htmlFor="user-role-field">Role</label>
            <select id="user-role-field" className="input" value={form.role} onChange={(e) => set('role', e.target.value as UserRole)}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="user-status">Status</label>
            <select id="user-status" className="input" value={form.status} onChange={(e) => set('status', e.target.value as 'active' | 'inactive')}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          {form.role === 'institution_desk_officer' && (
            <div className="field field--full">
              <label className="field-label" htmlFor="user-inst">Institution</label>
              <select id="user-inst" className="input" value={form.institution_id} onChange={(e) => set('institution_id', e.target.value)}>
                <option value="">Select institution…</option>
                {data.institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </div>
          )}
          <div className="field field--full">
            <Input
              label={editing ? 'Reset password (optional)' : 'Temporary password'}
              id="user-password"
              type="text"
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              placeholder={editing ? 'Leave blank to keep current password' : 'Defaults to password123'}
              hint="Demo environment — passwords are stored locally in your browser."
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
