// ============================================================================
// NBTE TVET Innovation — Industry Partners Management
// NBTE manages industry partner accounts: approve, activate, deactivate.
// NBTE remains middle-man: every industry contact request is visible to NBTE.
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { usePortalData, addUser, updateUser, deleteUser } from '../../store/portalStore';
import { ROLE_LABELS } from '../../store/authStore';
import type { UserRecord } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

const EMPTY_FORM = {
  full_name: '',
  email: '',
  password: '',
  status: 'active' as 'active' | 'inactive',
};

type FormState = typeof EMPTY_FORM;

export default function IndustryPartnersPage() {
  const data = usePortalData();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const partners = data.users.filter((u) => u.role === 'industry_partner');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return partners.filter((u) => {
      const matchStatus = statusFilter === 'all' || u.status === statusFilter;
      const matchQuery =
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [partners, query, statusFilter]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.email.trim()) {
      setError('Organisation name and email are required.');
      return;
    }
    try {
      addUser({
        email: form.email.trim(),
        full_name: form.full_name.trim(),
        role: 'industry_partner',
        status: form.status,
        password: form.password || 'partner123',
      });
      toast.success('Industry partner added', `${form.full_name} can now sign in.`);
      setOpen(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add partner.');
    }
  };

  const save = () => {
    if (!editing) return;
    try {
      updateUser(editing.id, {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        status: form.status,
        ...(form.password ? { password: form.password } : {}),
      });
      toast.success('Partner updated', `${form.full_name} details saved.`);
      setOpen(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update partner.');
    }
  };

  const toggleStatus = (u: UserRecord) => {
    updateUser(u.id, { status: u.status === 'active' ? 'inactive' : 'active' });
    toast.info('Status changed', `${u.full_name} is now ${u.status === 'active' ? 'inactive' : 'active'}.`);
  };

  const remove = async (u: UserRecord) => {
    if (!(await confirmDialog({ title: `Remove ${u.full_name}?`, body: 'Their partner account and sign-in are removed.', tone: 'danger', confirmLabel: 'Remove partner' }))) return;
    deleteUser(u.id);
    toast.warning('Partner removed', `${u.full_name} can no longer sign in.`);
  };

  return (
    <div className="industry-partners-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Industry Partners</h1>
          <p>Industry organisations with portal accounts. NBTE approves and manages all access.</p>
        </div>
        <div className="page-header__actions">
          <Button variant="primary" onClick={() => { setEditing(null); setForm(EMPTY_FORM); setOpen(true); }}>
            Add partner
          </Button>
        </div>
      </div>

      <div className="filters-bar">
        <div className="filter-group">
          <label className="filter-label">Status</label>
          <select id="partner-status" className="input filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div className="filter-group search-group">
          <Input id="partner-search" label="Search" placeholder="Search by organisation or email…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <Card>
        <div className="card-body">
          <div className="table-wrap">
            <table className="table table--clickable">
              <thead>
                <tr>
                  <th>Organisation</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Contact requests</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const requestCount = data.enquiries.filter((e) => e.partner_name === u.full_name).length;
                  return (
                    <tr key={u.id}>
                      <td>
                        <span className="cell-strong">{u.full_name}</span>
                      </td>
                      <td><span className="mono-code">{u.email}</span></td>
                      <td>
                        <Badge variant={u.status === 'active' ? 'success' : 'neutral'}>{u.status}</Badge>
                      </td>
                      <td>{requestCount}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={u.status === 'active'}
                            className={`perm-toggle ${u.status === 'active' ? 'is-on' : ''}`}
                            onClick={() => toggleStatus(u)}
                            aria-label={`${u.full_name} account status`}
                          />
                          <Button variant="subtle" size="sm" onClick={() => { setEditing(u); setForm({ full_name: u.full_name, email: u.email, password: '', status: u.status }); setOpen(true); }}>
                            Edit
                          </Button>
                          <Button variant="subtle" size="sm" className="text-danger" onClick={() => remove(u)}>
                            Remove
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
              <p>No industry partners found.</p>
              <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setStatusFilter('all'); }}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit industry partner' : 'Add industry partner'}
        description={editing ? `Manage ${editing.full_name}'s account.` : 'Create an industry partner account. NBTE controls access.'}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="partner-form">{editing ? 'Save changes' : 'Add partner'}</Button>
          </>
        }
      >
        <form id="partner-form" className="form-grid" onSubmit={editing ? (e) => { e.preventDefault(); save(); } : submit} noValidate>
          {error && <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</div>}
          <div className="field field--full">
            <label className="field-label" htmlFor="partner-full-name">Organisation name</label>
            <Input id="partner-full-name" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="e.g. PowerGrid Solutions" required />
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="partner-email">Email</label>
            <Input id="partner-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="contact@company.com" required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="partner-password">Password (leave blank to keep)</label>
            <Input id="partner-password" type="password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="••••••••" />
          </div>
          <div className="field field--full">
            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', cursor: 'pointer' }}>
              <input type="checkbox" checked={form.status === 'active'} onChange={(e) => set('status', e.target.checked ? 'active' : 'inactive')} />
              Account active (can sign in)
            </label>
          </div>
        </form>
      </Modal>

      <div className="dash-note" style={{ marginTop: 'var(--space-6)' }}>
        <span className="dash-note__icon" aria-hidden="true">i</span>
        NBTE remains middle-man: every contact request from an industry partner is recorded and
        visible to NBTE before any connection to an institution is made.
      </div>
    </div>
  );
}
