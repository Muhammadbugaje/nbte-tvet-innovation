// ============================================================================
// NBTE TVET Research & Innovation — Publication package
// The six-point gate, the exact four public fields, the review record and the
// publish / unpublish controls. Every failed check is shown, never just one.
// ============================================================================

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge, ClearanceBadge, GradeBadge } from '../../components/workflow/Badges';
import { publishProject, requestClearanceUpdate, unpublishProject, usePortalData } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { evaluateGate, getPublicProject } from '../../rules/publication';

function formatDate(value?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function PublicationPackagePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [clearanceOpen, setClearanceOpen] = useState(false);
  const [clearanceNote, setClearanceNote] = useState('');

  const project = useMemo(
    () => data.projects.find((p) => p.id === id || p.project_ref === id),
    [data.projects, id],
  );

  if (!project) {
    return (
      <div className="empty-state" style={{ minHeight: '50vh' }}>
        <h2>Project not found</h2>
        <p>The publication package could not be loaded.</p>
        <Button variant="primary" onClick={() => navigate('/projects')}>Back to projects</Button>
      </div>
    );
  }

  const gate = evaluateGate(project);
  const publicView = getPublicProject(project);
  const reviews = data.reviews
    .filter((r) => r.project_id === project.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const latest = reviews[0];

  const publish = () => {
    try {
      publishProject(project.id, user?.full_name ?? 'ICT Publisher');
      toast.success('Published to showcase', `${project.project_ref} is now live on the public page.`);
    } catch (err) {
      toast.error('Publication blocked', err instanceof Error ? err.message : 'Unable to publish.');
    }
  };

  const doUnpublish = () => {
    try {
      unpublishProject(project.id, reason, user?.full_name ?? 'ICT Publisher');
      setUnpublishOpen(false);
      setReason('');
      toast.warning('Removed from showcase', 'The project returns to Approved and the reason is recorded.');
    } catch (err) {
      toast.error('Could not unpublish', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const doRequestClearance = () => {
    try {
      requestClearanceUpdate(project.id, clearanceNote, user?.full_name ?? 'ICT Publisher');
      setClearanceOpen(false);
      setClearanceNote('');
      toast.info('Clearance update requested', 'The institution desk officer has been notified. A simulated email preview was recorded.');
    } catch (err) {
      toast.error('Could not send request', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="publication-package-page">
      <div className="page-header page-header--row">
        <div>
          <p className="page-eyebrow">
            <button type="button" className="link-button" onClick={() => navigate('/projects')}>Projects</button> / {project.project_ref || 'Draft'}
          </p>
          <h1>Publication gate</h1>
          <p>{project.title} · {project.institution_name}</p>
        </div>
        <div className="page-header__actions">
          <StatusBadge status={project.status} />
          <Button variant="ghost" size="sm" onClick={() => navigate(`/projects/${project.id}`)}>Project record</Button>
          {project.status === 'published' && (
            <Button variant="ghost" onClick={() => setUnpublishOpen(true)}>Unpublish</Button>
          )}
        </div>
      </div>

      <div className="gate-banner" data-state={gate.ok ? 'pass' : 'block'}>
        <div className="gate-banner__icon" aria-hidden="true">{gate.ok ? '✓' : '!'}</div>
        <div>
          <strong>{gate.ok ? 'All six checks pass' : `${gate.reasons.length} check${gate.reasons.length === 1 ? '' : 's'} blocking publication`}</strong>
          <p>
            {gate.ok
              ? 'This record may be released. Only the institution, title, cleared summary and cleared photograph with caption become public.'
              : gate.reasons[0]}
          </p>
        </div>
        <Badge variant={gate.ok ? 'success' : 'warning'}>{gate.ok ? 'Ready' : 'Not ready'}</Badge>
      </div>

      <div className="package-layout">
        <div className="package-section">
          <Card>
            <div className="card-header">
              <div>
                <h3>Six-point publication gate</h3>
                <p className="dash-subtle">Every check is evaluated. Publishing is refused unless all six pass.</p>
              </div>
              <Badge variant={gate.ok ? 'success' : 'danger'}>{gate.checks.filter((c) => c.passed).length}/6</Badge>
            </div>
            <ol className="gate-checks">
              {gate.checks.map((check, index) => (
                <li key={check.key} className={`gate-check is-${check.state}`}>
                  <span className="gate-check__mark" aria-hidden="true">{check.passed ? '✓' : '×'}</span>
                  <div className="gate-check__body">
                    <strong>{index + 1}. {check.label}</strong>
                    <p>{check.detail}</p>
                  </div>
                  <Badge variant={check.passed ? 'success' : 'danger'}>{check.passed ? 'Pass' : 'Fail'}</Badge>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <div className="card-header">
              <div>
                <h3>Exactly four public fields</h3>
                <p className="dash-subtle">Nothing else is ever exposed — no contacts, references, evidence, scores or internal notes.</p>
              </div>
              <Badge variant="info">4 fields</Badge>
            </div>
            <div className="publish-field">
              <span>1 · Institution</span>
              <strong>{project.institution_name}</strong>
            </div>
            <div className="publish-field">
              <span>2 · Project title</span>
              <strong>{project.title}</strong>
            </div>
            <div className="publish-field">
              <span>3 · Public summary</span>
              <p>{project.summary || <span className="muted">No summary supplied.</span>}</p>
              <small className="field-meta">Version {project.summary_version} · clearance {project.summary_clearance}</small>
            </div>
            <div className="publish-field">
              <span>4 · Photograph and caption</span>
              {project.has_photo && project.photo_url ? (
                <div className="photo-preview">
                  <img src={project.photo_url} alt={project.photo_caption || project.title} className="photo-thumb" />
                  <div>
                    <p>{project.photo_caption || <span className="muted">No caption supplied.</span>}</p>
                    <small className="field-meta">Version {project.photo_version} · clearance {project.photo_clearance}</small>
                  </div>
                </div>
              ) : (
                <p className="muted">No photograph. Clearance is recorded as “No photo”, which is valid at the gate.</p>
              )}
            </div>
          </Card>

          <Card>
            <div className="card-header"><h3>Review record</h3><Badge variant="info">{reviews.length} round{reviews.length === 1 ? '' : 's'}</Badge></div>
            {reviews.length ? reviews.map((r) => (
              <div className="review-record" key={r.id}>
                <div>
                  <strong>Round {r.round} · {r.reviewer}</strong>
                  <span>{formatDate(r.created_at)} · {r.reason_codes.join(', ')}</span>
                </div>
                <div className="badge-row">
                  <Badge variant={r.decision === 'approved' ? 'success' : r.decision === 'hold' ? 'warning' : 'danger'}>{r.decision}</Badge>
                  <GradeBadge grade={r.grade} />
                </div>
                <p>{r.note}</p>
              </div>
            )) : <p className="muted">No review has been recorded yet.</p>}
          </Card>
        </div>

        <div className="package-section">
          <Card>
            <div className="card-header"><h3>Live public preview</h3><Badge variant={publicView ? 'success' : 'neutral'}>{publicView ? 'Visible' : 'Not public'}</Badge></div>
            {publicView ? (
              <article className="public-preview">
                {publicView.photo && (
                  <img src={publicView.photo.url} alt={publicView.photo.caption || publicView.title} />
                )}
                <div className="public-preview__body">
                  <span className="public-preview__inst">{publicView.institution}</span>
                  <h3>{publicView.title}</h3>
                  <p>{publicView.summary}</p>
                  {publicView.photo?.caption && <small>{publicView.photo.caption}</small>}
                </div>
              </article>
            ) : (
              <div className="public-preview public-preview--empty">
                <p>The public card is hidden until the gate passes and the project is published.</p>
                <ul className="blocker-list">
                  {gate.reasons.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            )}
            <Button variant="ghost" block onClick={() => navigate('/publications')} style={{ marginTop: '0.75rem' }}>
              Open public showcase
            </Button>
          </Card>

          <Card>
            <div className="card-header"><h3>Release controls</h3></div>
            {project.status === 'published' ? (
              <div className="publish-status">
                <Badge variant="primary">Live on showcase</Badge>
                <p>Published {formatDate(project.published_at)}. Public link slug: <span className="mono-code">{project.public_slug ?? '—'}</span></p>
                <p className="dash-subtle">Withdrawing a clearance unpublishes the project automatically. Any other change needs an explicit unpublish first.</p>
                <Button variant="ghost" block onClick={() => setUnpublishOpen(true)}>Unpublish with a reason</Button>
              </div>
            ) : gate.ok ? (
              <div className="publish-status">
                <Badge variant="success">All six checks pass</Badge>
                <p>Publishing is immediate. The institution is notified and the public card appears at once.</p>
                <Button variant="primary" block onClick={publish}>Publish to showcase</Button>
              </div>
            ) : (
              <div className="publish-status">
                <Badge variant="warning">Publishing is blocked</Badge>
                <p>Fix the failed checks first. The institution is the only party that can change clearances.</p>
                <div className="stack-actions">
                  <Button variant="primary" block onClick={() => setClearanceOpen(true)}>Request clearance update</Button>
                  <Button variant="ghost" block onClick={() => navigate(`/projects/${project.id}`)}>Open project record</Button>
                </div>
              </div>
            )}
          </Card>

          <Card>
            <div className="card-header"><h3>Clearance history</h3></div>
            <div className="clearance-list">
              <div className="clearance-item">
                <div><span>Summary</span><small>Version {project.summary_version}</small></div>
                <ClearanceBadge value={project.summary_clearance} kind="summary" />
              </div>
              <div className="clearance-item">
                <div><span>Photograph</span><small>Version {project.photo_version}</small></div>
                <ClearanceBadge value={project.photo_clearance} kind="photo" />
              </div>
              <div className="clearance-item">
                <div><span>Restrictions</span><small>Version {project.restrictions_version}</small></div>
                <Badge variant={project.restrictions.trim() ? 'success' : 'warning'}>{project.restrictions.trim() ? 'Stated' : 'Missing'}</Badge>
              </div>
              <div className="clearance-item">
                <div><span>Approved version</span><small>{latest ? `Reviewed ${formatDate(latest.created_at)}` : 'No approval'}</small></div>
                <Badge variant={project.approved_snapshot ? 'success' : 'warning'}>{project.approved_snapshot ? 'Current' : 'Missing'}</Badge>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={unpublishOpen}
        onClose={() => setUnpublishOpen(false)}
        title="Unpublish from the showcase"
        description="The public card disappears immediately and the project returns to Approved. The reason is kept in the audit trail."
        size="md"
      >
        <div className="field">
          <label className="field-label" htmlFor="unpublish-reason">Reason for unpublishing</label>
          <textarea
            id="unpublish-reason"
            className="input"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. clearance withdrawn, restricted detail identified, institution request…"
          />
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setUnpublishOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doUnpublish} disabled={!reason.trim()}>Unpublish</Button>
        </div>
      </Modal>

      <Modal
        open={clearanceOpen}
        onClose={() => setClearanceOpen(false)}
        title="Request a clearance update"
        description="This notifies the institution desk officer and records the request in the activity trail. The ICT publisher cannot change clearances directly."
        size="md"
      >
        <div className="field">
          <label className="field-label" htmlFor="clearance-note">What needs to change?</label>
          <textarea
            id="clearance-note"
            className="input"
            rows={4}
            value={clearanceNote}
            onChange={(e) => setClearanceNote(e.target.value)}
            placeholder={gate.reasons[0] ?? 'e.g. photo clearance is Pending. Please confirm or remove the photo.'}
          />
          <small className="field-meta">A simulated email preview is recorded; no real email is sent.</small>
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setClearanceOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doRequestClearance}>Send request</Button>
        </div>
      </Modal>
    </div>
  );
}
