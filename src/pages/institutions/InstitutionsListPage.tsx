// ============================================================================
// NBTE TVET Innovation — Institutions List Page
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { CrestWatermark } from '../../components/public/CrestWatermark';
import {
  usePortalData,
  addInstitution,
  updateInstitution,
  deleteInstitution,
} from '../../store/portalStore';
import type { InstitutionRecord } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import type { InstitutionStatus } from '../../types';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

const STATUS_BADGE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary'> = {
  approved_for_submission: 'success',
  proposed: 'info',
  under_review: 'warning',
  suspended: 'danger',
  delisted: 'neutral',
};

const STATUS_OPTIONS: Array<{ value: InstitutionStatus; label: string }> = [
  { value: 'approved_for_submission', label: 'Approved for submission' },
  { value: 'proposed', label: 'Proposed' },
  { value: 'under_review', label: 'Under review' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'delisted', label: 'Delisted' },
];

const EMPTY_FORM = {
  code: '',
  name: '',
  state: '',
  zone: '',
  category: 'Federal Polytechnic',
  ownership: 'Federal',
  status: 'approved_for_submission' as InstitutionStatus,
  status_reason: '',
  desk_officer_name: '',
  desk_officer_designation: 'Desk Officer',
  desk_officer_email: '',
  desk_officer_phone: '',
};

type FormState = typeof EMPTY_FORM;

const STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe',
  'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos',
  'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
  'Taraba', 'Yobe', 'Zamfara',
];

