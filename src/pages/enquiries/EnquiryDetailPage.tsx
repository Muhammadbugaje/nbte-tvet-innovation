// ============================================================================
// NBTE TVET Research & Innovation — Enquiry detail
// Consent, routing, hold, response and close outcomes. Every rule is applied
// before the action, and each action writes a message and an audit event.
// ============================================================================

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { EmailPreviewModal } from '../../components/workflow/EmailPreviewModal';
import type { EmailPreview } from '../../components/workflow/EmailPreviewModal';
import {
  closeEnquiry,
  getInstitution,
  getProject,
  holdEnquiry,
  respondToEnquiry,
  routeEnquiry,
  updateEnquiryNotes,
  usePortalData,
} from '../../store/portalStore';
import type { EnquiryStatus } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { canRouteEnquiry, dueDateInDays, needsFollowUp } from '../../rules/enquiry';
import { CLOSE_OUTCOMES } from '../../domain/instrument';

const STATUS_META: Record<EnquiryStatus, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary' }> = {
  new: { label: 'New', variant: 'primary' },
  held: { label: 'Held', variant: 'warning' },
  routed: { label: 'Routed', variant: 'info' },
  responded: { label: 'Responded', variant: 'success' },
  closed: { label: 'Closed', variant: 'neutral' },
};

