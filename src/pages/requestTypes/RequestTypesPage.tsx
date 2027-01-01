// ============================================================================
// NBTE TVET Innovation — Request Types
// The catalogue of submissions and service requests the portal accepts.
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import {
  addRequestType,
  deleteRequestType,
  toggleRequestType,
  updateRequestType,
  usePortalData,
} from '../../store/portalStore';
import type { RequestTypeRecord } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

const GROUPS: Array<RequestTypeRecord['group']> = ['Submission', 'Registry', 'Industry', 'Support', 'Access'];

const GROUP_BADGE: Record<RequestTypeRecord['group'], 'info' | 'success' | 'warning' | 'neutral' | 'primary'> = {
  Submission: 'primary',
  Registry: 'success',
  Industry: 'warning',
  Support: 'neutral',
  Access: 'info',
};

const EMPTY_FORM = {
  code: '',
  name: '',
  description: '',
  group: 'Support' as RequestTypeRecord['group'],
  sla_days: 7,
  requires_approval: true,
  active: true,
};

type FormState = typeof EMPTY_FORM;

export default function RequestTypesPage() {
  const data = usePortalData();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RequestTypeRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.requestTypes.filter((r) => {
      const matchGroup = group === 'all' || r.group === group;
      const matchQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q);
      return matchGroup && matchQuery;
    });
  }, [data.requestTypes, query, group]);

  const counts = useMemo(
    () => ({
      total: data.requestTypes.length,
      active: data.requestTypes.filter((r) => r.active).length,
      approval: data.requestTypes.filter((r) => r.requires_approval).length,
      avgSla: data.requestTypes.length
        ? Math.round(
            data.requestTypes.reduce((sum, r) => sum + r.sla_days, 0) / data.requestTypes.length,
          )
        : 0,
    }),
    [data.requestTypes],
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  };

  const openEdit = (record: RequestTypeRecord) => {
    setEditing(record);
    setForm({
      code: record.code,
      name: record.name,
      description: record.description,
      group: record.group,
      sla_days: record.sla_days,
      requires_approval: record.requires_approval,
      active: record.active,
    });
    setError('');
    setOpen(true);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      setError('Code and name are required.');
      return;
    }
    try {
      if (editing) {
        updateRequestType(editing.id, form);
        toast.success('Request type updated', form.name);
      } else {
        addRequestType(form);
        toast.success('Request type created', form.name);
      }
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save request type.');
    }
  };

  const remove = async (record: RequestTypeRecord) => {
    if (!(await confirmDialog({ title: `Delete the request type “${record.name}”?`, body: 'Partners can no longer choose it for new enquiries.', tone: 'danger', confirmLabel: 'Delete' }))) return;
    deleteRequestType(record.id);
    toast.warning('Request type deleted', record.name);
  };

  return (
    <div className="management-page request-types-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Request Types</h1>
          <p>Define every submission and service request the portal accepts, with SLAs and approvals.</p>
        </div>
        <div className="page-header__actions">
          <Button variant="primary" data-tour="rt-new" onClick={openAdd}>New request type</Button>
        </div>
      </div>

      <div className="summary-strip" data-tour="rt-summary">
        <div className="summary-strip__item">
          <span>Total types</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Active</span>
          <strong>{counts.active}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Require approval</span>
          <strong>{counts.approval}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Average SLA</span>
          <strong>{counts.avgSla}d</strong>
        </div>
      </div>

      <div className="management-toolbar">
        <Input
          label="Search"
          id="request-type-search"
          placeholder="Search by name, code or description…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="management-toolbar__actions">
          <label className="filter-label" htmlFor="request-group">Group</label>
          <select
            id="request-group"
            className="input filter-select"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="all">All groups</option>
            {GROUPS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>
      </div>

      <Card>
        <div className="table-wrap" data-tour="rt-table">
          <table className="table management-table">
            <thead>
              <tr>
                <th>Request type</th>
                <th>Group</th>
                <th>SLA</th>
                <th>Approval</th>
                <th>Status</th>
                <th className="cell-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((record) => (
                <tr key={record.id}>
                  <td>
                    <span className="cell-strong">{record.name}</span>
                    <span className="cell-sub"><span className="mono-code">{record.code}</span> · {record.description}</span>
                  </td>
                  <td><Badge variant={GROUP_BADGE[record.group]}>{record.group}</Badge></td>
                  <td><span className="sla-chip">{record.sla_days} days</span></td>
                  <td>
                    <Badge variant={record.requires_approval ? 'warning' : 'neutral'}>
                      {record.requires_approval ? 'Required' : 'Automatic'}
                    </Badge>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`status-toggle ${record.active ? 'is-on' : ''}`}
                      onClick={() => {
                        toggleRequestType(record.id);
                        toast.info('Status changed', `${record.name} is now ${record.active ? 'inactive' : 'active'}.`);
                      }}
                      aria-pressed={record.active}
                    >
                      <span className="status-toggle__dot" />
                      {record.active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="cell-actions">
                    <div className="row-actions">
                      <Button variant="subtle" size="sm" onClick={() => openEdit(record)}>Edit</Button>
                      <Button variant="subtle" size="sm" className="text-danger" onClick={() => remove(record)}>Delete</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="empty-state">
            <p>No request types match your filters.</p>
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setGroup('all'); }}>Clear filters</Button>
          </div>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit request type' : 'New request type'}
        description="Describe the request, how quickly it should be handled, and whether approval is needed."
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="request-type-form">
              {editing ? 'Save changes' : 'Create request type'}
            </Button>
          </>
        }
      >
        <form id="request-type-form" className="form-grid" onSubmit={save} noValidate>
          {error && <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</div>}
          <Input label="Code" id="rt-code" value={form.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="REQ-…" maxLength={16} required />
          <div className="field">
            <label className="field-label" htmlFor="rt-group">Group</label>
            <select id="rt-group" className="input" value={form.group} onChange={(e) => set('group', e.target.value as RequestTypeRecord['group'])}>
              {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field field--full">
            <Input label="Name" id="rt-name" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Publication request" required />
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="rt-description">Description</label>
            <textarea id="rt-description" className="input" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="What the request is for and who can raise it." />
          </div>
          <Input label="SLA (days)" id="rt-sla" type="number" min={1} max={90} value={form.sla_days} onChange={(e) => set('sla_days', Number(e.target.value))} />
          <div className="field">
            <label className="field-label" htmlFor="rt-approval">Approval</label>
            <select id="rt-approval" className="input" value={form.requires_approval ? 'yes' : 'no'} onChange={(e) => set('requires_approval', e.target.value === 'yes')}>
              <option value="yes">Requires approval</option>
              <option value="no">Automatic</option>
            </select>
          </div>
          <div className="field field--full">
            <label className="check-row">
              <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} />
              <span>Active — available for new requests</span>
            </label>
          </div>
        </form>
      </Modal>
    </div>
  );
}
