// ============================================================================
// NBTE TVET Research & Innovation — Review form
// Ten checks (Yes / No / N/A with reason), optional ten-criterion scoring,
// a documented decision and the reviewer declarations.
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { StatusBadge, GradeBadge } from '../../components/workflow/Badges';
import { CrestWatermark } from '../../components/public/CrestWatermark';
import { submitReview, usePortalData } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import {
  REVIEW_CHECKS,
  REVIEW_CRITERIA,
  REVIEW_REASON_CODES,
} from '../../domain/instrument';
import {
  answeredCount,
  calculateScore,
  canApproveReview,
  gradeForTotal,
  gradeMeaning,
  validateReview,
} from '../../rules/review';
import type { CheckAnswer, Decision, ReviewCheckState } from '../../rules/review';

const SAVE_KEY = 'nbte-review-draft';

interface ReviewDraftState {
  checks: Record<string, ReviewCheckState>;
  scores: Record<string, number | ''>;
  decision: Decision | '';
  reason_codes: string[];
  note: string;
  action_owner: string;
  due_at: string;
  conflict: boolean;
  chair: string;
  departmental_auth: string;
}

const EMPTY: ReviewDraftState = {
  checks: {},
  scores: {},
  decision: '',
  reason_codes: [],
  note: '',
  action_owner: '',
  due_at: '',
  conflict: false,
  chair: '',
  departmental_auth: '',
};

function loadDraft(projectId: string): ReviewDraftState {
  try {
    const raw = localStorage.getItem(`${SAVE_KEY}:${projectId}`);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<ReviewDraftState>) };
  } catch {
    /* ignore */
  }
  return EMPTY;
}