export default function InstitutionsListPage() {
  const data = usePortalData();
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<InstitutionRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.institutions.filter((inst) => {
      const matchStatus = statusFilter === 'all' || inst.status === statusFilter;
      const matchSearch =
        !q ||
        inst.name.toLowerCase().includes(q) ||
        inst.code.toLowerCase().includes(q) ||
        inst.state.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [data.institutions, statusFilter, searchQuery]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  };

  const openEdit = (inst: InstitutionRecord) => {
    setEditing(inst);
    setForm({
      code: inst.code,
      name: inst.name,
      state: inst.state,
      zone: inst.zone,
      category: inst.category,
      ownership: inst.ownership,
      status: inst.status,
      status_reason: inst.status_reason ?? '',
      desk_officer_name: inst.desk_officer_name,
      desk_officer_designation: inst.desk_officer_designation,
      desk_officer_email: inst.desk_officer_email,
      desk_officer_phone: inst.desk_officer_phone,
    });
    setError('');
    setOpen(true);
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      setError('Code and institution name are required.');
      return;
    }
    if (form.status === 'suspended' && !form.status_reason.trim()) {
      setError('A reason is required when an institution is suspended.');
      return;
    }
    if (form.desk_officer_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.desk_officer_email)) {
      setError('Enter a valid desk officer email address.');
      return;
    }
    try {
      if (editing) {
        updateInstitution(editing.id, form);
        toast.success('Institution updated', `${form.name} was saved.`);
      } else {
        addInstitution(form);
        toast.success('Institution added', `${form.name} is now in the registry.`);
      }
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save institution.');
    }
  };

  const remove = async (inst: InstitutionRecord) => {
    if (!(await confirmDialog({ title: `Remove ${inst.name}?`, body: 'The institution leaves the registry. This cannot be undone.', tone: 'danger', confirmLabel: 'Remove institution', typeToConfirm: inst.code || inst.name }))) return;
    deleteInstitution(inst.id);
    toast.warning('Institution removed', `${inst.name} was removed from the registry.`);
  };

  return (
    <div className="institutions-list-page">
      <section className="page-hero reveal-in">
        <div className="page-hero__bg" aria-hidden="true" />
        <CrestWatermark className="page-hero__crest" />
        <div className="page-hero__content reveal-in" style={{ animationDelay: '60ms' }}>
          <span className="page-hero__eyebrow">
            <span className="dash-hero__dot" /> TVET institution registry
          </span>
          <h2>Institutions</h2>
          <p>Manage TVET institutions and their portal status</p>
          <div className="page-hero__actions reveal-in" style={{ animationDelay: '120ms' }}>
            <Button variant="primary" data-tour="institution-add" onClick={openAdd}>Add Institution</Button>
          </div>
        </div>
      </section>

      <div className="filters-bar reveal-in" style={{ animationDelay: '60ms' }} data-tour="institution-filters">
        <div className="filter-group">
          <label className="filter-label" htmlFor="inst-status">Status</label>
          <select
            id="inst-status"
            className="input filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All status ({data.institutions.length})</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <div className="filter-group search-group">
          <Input
            label="Search"
            id="inst-search"
            placeholder="Search by name, code or state…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <Card>
        <div className="card-body">
          <div className="table-wrap" data-tour="institution-table">
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Desk officer</th>
                  <th>State</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inst) => (
                  <tr key={inst.id}>
                    <td><span className="mono-code">{inst.code}</span></td>
                    <td>
                      <span className="cell-strong">{inst.name}</span>
                      <span className="cell-sub">{inst.ownership} · {inst.zone} · {inst.category}</span>
                      {inst.status_reason && <span className="cell-sub">{inst.status_reason}</span>}
                    </td>
                    <td>
                      <span className="cell-strong">{inst.desk_officer_name}</span>
                      <span className="cell-sub">{inst.desk_officer_email}</span>
                    </td>
                    <td>{inst.state}</td>
                    <td>
                      <Badge variant={STATUS_BADGE[inst.status] ?? 'neutral'}>
                        {inst.status.replace(/_/g, ' ')}
                      </Badge>
                      <span className="cell-sub">{inst.portal_enabled ? 'Portal enabled' : 'No portal access'}</span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Button variant="subtle" size="sm" onClick={() => openEdit(inst)}>Edit</Button>
                        <Button variant="subtle" size="sm" className="text-danger" onClick={() => remove(inst)}>Remove</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 && (
            <div className="empty-state">
              <p>No institutions match your filters.</p>
              <Button variant="ghost" size="sm" onClick={() => { setStatusFilter('all'); setSearchQuery(''); }}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit institution' : 'Add institution'}
        description={editing ? `Update the registry record for ${editing.name}.` : 'Register a new TVET institution for portal access.'}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="institution-form">
              {editing ? 'Save changes' : 'Add institution'}
            </Button>
          </>
        }
      >
        <form id="institution-form" className="form-grid" onSubmit={save} noValidate>
          {error && <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</div>}
          <Input label="Institution code" id="inst-code" value={form.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="e.g. KDP" required maxLength={8} />
          <Input label="Institution name" id="inst-name" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Kaduna Polytechnic" required />
          <div className="field">
            <label className="field-label" htmlFor="inst-state">State</label>
            <select id="inst-state" className="input" value={form.state} onChange={(e) => set('state', e.target.value)}>
              <option value="">Select state…</option>
              {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <Input label="Geo-political zone" id="inst-zone" value={form.zone} onChange={(e) => set('zone', e.target.value)} placeholder="e.g. North West" />
          <Input label="Category" id="inst-category" value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="e.g. Federal Polytechnic" />
          <div className="field">
            <label className="field-label" htmlFor="inst-ownership">Ownership</label>
            <select id="inst-ownership" className="input" value={form.ownership} onChange={(e) => set('ownership', e.target.value)}>
              <option>Federal</option>
              <option>State</option>
              <option>Private</option>
            </select>
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="inst-status-field">Portal status</label>
            <select id="inst-status-field" className="input" value={form.status} onChange={(e) => set('status', e.target.value as InstitutionStatus)}>
              {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          {form.status !== 'approved_for_submission' && (
            <div className="field field--full">
              <label className="field-label" htmlFor="inst-reason">
                Status reason {form.status === 'suspended' && <span className="required-dot">*</span>}
              </label>
              <textarea
                id="inst-reason"
                className="input"
                rows={2}
                value={form.status_reason}
                onChange={(e) => set('status_reason', e.target.value)}
                placeholder="Why is the institution in this status? Shown to the institution."
              />
            </div>
          )}
          <div className="form-section-head field--full"><h4>Desk officer</h4><p>Q1–Q7 and all desk correspondence use these details.</p></div>
          <Input label="Desk officer name" id="inst-officer" value={form.desk_officer_name} onChange={(e) => set('desk_officer_name', e.target.value)} />
          <Input label="Designation" id="inst-designation" value={form.desk_officer_designation} onChange={(e) => set('desk_officer_designation', e.target.value)} />
          <Input label="Email" id="inst-email" type="email" value={form.desk_officer_email} onChange={(e) => set('desk_officer_email', e.target.value)} />
          <Input label="Telephone" id="inst-phone" value={form.desk_officer_phone} onChange={(e) => set('desk_officer_phone', e.target.value)} />
        </form>
      </Modal>
    </div>
  );
}
