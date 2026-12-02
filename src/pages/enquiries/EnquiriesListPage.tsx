// ============================================================================
// NBTE TVET Research & Innovation — Industry enquiries
// Consent is recorded before anything is shared. Routing is only possible
// while the linked project is Published. Statuses: New, Held, Routed,
// Responded, Closed.
// ============================================================================

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { usePortalData, addEnquiry } from '../../store/portalStore';
import type { EnquiryStatus } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { needsFollowUp } from '../../rules/enquiry';
import { validateEnquiry } from '../../rules/validation';
import { ENQUIRY_REASONS } from '../../rules/enquiry';

const STATUS_META: Record<EnquiryStatus, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary' }> = {
  new: { label: 'New', variant: 'primary' },
  held: { label: 'Held', variant: 'warning' },
  routed: { label: 'Routed', variant: 'info' },
  responded: { label: 'Responded', variant: 'success' },
  closed: { label: 'Closed', variant: 'neutral' },
};

const TABS: Array<{ key: 'all' | EnquiryStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'held', label: 'Held' },
  { key: 'routed', label: 'Routed' },
  { key: 'responded', label: 'Responded' },
  { key: 'closed', label: 'Closed' },
];

const EMPTY_FORM = {
  project_id: '',
  partner_name: '',
  organisation: '',
  email: '',
  phone: '',
  reason: 'Partnership',
  message: '',
  consent: false,
  priority: 'normal' as 'low' | 'normal' | 'high',
};