function formatDate(value?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ProjectReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const project = useMemo(
    () => data.projects.find((p) => p.id === id || p.project_ref === id),
    [data.projects, id],
  );
  const previous = useMemo(
    () => (project ? data.reviews.filter((r) => r.project_id === project.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) : []),
    [data.reviews, project],
  );

  const [draft, setDraft] = useState<ReviewDraftState>(() => (project ? loadDraft(project.id) : EMPTY));
  const [errors, setErrors] = useState<string[]>([]);
  const [savedAt, setSavedAt] = useState('');

  const due = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  useEffect(() => {
    if (!project) return;
    const stored = loadDraft(project.id);
    if (!stored.due_at) setDraft((prev) => ({ ...prev, due_at: due }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);

  const saveDraft = () => {
    if (!project) return;
    try {
      localStorage.setItem(`${SAVE_KEY}:${project.id}`, JSON.stringify(draft));
      setSavedAt(new Date().toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' }));
      toast.info('Review saved locally', 'You can finish the remaining checks later.');
    } catch {
      toast.error('Could not save', 'Browser storage is full.');
    }
  };

  if (!project) {
    return (
      <div className="empty-state" style={{ minHeight: '50vh' }}>
        <h2>Project not found</h2>
        <Button variant="primary" onClick={() => navigate('/reviews')}>Back to reviews</Button>
      </div>
    );
  }

  const answered = answeredCount(draft.checks);
  const total = calculateScore(draft.scores);
  const grade = gradeForTotal(total);
  const scoringStarted = Object.values(draft.scores).some((value) => value !== '' && value !== undefined);
  const approvable = canApproveReview(draft.checks, draft.reason_codes);
  const isAssigned = project.assigned_reviewer_id === user?.id || user?.role === 'superadmin';

  const setCheck = (key: string, answer: CheckAnswer) =>
    setDraft((prev) => ({
      ...prev,
      checks: { ...prev.checks, [key]: { ...prev.checks[key], answer } },
    }));

  const setCheckReason = (key: string, reason: string) =>
    setDraft((prev) => ({
      ...prev,
      checks: { ...prev.checks, [key]: { ...prev.checks[key], reason } },
    }));

  const setScore = (key: string, value: string) =>
    setDraft((prev) => ({
      ...prev,
      scores: { ...prev.scores, [key]: value === '' ? '' : Math.min(10, Math.max(0, Number(value))) },
    }));

  const toggleReason = (code: string) =>
    setDraft((prev) => ({
      ...prev,
      reason_codes: prev.reason_codes.includes(code)
        ? prev.reason_codes.filter((c) => c !== code)
        : [...prev.reason_codes, code],
    }));

  const submit = () => {
    const validation = validateReview(draft);
    if (!validation.ok) {
      setErrors(validation.errors);
      toast.error('Review not submitted', validation.errors[0]);
      return;
    }
    if (!isAssigned) {
      toast.error('Not your review', 'This project is assigned to another reviewer.');
      return;
    }
    try {
      submitReview({
        project_id: project.id,
        reviewer_id: user?.id ?? 'reviewer',
        reviewer: user?.full_name ?? 'Review Committee',
        checks: draft.checks,
        scores: Object.fromEntries(Object.entries(draft.scores).map(([key, value]) => [key, Number(value || 0)])),
        decision: draft.decision as Decision,
        reason_codes: draft.reason_codes,
        note: draft.note.trim(),
        action_owner: draft.action_owner,
        due_at: draft.due_at,
        conflict: draft.conflict,
        chair: draft.chair,
        departmental_auth: draft.departmental_auth,
      });
      localStorage.removeItem(`${SAVE_KEY}:${project.id}`);
      toast.success('Review submitted', `Decision recorded: ${draft.decision}.`);
      navigate(`/projects/${project.id}`);
    } catch (err) {
      toast.error('Review not submitted', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="review-detail-page">
      <section className="page-hero reveal-in">
        <div className="page-hero__bg" aria-hidden="true" />
        <CrestWatermark className="page-hero__crest" />
        <div className="page-hero__content reveal-in" style={{ animationDelay: '60ms' }}>
          <span className="page-hero__eyebrow">
            <span className="dash-hero__dot" /> {project.project_ref}
          </span>
          <h2>{project.title}</h2>
          <p>
            {project.institution_name} · {project.category} · {project.answers.q15}
          </p>
          <div className="page-hero__actions reveal-in" style={{ animationDelay: '120ms' }}>
            <StatusBadge status={project.status} />
            <Button variant="ghost" size="sm" onClick={() => navigate(`/projects/${project.id}`)}>Open full project</Button>
          </div>
        </div>
      </section>

      {!isAssigned && (
        <div className="alert alert-warning">
          This project is assigned to <strong>{project.assigned_reviewer_name ?? 'another reviewer'}</strong>. You can read the record but not submit a decision.
        </div>
      )}

      <div className="review-layout">
        <div className="review-section">
          <Card>
            <div className="card-header">
              <div>
                <h3>Submission summary</h3>
                <p className="dash-subtle">Assigned {formatDate(project.assigned_at)} · due {formatDate(project.review_due_at)}</p>
              </div>
              <Badge variant="info">Round {previous.length + 1}</Badge>
            </div>
            <p className="detail-summary">{project.summary}</p>
            <div className="review-answers">
              {[
                ['q17', 'Problem and intended users'],
                ['q18', 'Main finding or innovative feature'],
                ['q19', 'Method or test, and key result'],
                ['q20', 'Key limitation'],
                ['q25', 'Application or commercialisation'],
                ['q27', 'Next step'],
              ].map(([key, label]) => (
                <div className="review-answer" key={key}>
                  <span>{label}</span>
                  <p>{project.answers[key] || 'Not answered'}</p>
                </div>
              ))}
            </div>
            <div className="evidence-chips">
              <Badge variant={project.summary_clearance === 'yes' ? 'success' : 'warning'}>Summary {project.summary_clearance}</Badge>
              <Badge variant={project.photo_clearance === 'yes' || project.photo_clearance === 'no_photo' ? 'success' : 'warning'}>Photo {project.photo_clearance}</Badge>
              <Badge variant="neutral">{project.documents.length} document{project.documents.length === 1 ? '' : 's'}</Badge>
              <Button variant="ghost" size="sm" onClick={() => navigate(`/projects/${project.id}`)}>View evidence</Button>
            </div>
          </Card>

          <Card>
            <div className="card-header">
              <div>
                <h3>Section 1 · Ten checks</h3>
                <p className="dash-subtle">“Not applicable” needs a short reason. Checks 1–7 cannot be “No” if you approve.</p>
              </div>
              <Badge variant={answered === 10 ? 'success' : 'info'}>{answered}/10 answered</Badge>
            </div>
            <div className="review-check-list">
              {REVIEW_CHECKS.map((label, index) => {
                const key = `c${index + 1}`;
                const value = draft.checks[key];
                return (
                  <div className={`review-check ${value?.answer === 'no' ? 'is-no' : value?.answer === 'na' ? 'is-na' : value?.answer === 'yes' ? 'is-yes' : ''}`} key={key}>
                    <div className="review-check__head">
                      <span className="review-check__num">{index + 1}</span>
                      <span className="review-check__label">{label}</span>
                      <div className="segmented" role="group" aria-label={`Check ${index + 1}`}>
                        {(['yes', 'no', 'na'] as CheckAnswer[]).map((option) => (
                          <button
                            key={option}
                            type="button"
                            className={`segmented__btn ${value?.answer === option ? 'is-active' : ''}`}
                            onClick={() => setCheck(key, option)}
                            aria-pressed={value?.answer === option}
                          >
                            {option === 'yes' ? 'Yes' : option === 'no' ? 'No' : 'N/A'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {value?.answer === 'na' && (
                      <input
                        className="input input--sm"
                        placeholder="Reason why this check does not apply…"
                        value={value.reason ?? ''}
                        onChange={(e) => setCheckReason(key, e.target.value)}
                        aria-label={`Reason for check ${index + 1}`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <p className={`gate-note ${approvable ? 'is-ok' : 'is-blocked'}`}>
              {approvable ? 'Approval is currently permitted by checks 1–10.' : 'Approval is blocked by the current checks or missing reason codes.'}
            </p>
          </Card>

          <Card>
            <div className="card-header">
              <div>
                <h3>Section 2 · Optional scoring</h3>
                <p className="dash-subtle">Ten criteria, 0–10 each. Leave blank if NBTE is not scoring this round.</p>
              </div>
              <Badge variant={scoringStarted ? 'info' : 'neutral'}>{scoringStarted ? `${total}/100` : 'Optional'}</Badge>
            </div>
            <div className="criteria-grid">
              {REVIEW_CRITERIA.map((criterion, index) => {
                const key = `s${index + 1}`;
                return (
                  <div className="criterion-row" key={key}>
                    <div>
                      <strong>{index + 1}. {criterion.label}</strong>
                      <small>Drawn from {criterion.source}</small>
                    </div>
                    <input
                      className="input criterion-score"
                      type="number"
                      min="0"
                      max="10"
                      value={draft.scores[key] ?? ''}
                      onChange={(e) => setScore(key, e.target.value)}
                      aria-label={`Score for ${criterion.label}`}
                      placeholder="—"
                    />
                  </div>
                );
              })}
            </div>
            <div className="score-summary">
              <div><span>Total</span><strong>{total}/100</strong></div>
              <div><span>Grade</span><GradeBadge grade={scoringStarted ? grade : null} /></div>
              <div><span>Meaning</span><strong>{scoringStarted ? gradeMeaning(grade) : 'Not scored'}</strong></div>
            </div>
          </Card>
        </div>

        <div className="review-section">
          {errors.length > 0 && (
            <div className="validation-summary" role="alert">
              <strong>Review cannot be submitted yet</strong>
              <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
            </div>
          )}

          <Card>
            <div className="card-header"><h3>Section 3 · Decision</h3></div>
            <div className="decision-grid">
              {([
                ['approved', 'Approve', 'Send to the publication gate'],
                ['hold', 'Hold', 'Institution must fix and resubmit'],
                ['reject', 'Reject', 'Not suitable for the showcase'],
              ] as Array<[Decision, string, string]>).map(([value, label, hint]) => (
                <button
                  key={value}
                  type="button"
                  className={`decision-card decision-card--${value} ${draft.decision === value ? 'is-active' : ''}`}
                  onClick={() => setDraft((prev) => ({ ...prev, decision: value }))}
                  aria-pressed={draft.decision === value}
                  disabled={value === 'approved' && !approvable}
                  title={value === 'approved' && !approvable ? 'Checks 1–10 block approval until resolved' : hint}
                >
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </button>
              ))}
            </div>

            <div className="field">
              <span className="field-label">Reason codes <span className="required-dot">*</span></span>
              <div className="choice-grid choice-grid--compact">
                {REVIEW_REASON_CODES.map((code) => (
                  <label className={`choice-chip ${draft.reason_codes.includes(code) ? 'is-checked' : ''}`} key={code}>
                    <input type="checkbox" checked={draft.reason_codes.includes(code)} onChange={() => toggleReason(code)} />
                    <span>{code}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="review-note">
                Reviewer note {(draft.decision === 'hold' || draft.decision === 'reject') && <span className="required-dot">*</span>}
              </label>
              <textarea
                id="review-note"
                className="input"
                rows={4}
                value={draft.note}
                onChange={(e) => setDraft((prev) => ({ ...prev, note: e.target.value }))}
                placeholder="Explain the decision in plain language. For a Hold, say exactly what must be fixed."
              />
            </div>

            {(draft.decision === 'hold' || draft.decision === 'reject') && (
              <div className="form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="review-owner">Action owner</label>
                  <input
                    id="review-owner"
                    className="input"
                    value={draft.action_owner}
                    onChange={(e) => setDraft((prev) => ({ ...prev, action_owner: e.target.value }))}
                    placeholder={project.institution_name}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="review-due">Due date</label>
                  <input
                    id="review-due"
                    className="input"
                    type="date"
                    value={draft.due_at}
                    onChange={(e) => setDraft((prev) => ({ ...prev, due_at: e.target.value }))}
                  />
                </div>
              </div>
            )}
          </Card>

          <Card>
            <div className="card-header"><h3>Section 4 · Reviewer declaration</h3></div>
            <div className="field">
              <label className="field-label" htmlFor="review-name">Reviewer</label>
              <input id="review-name" className="input" value={user?.full_name ?? ''} readOnly />
            </div>
            <label className="declaration">
              <input
                type="checkbox"
                checked={draft.conflict}
                onChange={(e) => setDraft((prev) => ({ ...prev, conflict: e.target.checked }))}
              />
              <span>I confirm that I have no conflict of interest in this project.</span>
            </label>
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="review-chair">Committee chair (optional)</label>
                <input id="review-chair" className="input" value={draft.chair} onChange={(e) => setDraft((prev) => ({ ...prev, chair: e.target.value }))} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="review-auth">Departmental authorisation (optional)</label>
                <input id="review-auth" className="input" value={draft.departmental_auth} onChange={(e) => setDraft((prev) => ({ ...prev, departmental_auth: e.target.value }))} />
              </div>
            </div>
            <div className="review-submit-actions">
              <Button variant="ghost" onClick={saveDraft}>Save progress {savedAt && `· ${savedAt}`}</Button>
              <Button variant="primary" onClick={submit} disabled={!isAssigned}>Submit review</Button>
            </div>
            <p className="dash-subtle">The review records the exact version of the summary, photo, caption and restrictions it saw, so later edits are detected.</p>
          </Card>

          <Card>
            <div className="card-header"><h3>Previous rounds</h3><Badge variant="info">{previous.length}</Badge></div>
            {previous.length ? previous.map((review) => (
              <div className="review-record" key={review.id}>
                <div>
                  <strong>Round {review.round} · {review.reviewer}</strong>
                  <span>{formatDate(review.created_at)}</span>
                </div>
                <div className="badge-row">
                  <Badge variant={review.decision === 'approved' ? 'success' : review.decision === 'hold' ? 'warning' : 'danger'}>{review.decision}</Badge>
                  <GradeBadge grade={review.grade} />
                </div>
                <p>{review.note}</p>
              </div>
            )) : <p className="muted">This is the first review round.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
