// ============================================================================
// NBTE TVET Research & Innovation — Project detail
// One record, four tabs and the actions each role may take.
// ============================================================================

import { useMemo, useState } from 'react';
import { API_ENABLED } from '../../data/config';
import { DocumentsPanel } from '../../components/portal/DocumentsPanel';
import { api, apiUrl } from '../../data/apiClient';

import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge, ClearanceBadge, GradeBadge } from '../../components/workflow/Badges';
import { CrestWatermark } from '../../components/public/CrestWatermark';
import {
  PROJECT_QUESTIONS,
  assignReviewer,
  deleteProject,
  publishProject,
  resubmitProject,
  submitProject,
  unpublishProject,
  updateClearances,
  usePortalData,
  withdrawProject,
} from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { evaluateGate } from '../../rules/publication';
import { REVIEW_CHECKS } from '../../domain/instrument';
import type { PhotoClearance, SummaryClearance } from '../../rules/publication';
import { formatBytes } from '../../utils/files';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

/** Files are private: ask the server for a short-lived signed link, then open it. */
async function openStoredDocument(projectId: string, docId: string) {
  try {
    const { url } = await api.get<{ url: string }>(`/api/v1/projects/${projectId}/documents/${docId}/link/`);
    window.open(apiUrl(url), '_blank', 'noopener');
  } catch (err) {
    toast.error('Could not open the document', err instanceof Error ? err.message : '');
  }
}

type Tab = 'overview' | 'evidence' | 'review' | 'activity';

const VISIBILITY_LABEL: Record<string, string> = {
  public: 'Public',
  public_if_cleared: 'Public if cleared',
  private: 'Private',
  internal: 'Internal',
};