function formatDate(value?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function EnquiriesListPage() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const [status, setStatus] = useState<'all' | EnquiryStatus>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<string[]>([]);

  const isInstitution = user?.role === 'institution_desk_officer';
  const isPartner = user?.role === 'industry_partner';
  const canCreate = ['superadmin', 'nbte_desk_officer', 'ir_officer'].includes(user?.role ?? '');

  const scoped = useMemo(() => {
    if (isPartner) {
      return data.enquiries.filter(
        (e) => e.email.toLowerCase() === (user?.email ?? '').toLowerCase(),
      );
    }
    if (!isInstitution) return data.enquiries;
    return data.enquiries.filter((e) => e.routed_to_id === user?.institution_id);
  }, [data.enquiries, isInstitution, isPartner, user?.institution_id, user?.email]);

  const counts = useMemo(() => {
    const base: Record<'all' | EnquiryStatus, number> = {
      all: scoped.length, new: 0, held: 0, routed: 0, responded: 0, closed: 0,
    };
    scoped.forEach((e) => { base[e.status] += 1; });
    return base;
  }, [scoped]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped
      .filter((e) => status === 'all' || e.status === status)
      .filter(
        (e) =>
          !q ||
          e.reference.toLowerCase().includes(q) ||
          e.organisation.toLowerCase().includes(q) ||
          e.partner_name.toLowerCase().includes(q) ||
          (e.project_title ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [scoped, status, query]);

  const publicProjects = data.projects.filter((p) => p.status === 'published');

  const set = <K extends keyof typeof EMPTY_FORM>(key: K, value: (typeof EMPTY_FORM)[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = validateEnquiry({
      partnerName: form.partner_name,
      organisation: form.organisation,
      email: form.email,
      phone: form.phone,
      reason: form.reason,
      message: form.message,
      consent: form.consent,
    });
    if (found.length) {
      setErrors(found);
      return;
    }
    try {
      const enquiry = addEnquiry({
        project_id: form.project_id || undefined,
        partner_name: form.partner_name,
        organisation: form.organisation,
        email: form.email,
        phone: form.phone,
        reason: form.reason,
        message: form.message,
        consent: form.consent,
        priority: form.priority,
      });
      toast.success('Enquiry logged', `${enquiry.reference} is now in the routing queue.`);
      setForm(EMPTY_FORM);
      setErrors([]);
      setOpen(false);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'The enquiry could not be saved.']);
    }
  };

  return (
    <div className="enquiries-list-page">
      <div className="page-header page-header--row">
        <div>
          <p className="page-eyebrow">Industry linkage</p>
          <h1>{isPartner ? 'My enquiries' : isInstitution ? 'Enquiries routed to you' : 'Industry enquiries'}</h1>
          <p>
            {isPartner
              ? 'Enquiries you sent about published innovations. Only your own submissions appear here.'
              : isInstitution
                ? 'Partners whose details were shared with your institution after consent. Respond by the due date.'
                : 'Log, hold and route industry enquiries. Routing requires consent and a published project.'}
          </p>
        </div>
        <div className="page-header__actions">
          {canCreate && (
            <Button variant="primary" data-tour="enquiry-new" onClick={() => { setErrors([]); setOpen(true); }}>
              Log an enquiry
            </Button>
          )}
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item"><span>New</span><strong>{counts.new}</strong><small>Awaiting triage</small></div>
        <div className="stat-strip__item"><span>Routed</span><strong>{counts.routed}</strong><small>{scoped.filter((e) => needsFollowUp(e)).length} need{scoped.filter((e) => needsFollowUp(e)).length === 1 ? 's' : ''} a follow-up</small></div>
        <div className="stat-strip__item"><span>Responded</span><strong>{counts.responded}</strong><small>Institution replied</small></div>
        <div className="stat-strip__item"><span>Held or closed</span><strong>{counts.held + counts.closed}</strong><small>Not moving</small></div>
      </div>

      <div className="filters-bar">
        <div className="segmented segmented--inline" role="tablist" aria-label="Enquiry status" data-tour="enquiry-status">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={status === tab.key}
              className={status === tab.key ? 'is-active' : ''}
              onClick={() => setStatus(tab.key)}
            >
              {tab.label} <span>{counts[tab.key]}</span>
            </button>
          ))}
        </div>
        <div className="filter-group search-group">
          <label className="visually-hidden" htmlFor="enquiry-search">Search enquiries</label>
          <input
            id="enquiry-search"
            className="input"
            placeholder="Search reference, partner, organisation or project…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <Card>
        <div className="table-wrap" data-tour="enquiry-table">
          <table className="table table--clickable">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Partner</th>
                <th>Related project</th>
                <th>Consent</th>
                <th>Status</th>
                <th>Routed to</th>
                <th>Response due</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => {
                const late =
                  e.response_due_at &&
                  ['routed'].includes(e.status) &&
                  new Date(e.response_due_at).getTime() < Date.now();
                return (
                  <tr key={e.id} onClick={() => navigate(`/enquiries/${e.id}`)}>
                    <td>
                      <span className="mono-code">{e.reference}</span>
                      <span className="cell-sub">{formatDate(e.created_at)}</span>
                    </td>
                    <td>
                      <span className="cell-strong">{e.organisation}</span>
                      <span className="cell-sub">{e.partner_name} · {e.reason ?? e.email}</span>
                    </td>
                    <td>
                      {e.project_title ? (
                        <>
                          <span className="cell-strong">{e.project_title}</span>
                          <span className="cell-sub mono-code">{e.project_ref}</span>
                        </>
                      ) : (
                        <span className="muted">No project</span>
                      )}
                    </td>
                    <td>
                      <Badge variant={e.consent ? 'success' : 'danger'}>{e.consent ? 'Given' : 'Missing'}</Badge>
                    </td>
                    <td>
                      <div className="badge-row">
                        <Badge variant={STATUS_META[e.status].variant}>{STATUS_META[e.status].label}</Badge>
                        {needsFollowUp(e) && <Badge variant="warning">Follow up</Badge>}
                      </div>
                    </td>
                    <td>{e.routed_to ?? <span className="muted">Not routed</span>}</td>
                    <td>
                      {e.response_due_at ? (
                        <Badge variant={late ? 'danger' : 'info'}>{formatDate(e.response_due_at)}</Badge>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="empty-state"><h3>No enquiries here</h3><p>No enquiry matches the current tab and search.</p></div>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Log an industry enquiry"
        description="Record the partner's details and explicit consent. Nothing is shared until the enquiry is routed."
        size="lg"
      >
        <form id="enquiry-form" className="form-grid" onSubmit={submit} noValidate>
          {errors.length > 0 && (
            <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>
              <ul className="blocker-list">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
            </div>
          )}
          <div className="field">
            <label className="field-label" htmlFor="enq-partner">Contact person <span className="required-dot">*</span></label>
            <input id="enq-partner" className="input" value={form.partner_name} onChange={(e) => set('partner_name', e.target.value)} placeholder="Full name" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="enq-org">Organisation <span className="required-dot">*</span></label>
            <input id="enq-org" className="input" value={form.organisation} onChange={(e) => set('organisation', e.target.value)} placeholder="Company or agency" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="enq-email">Email <span className="required-dot">*</span></label>
            <input id="enq-email" className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="name@company.com" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="enq-phone">Telephone</label>
            <input id="enq-phone" className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+234…" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="enq-reason">Reason <span className="required-dot">*</span></label>
            <select id="enq-reason" className="input" value={form.reason} onChange={(e) => set('reason', e.target.value)}>
              {ENQUIRY_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="enq-project">Related published project</label>
            <select id="enq-project" className="input" value={form.project_id} onChange={(e) => set('project_id', e.target.value)}>
              <option value="">No specific project</option>
              {publicProjects.map((p) => (
                <option key={p.id} value={p.id}>{p.institution_name} — {p.title}</option>
              ))}
            </select>
            <span className="field-hint">Routing is only allowed while the linked project is Published.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="enq-priority">Priority</label>
            <select id="enq-priority" className="input" value={form.priority} onChange={(e) => set('priority', e.target.value as 'low' | 'normal' | 'high')}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="enq-message">Message <span className="required-dot">*</span></label>
            <textarea id="enq-message" className="input" rows={5} value={form.message} onChange={(e) => set('message', e.target.value)} placeholder="What does the partner want? Include the specific ask." />
            <span className="field-hint">{form.message.trim().length}/1500 characters · minimum 20</span>
          </div>
          <label className="declaration field--full">
            <input type="checkbox" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} />
            <span>The partner consents to their name and contact details being shared with the relevant institution.</span>
          </label>
        </form>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="enquiry-form">Save enquiry</Button>
        </div>
      </Modal>
    </div>
  );
}