function formatDate(value?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function EnquiryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const [responseBody, setResponseBody] = useState('');
  const [notes, setNotes] = useState<string | null>(null);
  const [routeOpen, setRouteOpen] = useState(false);
  const [holdOpen, setHoldOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [email, setEmail] = useState<EmailPreview | null>(null);
  const [institutionId, setInstitutionId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [holdNote, setHoldNote] = useState('');
  const [outcome, setOutcome] = useState('');
  const [closeNote, setCloseNote] = useState('');

  const enquiry = useMemo(
    () => data.enquiries.find((e) => e.id === id || e.reference === id),
    [data.enquiries, id],
  );

  const isPartner = user?.role === 'industry_partner';
  const partnerOwns =
    !!enquiry && enquiry.email.toLowerCase() === (user?.email ?? '').toLowerCase();

  const project = useMemo(
    () => (enquiry?.project_id ? getProject(enquiry.project_id) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enquiry?.project_id, data.projects],
  );

  if (!enquiry || (isPartner && !partnerOwns)) {
    return (
      <div className="empty-state" style={{ minHeight: '50vh' }}>
        <h2>Enquiry not found</h2>
        <p>This enquiry may have been removed, or it is not one of your submissions.</p>
        <Button variant="primary" onClick={() => navigate('/enquiries')}>Back to enquiries</Button>
      </div>
    );
  }

  const isInstitution = user?.role === 'institution_desk_officer';
  const isOfficer = ['superadmin', 'nbte_desk_officer', 'ir_officer'].includes(user?.role ?? '');
  const routeCheck = canRouteEnquiry(enquiry, project ?? null);
  const overdue = enquiry.response_due_at && enquiry.status === 'routed' && new Date(enquiry.response_due_at).getTime() < Date.now();
  const institutions = data.institutions.filter((i) => i.status === 'approved_for_submission');

  const openRoute = () => {
    setInstitutionId(enquiry.routed_to_id ?? project?.institution_id ?? institutions[0]?.id ?? '');
    setDueAt(enquiry.response_due_at ?? dueDateInDays(data.settings.defaultEnquiryDays));
    setRouteOpen(true);
  };

  const doRoute = () => {
    if (!institutionId) {
      toast.error('Routing blocked', 'Choose an institution.');
      return;
    }
    try {
      const institution = getInstitution(institutionId);
      routeEnquiry(enquiry.id, institutionId, dueAt, enquiry.ir_notes, user?.full_name ?? 'IR Officer');
      setRouteOpen(false);
      setEmail({
        template: 'Enquiry routed to institution',
        to: institution?.desk_officer_email ?? 'desk@institution.edu.ng',
        subject: `Industry enquiry ${enquiry.reference} — response due ${dueAt}`,
        body: [
          `Dear ${institution?.desk_officer_name ?? 'Desk Officer'},`,
          '',
          `An industry enquiry has been routed to ${institution?.name ?? 'your institution'}.`,
          '',
          `Reference: ${enquiry.reference}`,
          `Partner: ${enquiry.partner_name}, ${enquiry.organisation}`,
          `Email: ${enquiry.email}`,
          `Telephone: ${enquiry.phone || 'not supplied'}`,
          `Related project: ${enquiry.project_title ?? 'no specific project'} (${enquiry.project_ref ?? '—'})`,
          `Response due: ${dueAt}`,
          '',
          'Partner message:',
          enquiry.message,
          '',
          'Please reply through the portal. The partner consented to their details being shared with your institution.',
          '',
          'NBTE Research & Innovation Portal',
        ].join('\n'),
      });
      toast.success('Enquiry routed', `${enquiry.reference} was sent to ${institution?.name}.`);
    } catch (err) {
      toast.error('Routing blocked', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const doHold = () => {
    try {
      holdEnquiry(enquiry.id, holdNote || enquiry.ir_notes, user?.full_name ?? 'IR Officer');
      setHoldOpen(false);
      toast.info('Enquiry held', 'It stays in the queue until you are ready to route it.');
    } catch (err) {
      toast.error('Could not hold', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const doClose = () => {
    if (!outcome) {
      toast.error('Close outcome required', 'Choose why the enquiry is being closed.');
      return;
    }
    try {
      closeEnquiry(enquiry.id, outcome, closeNote || enquiry.ir_notes, user?.full_name ?? 'IR Officer');
      setCloseOpen(false);
      toast.success('Enquiry closed', `${enquiry.reference} — ${outcome}.`);
    } catch (err) {
      toast.error('Could not close', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const doRespond = (event: React.FormEvent) => {
    event.preventDefault();
    if (!responseBody.trim()) {
      toast.error('Response required', 'Write the institution response first.');
      return;
    }
    try {
      respondToEnquiry(enquiry.id, responseBody.trim(), user?.full_name ?? 'Institution');
      setResponseBody('');
      setEmail({
        template: 'Institution response to industry enquiry',
        to: enquiry.email,
        subject: `Response to your enquiry ${enquiry.reference}`,
        body: [
          `Dear ${enquiry.partner_name},`,
          '',
          `Thank you for your enquiry to ${enquiry.organisation ? 'the NBTE Research & Innovation Portal' : 'NBTE'}.`,
          `${enquiry.routed_to ?? 'The institution'} has responded:`,
          '',
          responseBody.trim(),
          '',
          `Reference: ${enquiry.reference}`,
          `Related project: ${enquiry.project_title ?? '—'}`,
          '',
          'NBTE Research & Innovation Portal',
        ].join('\n'),
      });
      toast.success('Response recorded', 'The partner will receive a simulated email.');
    } catch (err) {
      toast.error('Could not respond', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const saveNotes = () => {
    updateEnquiryNotes(enquiry.id, notes ?? enquiry.ir_notes);
    toast.info('Notes saved', 'Internal notes are never shown to the partner.');
  };

  return (
    <div className="enquiry-detail-page">
      <div className="page-header page-header--row">
        <div>
          <p className="page-eyebrow">
            <button type="button" className="link-button" onClick={() => navigate('/enquiries')}>Enquiries</button> / {enquiry.reference}
          </p>
          <h1>{enquiry.organisation}</h1>
          <p>{enquiry.partner_name} · {enquiry.email} · {enquiry.reason || 'Reason not stated'} · raised {formatDate(enquiry.created_at)}</p>
        </div>
        <div className="page-header__actions">
          <Badge variant={STATUS_META[enquiry.status].variant}>{STATUS_META[enquiry.status].label}</Badge>
          <Badge variant={enquiry.priority === 'high' ? 'danger' : enquiry.priority === 'low' ? 'neutral' : 'info'}>
            {enquiry.priority} priority
          </Badge>
          {needsFollowUp(enquiry) && <Badge variant="warning">Follow up needed</Badge>}
        </div>
      </div>

      {!enquiry.consent && (
        <div className="alert alert-danger">
          <strong>Consent is missing.</strong> This enquiry cannot be routed to an institution until the partner consents to their details being shared.
        </div>
      )}
      {enquiry.status === 'routed' && overdue && (
        <div className="alert alert-warning">
          <strong>Response overdue.</strong> The institution was due to respond by {formatDate(enquiry.response_due_at)}.
        </div>
      )}

      <div className="enquiry-meta-strip">
        <div><span>Reference</span><strong>{enquiry.reference}</strong></div>
        <div><span>Consent</span><Badge variant={enquiry.consent ? 'success' : 'danger'}>{enquiry.consent ? 'Given' : 'Missing'}</Badge></div>
        <div><span>Routed to</span><strong>{enquiry.routed_to ?? 'Not routed'}</strong></div>
        <div><span>Response due</span><strong>{formatDate(enquiry.response_due_at)}</strong></div>
        <div><span>Close outcome</span><strong>{enquiry.close_outcome ?? '—'}</strong></div>
      </div>

      <div className="detail-layout">
        <div className="detail-section">
          <Card>
            <div className="card-header">
              <div>
                <h3>Partner message</h3>
                <p className="dash-subtle">Received {formatDateTime(enquiry.created_at)}</p>
              </div>
              <Badge variant="info">{enquiry.reference}</Badge>
            </div>
            <div className="enquiry-contact">
              <div><span>Contact</span><strong>{enquiry.partner_name}</strong></div>
              <div><span>Email</span><strong>{enquiry.email}</strong></div>
              <div><span>Telephone</span><strong>{enquiry.phone || 'Not supplied'}</strong></div>
              <div><span>Organisation</span><strong>{enquiry.organisation}</strong></div>
              <div className="enquiry-contact__reason">
                <span>Reason</span>
                <strong>
                  {enquiry.reason || 'Not stated'}
                  {enquiry.reason === 'Other' && enquiry.reason_other ? ` — ${enquiry.reason_other}` : ''}
                </strong>
              </div>
            </div>
            <div className="enquiry-body">
              <p>{enquiry.message}</p>
            </div>
            {enquiry.project_title && !isPartner && (
              <button
                type="button"
                className="related-chip"
                onClick={() => {
                  if (project) navigate(`/projects/${project.id}`);
                }}
              >
                Related: <strong>{enquiry.project_ref}</strong> — {enquiry.project_title}
                {project && <Badge variant={project.status === 'published' ? 'success' : 'warning'}>{project.status.replace(/_/g, ' ')}</Badge>}
              </button>
            )}
            {enquiry.project_title && isPartner && (
              <div className="related-chip">
                Related innovation: <strong>{enquiry.project_title}</strong>
              </div>
            )}
          </Card>

          <Card>
            <div className="card-header">
              <h3>Conversation</h3>
              <Badge variant={enquiry.messages.length ? 'success' : 'neutral'}>{enquiry.messages.length} message{enquiry.messages.length === 1 ? '' : 's'}</Badge>
            </div>
            {enquiry.messages.length === 0 ? (
              <p className="muted">No message has been exchanged yet.</p>
            ) : (
              <div className="conversation">
                {enquiry.messages.map((message, index) => (
                  <div className="conversation__item" key={`${message.created_at}-${index}`}>
                    <span className="conversation__avatar">{message.author.charAt(0)}</span>
                    <div>
                      <div className="conversation__head">
                        <strong>{message.author}</strong>
                        <span>{formatDateTime(message.created_at)}</span>
                      </div>
                      <p>{message.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {enquiry.institution_response && (
              <div className="institution-response">
                <span>Latest institution response</span>
                <p>{enquiry.institution_response}</p>
              </div>
            )}
          </Card>

          {isInstitution && enquiry.routed_to_id === user?.institution_id && (
            <Card>
              <div className="card-header"><h3>Respond to the partner</h3></div>
              <form onSubmit={doRespond} noValidate>
                <div className="field">
                  <label className="field-label" htmlFor="enquiry-response">Institution response</label>
                  <textarea
                    id="enquiry-response"
                    className="input"
                    value={responseBody}
                    onChange={(e) => setResponseBody(e.target.value)}
                    placeholder="Answer the partner's question, state what you can offer and the next step."
                    rows={6}
                  />
                </div>
                <div className="form-actions">
                  <Button variant="ghost" type="button" onClick={() => navigate('/enquiries')}>Cancel</Button>
                  <Button variant="primary" type="submit">Send response</Button>
                </div>
              </form>
            </Card>
          )}
        </div>

        <div className="detail-section">
          {isOfficer && (
            <Card>
              <div className="card-header"><h3>Routing controls</h3></div>
              <div className="route-status">
                <Badge variant={routeCheck.allowed ? 'success' : 'warning'}>
                  {routeCheck.allowed ? 'Ready to route' : 'Routing blocked'}
                </Badge>
                <p>{routeCheck.message}</p>
              </div>
              <div className="stack-actions">
                <Button variant="primary" block onClick={openRoute} disabled={!routeCheck.allowed}>
                  Route to an institution
                </Button>
                <Button variant="ghost" block onClick={() => setHoldOpen(true)} disabled={['closed', 'routed', 'responded'].includes(enquiry.status)}>
                  Hold for more information
                </Button>
                <Button variant="ghost" block onClick={() => setCloseOpen(true)} disabled={enquiry.status === 'closed'}>
                  Close enquiry
                </Button>
                {enquiry.status === 'routed' && (
                  <Button variant="ghost" block onClick={() => setEmail({
                    template: 'Reminder — institution response due',
                    to: getInstitution(enquiry.routed_to_id ?? '')?.desk_officer_email ?? 'desk@institution.edu.ng',
                    subject: `Reminder: ${enquiry.reference} response due ${formatDate(enquiry.response_due_at)}`,
                    body: `Dear Desk Officer,\n\nThe industry enquiry ${enquiry.reference} from ${enquiry.organisation} is still awaiting your response.\n\nResponse due: ${formatDate(enquiry.response_due_at)}\n\nPlease reply through the portal.\n\nNBTE Research & Innovation Portal`,
                  })}>
                    Preview reminder email
                  </Button>
                )}
              </div>
              <p className="field-hint">Routing is allowed only when the project is Published, consent is recorded and the enquiry has not already been routed.</p>
            </Card>
          )}

          {isOfficer && (
            <Card>
              <div className="card-header"><h3>Internal notes</h3><Badge variant="warning">Never public</Badge></div>
              <textarea
                className="input"
                rows={4}
                value={notes ?? enquiry.ir_notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Verification steps, call notes, next action…"
              />
              <Button variant="ghost" block onClick={saveNotes} style={{ marginTop: '0.5rem' }}>Save notes</Button>
            </Card>
          )}

          <Card>
            <div className="card-header"><h3>Related project</h3></div>
            {project ? (
              <div className="related-list">
                <button type="button" className="related-item related-item--button" onClick={() => navigate(`/projects/${project.id}`)}>
                  <span className="related__ref mono-code">{project.project_ref}</span>
                  <span className="related__title">{project.title}</span>
                  <Badge variant={project.status === 'published' ? 'success' : 'warning'}>{project.status.replace(/_/g, ' ')}</Badge>
                </button>
              </div>
            ) : (
              <p className="muted">This enquiry is not linked to a project.</p>
            )}
            <p className="dash-subtle">Only enquiries linked to a Published project may be routed.</p>
          </Card>

          <Card>
            <div className="card-header"><h3>Requester details</h3></div>
            <div className="meta-grid">
              <div className="meta-item"><span>Partner</span><strong>{enquiry.partner_name}</strong></div>
              <div className="meta-item"><span>Organisation</span><strong>{enquiry.organisation}</strong></div>
              <div className="meta-item"><span>Email</span><strong>{enquiry.email}</strong></div>
              <div className="meta-item"><span>Telephone</span><strong>{enquiry.phone || '—'}</strong></div>
              <div className="meta-item"><span>Consent</span><strong>{enquiry.consent ? 'Given' : 'Missing'}</strong></div>
              <div className="meta-item"><span>Priority</span><strong>{enquiry.priority}</strong></div>
            </div>
          </Card>
        </div>
      </div>

      <Modal open={routeOpen} onClose={() => setRouteOpen(false)} title="Route this enquiry" description="The partner's name and contact details are shared with the chosen institution only." size="md">
        <div className="form-grid">
          <div className="field field--full">
            <label className="field-label" htmlFor="route-inst">Institution</label>
            <select id="route-inst" className="input" value={institutionId} onChange={(e) => setInstitutionId(e.target.value)}>
              {institutions.map((institution) => (
                <option key={institution.id} value={institution.id}>{institution.name} ({institution.code})</option>
              ))}
            </select>
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="route-due">Response due date</label>
            <input id="route-due" className="input" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            <span className="field-hint">Default is {data.settings.defaultEnquiryDays} days after routing.</span>
          </div>
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setRouteOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doRoute}>Route and preview email</Button>
        </div>
      </Modal>

      <Modal open={holdOpen} onClose={() => setHoldOpen(false)} title="Hold this enquiry" description="The enquiry stays in the queue and is not routed to anyone." size="md">
        <div className="field">
          <label className="field-label" htmlFor="hold-note">Reason for holding</label>
          <textarea id="hold-note" className="input" rows={3} value={holdNote} onChange={(e) => setHoldNote(e.target.value)} placeholder="e.g. waiting for company registration documents…" />
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setHoldOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doHold}>Hold enquiry</Button>
        </div>
      </Modal>

      <Modal open={closeOpen} onClose={() => setCloseOpen(false)} title="Close this enquiry" description="Choose an outcome. A closed enquiry cannot be routed later." size="md">
        <div className="form-grid">
          <div className="field field--full">
            <label className="field-label" htmlFor="close-outcome">Close outcome</label>
            <select id="close-outcome" className="input" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="">Choose an outcome…</option>
              {CLOSE_OUTCOMES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="close-note">Notes</label>
            <textarea id="close-note" className="input" rows={3} value={closeNote} onChange={(e) => setCloseNote(e.target.value)} placeholder="Why is the enquiry being closed?" />
          </div>
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setCloseOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doClose} disabled={!outcome}>Close enquiry</Button>
        </div>
      </Modal>

      <EmailPreviewModal open={Boolean(email)} email={email} onClose={() => setEmail(null)} />
    </div>
  );
}