function formatDate(value?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const [tab, setTab] = useState<Tab>('overview');
  const [clearanceOpen, setClearanceOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [summaryClearance, setSummaryClearance] = useState<SummaryClearance>('pending');
  const [photoClearance, setPhotoClearance] = useState<PhotoClearance>('no_photo');
  const [restrictions, setRestrictions] = useState('');
  const [clearanceRef, setClearanceRef] = useState('');
  const [officer, setOfficer] = useState('');
  const [designation, setDesignation] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [reviewDue, setReviewDue] = useState('');
  const [reason, setReason] = useState('');

  const project = useMemo(
    () => data.projects.find((p) => p.id === id || p.project_ref === id),
    [data.projects, id],
  );

  const reviews = useMemo(
    () => (project ? data.reviews.filter((r) => r.project_id === project.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) : []),
    [data.reviews, project],
  );

  const activity = useMemo(
    () => (project ? data.activity.filter((a) => a.project_id === project.id) : []),
    [data.activity, project],
  );

  const sections = useMemo(() => {
    const map = new Map<string, typeof PROJECT_QUESTIONS>();
    PROJECT_QUESTIONS.forEach((q) => {
      const list = map.get(q.section) ?? [];
      list.push(q);
      map.set(q.section, list);
    });
    return Array.from(map.entries());
  }, []);

  if (!project) {
    return (
      <div className="empty-state" style={{ minHeight: '50vh' }}>
        <h2>Project not found</h2>
        <p>The project may have been deleted or the reference is incorrect.</p>
        <Button variant="primary" onClick={() => navigate('/projects')}>Back to projects</Button>
      </div>
    );
  }

  const role = user?.role ?? '';
  const isOwner = role === 'institution_desk_officer' && user?.institution_id === project.institution_id;
  const isStaff = ['superadmin', 'nbte_desk_officer'].includes(role);
  const isReviewer = role === 'review_committee';
  const isPublisher = ['superadmin', 'ict_publisher'].includes(role);
  const canSeeScores = isStaff || isReviewer || (role === 'ict_publisher') || (isOwner && data.settings.showScoresToInstitutions);
  const gate = evaluateGate(project);
  const reviewers = data.users.filter((u) => u.role === 'review_committee' && u.status === 'active');
  const canEdit = isOwner && ['draft', 'hold'].includes(project.status);

  const openClearance = () => {
    setSummaryClearance(project.summary_clearance);
    setPhotoClearance(project.photo_clearance);
    setRestrictions(project.restrictions);
    setClearanceRef(project.clearance_reference);
    setOfficer(project.authorising_officer);
    setDesignation(project.authorising_designation);
    setClearanceOpen(true);
  };

  const openAssign = () => {
    setReviewerId(project.assigned_reviewer_id ?? reviewers[0]?.id ?? '');
    const due = new Date(Date.now() + data.settings.defaultReviewDays * 86_400_000).toISOString().slice(0, 10);
    setReviewDue(project.review_due_at ?? due);
    setAssignOpen(true);
  };

  const saveClearance = () => {
    try {
      updateClearances(project.id, {
        summary_clearance: summaryClearance,
        photo_clearance: project.has_photo ? photoClearance : 'no_photo',
        restrictions,
        clearance_reference: clearanceRef,
        authorising_officer: officer,
        authorising_designation: designation,
      }, user?.full_name);
      setClearanceOpen(false);
      toast.success('Clearance updated', 'The publication gate has been re-checked and the change is logged.');
    } catch (err) {
      toast.error('Could not update', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const doAssign = () => {
    try {
      assignReviewer(project.id, reviewerId, reviewDue, user?.full_name);
      setAssignOpen(false);
      toast.success('Reviewer assigned', `${reviewers.find((r) => r.id === reviewerId)?.full_name ?? 'Reviewer'} is due ${reviewDue}.`);
    } catch (err) {
      toast.error('Assignment blocked', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const doSubmit = () => {
    try {
      submitProject(project.id, user?.full_name);
      toast.success('Submitted', `${project.project_ref} is now waiting for a reviewer.`);
    } catch (err) {
      toast.error('Submission blocked', err instanceof Error ? err.message : 'Fix the answers first.');
    }
  };

  const doResubmit = () => {
    try {
      resubmitProject(project.id, user?.full_name);
      toast.success('Resubmitted', 'The project returns to the same reviewer.');
    } catch (err) {
      toast.error('Resubmission blocked', err instanceof Error ? err.message : 'Fix the answers first.');
    }
  };

  const doWithdraw = () => {
    try {
      withdrawProject(project.id, reason, user?.full_name);
      setWithdrawOpen(false);
      toast.warning('Project withdrawn', 'The record remains available to NBTE.');
    } catch (err) {
      toast.error('Could not withdraw', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const doUnpublish = () => {
    try {
      unpublishProject(project.id, reason, user?.full_name);
      setUnpublishOpen(false);
      toast.warning('Removed from showcase', 'The project returns to Approved.');
    } catch (err) {
      toast.error('Could not unpublish', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="project-detail-page print-page">
      <section className="page-hero reveal-in">
        <div className="page-hero__bg" aria-hidden="true" />
        <CrestWatermark className="page-hero__crest" />
        <div className="page-hero__content reveal-in" style={{ animationDelay: '60ms' }}>
          <span className="page-hero__eyebrow">
            <span className="dash-hero__dot" /> {project.project_ref || 'Draft'}
          </span>
          <h2>{project.title}</h2>
          <p>
            {project.institution_name} · submitted {formatDate(project.submitted_at)} ·{' '}
            {project.assigned_reviewer_name ? `Reviewer: ${project.assigned_reviewer_name}` : 'No reviewer assigned'}
          </p>
          <div className="page-hero__actions reveal-in" style={{ animationDelay: '120ms' }}>
            <StatusBadge status={project.status} />
            <Button variant="ghost" size="sm" onClick={() => window.print()}>Print view</Button>
            {canEdit && <Button variant="primary" onClick={doSubmit}>Submit for review</Button>}
            {isOwner && project.status === 'hold' && <Button variant="primary" onClick={doResubmit}>Edit &amp; resubmit</Button>}
            {isOwner && ['draft', 'hold', 'submitted', 'under_review'].includes(project.status) && (
              <Button variant="ghost" onClick={() => setWithdrawOpen(true)}>Withdraw</Button>
            )}
            {isStaff && ['submitted', 'under_review'].includes(project.status) && (
              <Button variant="primary" onClick={openAssign}>Assign reviewer</Button>
            )}
            {isReviewer && project.assigned_reviewer_id === user?.id && ['under_review', 'hold'].includes(project.status) && (
              <Button variant="primary" onClick={() => navigate(`/reviews/${project.id}`)}>Continue review</Button>
            )}
            {isStaff && project.status === 'under_review' && (
              <Button variant="ghost" onClick={() => navigate(`/reviews/${project.id}`)}>Open review</Button>
            )}
            {isPublisher && ['approved', 'published'].includes(project.status) && (
              <Button variant="primary" onClick={() => navigate(`/publications/${project.id}`)}>Publication gate</Button>
            )}
            {isPublisher && project.status === 'published' && (
              <Button variant="ghost" onClick={() => setUnpublishOpen(true)}>Unpublish</Button>
            )}
          </div>
        </div>
      </section>

      {project.status === 'hold' && project.hold_note && (
        <div className="alert alert-warning action-banner no-print">
          <div>
            <strong>Action needed.</strong> {project.hold_note}
            <p className="action-banner__meta">
              Action owner: {project.action_owner || project.institution_name} · due {formatDate(project.hold_due_at)}
            </p>
          </div>
          {isOwner && <Button variant="primary" size="sm" onClick={doResubmit}>Resubmit</Button>}
        </div>
      )}

      {project.status === 'rejected' && (
        <div className="alert alert-danger action-banner no-print">
          <div>
            <strong>Rejected.</strong> {project.hold_note || 'This project is not suitable for the showcase.'}
          </div>
        </div>
      )}

      <div className="detail-meta-strip">
        <div><span>Reference</span><strong>{project.project_ref || 'Draft'}</strong></div>
        <div><span>Category</span><strong>{project.category}</strong></div>
        <div><span>Reviewer</span><strong>{project.assigned_reviewer_name || 'Unassigned'}</strong></div>
        <div><span>Review due</span><strong>{formatDate(project.review_due_at)}</strong></div>
        <div><span>Gate</span><Badge variant={gate.ok ? 'success' : 'warning'}>{gate.ok ? 'Ready' : `${gate.reasons.length} blocked`}</Badge></div>
      </div>

      <div className="detail-tabs no-print" role="tablist" aria-label="Project sections">
        {([['overview', 'Overview'], ['evidence', 'Evidence & clearance'], ['review', 'Review'], ['activity', 'Activity']] as Array<[Tab, string]>).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`detail-tab ${tab === key ? 'is-active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
            {key === 'review' && reviews.length > 0 && <span className="detail-tab__count">{reviews.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="detail-grid">
          <div className="detail-section">
            <Card>
              <div className="card-header">
                <div>
                  <h3>Public summary</h3>
                  <p className="dash-subtle">Published exactly as cleared · version {project.summary_version}</p>
                </div>
                <ClearanceBadge value={project.summary_clearance} kind="summary" />
              </div>
              <p className="detail-summary">{project.summary || <span className="muted">No summary supplied.</span>}</p>
              <div className="meta-grid">
                <div className="meta-item"><span>Institution</span><strong>{project.institution_name}</strong></div>
                <div className="meta-item"><span>State / zone</span><strong>{data.institutions.find((i) => i.id === project.institution_id)?.state ?? '—'} · {data.institutions.find((i) => i.id === project.institution_id)?.zone ?? '—'}</strong></div>
                <div className="meta-item"><span>Project year</span><strong>{project.answers.q10 || '—'}</strong></div>
                <div className="meta-item"><span>Stage</span><strong>{project.answers.q15 || '—'}</strong></div>
                <div className="meta-item"><span>Submitted</span><strong>{formatDate(project.submitted_at)}</strong></div>
                <div className="meta-item"><span>Last updated</span><strong>{formatDate(project.updated_at)}</strong></div>
              </div>
            </Card>

            <Card className="card-section">
              <div className="card-header">
                <div>
                  <h3>The 39-question instrument</h3>
                  <p className="dash-subtle">Answers are grouped by the four submission steps. Private answers are marked with a lock icon.</p>
                </div>
                <Badge variant="info">39 questions · 4 sections</Badge>
              </div>
              <div className="qa-accordion">
                {sections.map(([section, questions], index) => (
                  <div className={`qa-section ${index === 0 ? 'is-open' : ''}`} key={section}>
                    <div className="qa-section__head qa-section__head--static">
                      <span>{section}</span>
                      <small>{questions.length} questions · step {index + 1} of 4</small>
                    </div>
                    <dl className="qa-list">
                      {questions.map((q) => (
                        <div className="qa-item" key={q.key}>
                          <dt>
                            <span className="qa-item__num">{String(q.order).padStart(2, '0')}</span>
                            {q.label}
                            {q.visibility !== 'public' && <span className="qa-item__lock" title={VISIBILITY_LABEL[q.visibility]}>🔒</span>}
                          </dt>
                          <dd>{project.answers[q.key] || <span className="muted">Not answered</span>}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="detail-section">
            <Card>
              <div className="card-header"><h3>Workflow</h3><StatusBadge status={project.status} /></div>
              <div className="workflow-mini">
                {['Draft', 'Submitted', 'Under review', 'Approved', 'Published'].map((stage, index) => {
                  const order = ['draft', 'submitted', 'under_review', 'approved', 'published'];
                  const current = order.indexOf(project.status);
                  const state = project.status === 'hold' || project.status === 'rejected' || project.status === 'withdrawn'
                    ? (index <= 2 ? 'done' : 'todo')
                    : index < current ? 'done' : index === current ? 'current' : 'todo';
                  return (
                    <div key={stage} className={`workflow-mini__step is-${state}`}>
                      <span>{index + 1}</span>
                      <strong>{stage}</strong>
                    </div>
                  );
                })}
              </div>
              <p className="dash-subtle">A Hold or Reject stops the line until the institution acts.</p>
            </Card>

            <Card>
              <div className="card-header"><h3>Clearances</h3>{isOwner && <Button variant="ghost" size="sm" onClick={openClearance}>Update</Button>}</div>
              <div className="clearance-list">
                <div className="clearance-item">
                  <div><span>Summary</span><small>Cleared version {project.summary_version}</small></div>
                  <ClearanceBadge value={project.summary_clearance} kind="summary" />
                </div>
                <div className="clearance-item">
                  <div><span>Photograph</span><small>{project.has_photo ? `Version ${project.photo_version}` : 'No photo attached'}</small></div>
                  <ClearanceBadge value={project.photo_clearance} kind="photo" />
                </div>
                <div className="clearance-item">
                  <div><span>Restrictions</span><small>Version {project.restrictions_version}</small></div>
                  <Badge variant={project.restrictions.trim() ? 'success' : 'warning'}>{project.restrictions.trim() ? 'Stated' : 'Missing'}</Badge>
                </div>
                <div className="clearance-item">
                  <div><span>Declarations</span><small>{project.declarations.filter(Boolean).length} of 3 ticked</small></div>
                  <Badge variant={project.declarations.filter(Boolean).length === 3 ? 'success' : 'warning'}>{project.declarations.filter(Boolean).length}/3</Badge>
                </div>
              </div>
            </Card>

            <Card>
              <div className="card-header"><h3>Publication readiness</h3><Badge variant={gate.ok ? 'success' : 'warning'}>{gate.ok ? 'Ready' : `${gate.reasons.length} block${gate.reasons.length === 1 ? '' : 's'}`}</Badge></div>
              {gate.ok ? (
                <div className="publish-status">
                  <Badge variant="success">All six checks pass</Badge>
                  <p className="publish-note">This project may be released. Only the four cleared items appear publicly.</p>
                  {isPublisher && project.status === 'approved' && (
                    <Button
                      variant="primary"
                      block
                      onClick={() => {
                        try {
                          publishProject(project.id, user?.full_name);
                          toast.success('Published', `${project.project_ref} is live on the showcase.`);
                        } catch (err) {
                          toast.error('Publication blocked', err instanceof Error ? err.message : 'Try again.');
                        }
                      }}
                    >
                      Publish to showcase
                    </Button>
                  )}
                </div>
              ) : (
                <div className="publish-status">
                  <Badge variant="warning">Not ready</Badge>
                  <ul className="blocker-list">{gate.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                  {isPublisher && <Button variant="ghost" block onClick={() => navigate(`/publications/${project.id}`)}>Open the gate</Button>}
                </div>
              )}
            </Card>

            {API_ENABLED && (
              <DocumentsPanel
                subjectId={project.id}
                canIssueDossier={role !== 'industry_partner'}
              />
            )}

            {role === 'superadmin' && (
              <Card>
                <div className="card-header"><h3>Administration</h3></div>
                <Button
                  variant="ghost"
                  className="text-danger"
                  block
                  onClick={async () => {
                    if (!(await confirmDialog({ title: `Delete ${project.project_ref || project.title}?`, body: 'This also removes its reviews and documents. It cannot be undone.', tone: 'danger', confirmLabel: 'Delete project', typeToConfirm: project.project_ref || 'DELETE' }))) return;
                    deleteProject(project.id);
                    toast.warning('Project deleted', project.title);
                    navigate('/projects');
                  }}
                >
                  Delete project record
                </Button>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'evidence' && (
        <div className="detail-grid">
          <div className="detail-section">
            <Card>
              <div className="card-header"><h3>Project photograph</h3>{project.has_photo ? <ClearanceBadge value={project.photo_clearance} kind="photo" /> : <Badge variant="neutral">No photo</Badge>}</div>
              {project.has_photo && project.photo_url ? (
                <>
                  <img src={project.photo_url} alt={project.photo_caption || project.title} className="detail-photo" />
                  <p className="detail-photo-caption">{project.photo_caption || 'No caption supplied.'}</p>
                </>
              ) : (
                <p className="muted">This project has no photograph. Photo clearance is recorded as “No photo”, which is valid at the gate.</p>
              )}
            </Card>
            <Card>
              <div className="card-header"><h3>Supporting documents</h3><Badge variant="info">{project.documents.length}/3</Badge></div>
              {project.documents.length ? (
                <ul className="doc-list">
                  {project.documents.map((doc) => (
                    <li key={doc.id ?? doc.name}>
                      <span className="doc-list__name">{doc.name}</span>
                      <span className="doc-list__meta">{doc.is_link ? 'Shared link · hosted by the institution' : formatBytes(doc.size)}</span>
                      {API_ENABLED && (doc.has_file || doc.is_link) && doc.id && (
                        <Button variant="subtle" size="sm" onClick={() => openStoredDocument(project.id, doc.id!)}>{doc.is_link ? 'Open link' : 'Open'}</Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">No supporting documents were uploaded.</p>}
              <p className="dash-subtle">Documents are internal only and never appear on the public showcase.</p>
            </Card>
          </div>
          <div className="detail-section">
            <Card>
              <div className="card-header"><h3>Clearance record</h3>{isOwner && <Button variant="ghost" size="sm" onClick={openClearance}>Update clearance</Button>}</div>
              <div className="meta-grid">
                <div className="meta-item"><span>Summary clearance</span><strong>{project.summary_clearance}</strong></div>
                <div className="meta-item"><span>Photo clearance</span><strong>{project.photo_clearance}</strong></div>
                <div className="meta-item"><span>Clearance reference</span><strong>{project.clearance_reference || '—'}</strong></div>
                <div className="meta-item"><span>Authorising officer</span><strong>{project.authorising_officer || '—'}</strong></div>
                <div className="meta-item"><span>Designation</span><strong>{project.authorising_designation || '—'}</strong></div>
                <div className="meta-item"><span>Restrictions</span><strong>{project.restrictions || '—'}</strong></div>
              </div>
              <h4>Declarations</h4>
              <ul className="declaration-readonly">
                {project.declarations.map((value, index) => (
                  <li key={index} className={value ? 'is-ticked' : ''}>
                    <span aria-hidden="true">{value ? '✓' : '○'}</span> Declaration {index + 1} {value ? 'ticked' : 'not ticked'}
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <div className="card-header"><h3>What stays internal</h3></div>
              <ul className="internal-list">
                <li>State, zone, category and development stage</li>
                <li>All contact details and team names</li>
                <li>Evidence, partnership and support answers</li>
                <li>Supporting documents and clearance details</li>
                <li>Review checks, scores, grades and remarks</li>
                <li>The internal reference number</li>
              </ul>
            </Card>
          </div>
        </div>
      )}

      {tab === 'review' && (
        <div className="detail-grid">
          <div className="detail-section">
            {!canSeeScores ? (
              <Card>
                <div className="empty-state">
                  <h3>Committee scores are confidential</h3>
                  <p>Institutions can see the decision and the action needed, but not the scoring or committee remarks.</p>
                </div>
              </Card>
            ) : reviews.length ? (
              reviews.map((review) => (
                <Card key={review.id}>
                  <div className="card-header">
                    <div>
                      <h3>Round {review.round} · {review.reviewer}</h3>
                      <p className="dash-subtle">{formatDate(review.created_at)} · {review.reason_codes.join(', ')}</p>
                    </div>
                    <div className="badge-row">
                      <Badge variant={review.decision === 'approved' ? 'success' : review.decision === 'hold' ? 'warning' : 'danger'}>{review.decision}</Badge>
                      <GradeBadge grade={review.grade} />
                    </div>
                  </div>
                  <div className="review-scoreline">
                    <span>Total score</span>
                    <strong>{review.total}/100</strong>
                    <span>Grade {review.grade ?? '—'}</span>
                  </div>
                  <p className="detail-summary">{review.note}</p>
                  <details className="review-details">
                    <summary>Ten checks and criteria</summary>
                    <div className="check-grid">
                      {REVIEW_CHECKS.map((label, index) => {
                        const check = review.checks[`c${index + 1}`];
                        return (
                          <div className="check-row" key={label}>
                            <span className={`check-dot check-dot--${check?.answer ?? 'none'}`} aria-hidden="true">{check?.answer === 'yes' ? '✓' : check?.answer === 'no' ? '×' : check?.answer === 'na' ? '–' : '?'}</span>
                            <span>{index + 1}. {label}</span>
                            <em>{check?.answer ?? 'unanswered'}{check?.answer === 'na' && check.reason ? ` — ${check.reason}` : ''}</em>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                </Card>
              ))
            ) : (
              <Card><div className="empty-state"><h3>No review yet</h3><p>The assigned reviewer has not recorded a decision.</p></div></Card>
            )}
          </div>
          <div className="detail-section">
            <Card>
              <div className="card-header"><h3>Decision summary</h3></div>
              <div className="meta-grid">
                <div className="meta-item"><span>Status</span><strong>{project.status}</strong></div>
                <div className="meta-item"><span>Score</span><strong>{project.score ?? '—'}/100</strong></div>
                <div className="meta-item"><span>Grade</span><strong>{project.grade ? `Grade ${project.grade}` : '—'}</strong></div>
                <div className="meta-item"><span>Review round</span><strong>{reviews.length}</strong></div>
              </div>
              {project.hold_note && <p className="publish-note"><strong>Latest note:</strong> {project.hold_note}</p>}
            </Card>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <Card>
          <div className="card-header">
            <div><h3>Activity trail</h3><p className="dash-subtle">Who, role, time and the old → new value for every workflow change.</p></div>
            <Badge variant="info">{activity.length} events</Badge>
          </div>
          {activity.length ? (
            <ol className="audit-trail">
              {activity.map((item) => (
                <li key={item.id} className={`audit-item audit-item--${item.tone}`}>
                  <span className="audit-dot" aria-hidden="true" />
                  <div className="audit-body">
                    <strong>{item.actor}</strong>
                    <span className="audit-role">{item.role}</span>
                    <p>{item.action}</p>
                    {(item.old_value || item.new_value) && (
                      <span className="audit-change">{item.old_value || '—'} <span aria-hidden="true">→</span> <strong>{item.new_value}</strong></span>
                    )}
                  </div>
                  <time>{new Date(item.created_at).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">No project-specific events have been recorded yet. Changes made from this screen will appear here.</p>
          )}
        </Card>
      )}

      <Modal open={clearanceOpen} onClose={() => setClearanceOpen(false)} title="Update clearance details" description="The institution is the only party that can change clearances. Every change is logged and re-checks the gate." size="lg">
        <div className="form-grid">
          <div className="field">
            <label className="field-label" htmlFor="cl-summary">Summary cleared for public release</label>
            <select id="cl-summary" className="input" value={summaryClearance} onChange={(e) => setSummaryClearance(e.target.value as SummaryClearance)}>
              <option value="yes">Yes</option>
              <option value="pending">Pending</option>
              <option value="no">No</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="cl-photo">Photo cleared for public release</label>
            <select id="cl-photo" className="input" value={project.has_photo ? photoClearance : 'no_photo'} disabled={!project.has_photo} onChange={(e) => setPhotoClearance(e.target.value as PhotoClearance)}>
              {project.has_photo ? (
                <>
                  <option value="yes">Yes</option>
                  <option value="pending">Pending</option>
                  <option value="no">No</option>
                </>
              ) : <option value="no_photo">No photo</option>}
            </select>
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="cl-restrictions">Restrictions on public release</label>
            <textarea id="cl-restrictions" className="input" rows={2} value={restrictions} onChange={(e) => setRestrictions(e.target.value)} placeholder="Write “None” if there are none" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="cl-ref">Clearance reference</label>
            <input id="cl-ref" className="input" value={clearanceRef} onChange={(e) => setClearanceRef(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="cl-officer">Authorising officer</label>
            <input id="cl-officer" className="input" value={officer} onChange={(e) => setOfficer(e.target.value)} />
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="cl-desig">Designation</label>
            <input id="cl-desig" className="input" value={designation} onChange={(e) => setDesignation(e.target.value)} />
          </div>
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setClearanceOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={saveClearance}>Save clearance</Button>
        </div>
      </Modal>

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="Assign a reviewer" description="The project moves to Under review and the reviewer is notified." size="md">
        <div className="form-grid">
          <div className="field field--full">
            <label className="field-label" htmlFor="as-reviewer">Committee reviewer</label>
            <select id="as-reviewer" className="input" value={reviewerId} onChange={(e) => setReviewerId(e.target.value)}>
              {reviewers.map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
            </select>
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="as-due">Review due date</label>
            <input id="as-due" className="input" type="date" value={reviewDue} onChange={(e) => setReviewDue(e.target.value)} />
            <span className="field-hint">Default is {data.settings.defaultReviewDays} days, adjustable per project.</span>
          </div>
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setAssignOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doAssign}>Assign reviewer</Button>
        </div>
      </Modal>

      <Modal open={withdrawOpen} onClose={() => setWithdrawOpen(false)} title="Withdraw this project" description="The project stops moving through the workflow but is kept for the record. Its reference is never reused." size="md">
        <div className="field">
          <label className="field-label" htmlFor="wd-reason">Reason for withdrawal</label>
          <textarea id="wd-reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why the institution is withdrawing…" />
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setWithdrawOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doWithdraw}>Withdraw project</Button>
        </div>
      </Modal>

      <Modal open={unpublishOpen} onClose={() => setUnpublishOpen(false)} title="Unpublish from the showcase" description="The project vanishes from the public page immediately and returns to Approved." size="md">
        <div className="field">
          <label className="field-label" htmlFor="up-reason">Reason for unpublishing</label>
          <textarea id="up-reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. clearance withdrawn, restricted detail identified…" />
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setUnpublishOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={doUnpublish}>Unpublish</Button>
        </div>
      </Modal>
    </div>
  );
}
