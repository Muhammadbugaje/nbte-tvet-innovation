// ============================================================================
// NBTE TVET Research & Innovation — Review queue
// A reviewer sees only their assignments. NBTE desk and superadmin see the
// whole committee workload with due dates and overdue flags.
// ============================================================================

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { StatusBadge, GradeBadge } from '../../components/workflow/Badges';
import { usePortalData } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';

type Tab = 'queue' | 'completed';

function formatDate(value?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

function dueState(due?: string): { label: string; variant: 'danger' | 'warning' | 'info' | 'neutral' } {
  if (!due) return { label: 'No due date', variant: 'neutral' };
  const days = Math.ceil((new Date(due).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { label: `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`, variant: 'danger' };
  if (days === 0) return { label: 'Due today', variant: 'danger' };
  if (days <= 3) return { label: `Due in ${days} day${days === 1 ? '' : 's'}`, variant: 'warning' };
  return { label: `Due ${formatDate(due)}`, variant: 'info' };
}

export default function ReviewsListPage() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const [tab, setTab] = useState<Tab>('queue');
  const [query, setQuery] = useState('');

  const isReviewer = user?.role === 'review_committee';
  const isOversight = user?.role === 'superadmin' || user?.role === 'nbte_desk_officer';

  const queue = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.projects
      .filter((p) => ['under_review', 'hold'].includes(p.status))
      .filter((p) => (isReviewer ? p.assigned_reviewer_id === user?.id : true))
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.project_ref.toLowerCase().includes(q) ||
          p.institution_name.toLowerCase().includes(q),
      )
      .sort((a, b) => (a.review_due_at ?? '9999').localeCompare(b.review_due_at ?? '9999'));
  }, [data.projects, isReviewer, query, user?.id]);

  const unassigned = useMemo(
    () => data.projects.filter((p) => p.status === 'submitted' && !p.assigned_reviewer_id),
    [data.projects],
  );

  const completed = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.reviews
      .filter((r) => (isReviewer ? r.reviewer_id === user?.id : true))
      .filter(
        (r) =>
          !q ||
          r.project_ref.toLowerCase().includes(q) ||
          r.reviewer.toLowerCase().includes(q) ||
          (data.projects.find((p) => p.id === r.project_id)?.title ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [data.reviews, data.projects, isReviewer, query, user?.id]);

  const overdue = queue.filter((p) => p.review_due_at && new Date(p.review_due_at).getTime() < Date.now()).length;

  return (
    <div className="reviews-list-page">
      <div className="page-header page-header--row">
        <div>
          <p className="page-eyebrow">Quality assurance</p>
          <h1>{isReviewer ? 'My reviews' : 'Project reviews'}</h1>
          <p>
            {isReviewer
              ? 'Every project assigned to you, with the due date and the ten-check instrument.'
              : 'The committee workload. Assign submissions from the queue and monitor due dates.'}
          </p>
        </div>
        <div className="page-header__actions">
          {isOversight && (
            <Button variant="primary" onClick={() => navigate('/assignments')}>
              Assignment queue
              {unassigned.length > 0 && <span className="btn-count">{unassigned.length}</span>}
            </Button>
          )}
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item">
          <span>In my queue</span>
          <strong>{queue.length}</strong>
          <small>{overdue > 0 ? `${overdue} overdue` : 'Nothing overdue'}</small>
        </div>
        <div className="stat-strip__item">
          <span>Unassigned submissions</span>
          <strong>{unassigned.length}</strong>
          <small>Waiting for a desk officer</small>
        </div>
        <div className="stat-strip__item">
          <span>Reviews completed</span>
          <strong>{completed.length}</strong>
          <small>Across all rounds</small>
        </div>
        <div className="stat-strip__item">
          <span>Average score</span>
          <strong>
            {completed.length
              ? Math.round(completed.reduce((sum, r) => sum + r.total, 0) / completed.length)
              : 0}
            /100
          </strong>
          <small>Optional scoring only</small>
        </div>
      </div>

      <div className="review-toolbar">
        <div className="segmented" role="tablist" aria-label="Review views" data-tour="review-tabs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'queue'}
            className={tab === 'queue' ? 'is-active' : ''}
            onClick={() => setTab('queue')}
          >
            Active queue <span>{queue.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'completed'}
            className={tab === 'completed' ? 'is-active' : ''}
            onClick={() => setTab('completed')}
          >
            Completed <span>{completed.length}</span>
          </button>
        </div>
        <div className="review-toolbar__search">
          <label className="visually-hidden" htmlFor="review-search">Search reviews</label>
          <input
            id="review-search"
            className="input"
            placeholder="Search reference, project, reviewer…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {tab === 'queue' ? (
        <div className="review-queue" data-tour="review-queue">
          {queue.map((p) => {
            const due = dueState(p.review_due_at);
            const mine = p.assigned_reviewer_id === user?.id;
            return (
              <Card key={p.id} hover className="review-queue__card">
                <div className="review-queue__main">
                  <div className="review-queue__meta">
                    <StatusBadge status={p.status} />
                    <Badge variant={due.variant}>{due.label}</Badge>
                    <span className="mono-code">{p.project_ref || 'Draft'}</span>
                  </div>
                  <h3>{p.title}</h3>
                  <p className="review-queue__byline">
                    {p.institution_name} · {p.category} · {p.answers.q15 || 'Stage not recorded'}
                  </p>
                  <p className="review-queue__summary">{p.summary}</p>
                  <div className="review-queue__people">
                    <span>
                      <strong>Reviewer</strong> {p.assigned_reviewer_name ?? 'Unassigned'}
                    </span>
                    {p.status === 'hold' && (
                      <span>
                        <strong>Hold:</strong> {p.hold_note ?? 'Institution must act'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="review-queue__side">
                  <Button variant="primary" onClick={() => navigate(`/reviews/${p.id}`)}>
                    {mine ? 'Continue review' : 'Open review'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/projects/${p.id}`)}>
                    Read submission
                  </Button>
                  {isOversight && !p.assigned_reviewer_id && (
                    <Button variant="ghost" size="sm" onClick={() => navigate('/assignments')}>
                      Assign a reviewer
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
          {queue.length === 0 && (
            <Card>
              <div className="empty-state">
                <h3>Your queue is clear</h3>
                <p>
                  {isReviewer
                    ? 'No project is currently assigned to you. The committee chair assigns work from the desk.'
                    : 'Nothing is under review right now.'}
                </p>
              </div>
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <div className="card-header">
            <div>
              <h3>Completed reviews</h3>
              <p className="dash-subtle">Each round records the exact versions of the summary, photo, caption and restrictions it saw.</p>
            </div>
            <Badge variant="info">{completed.length}</Badge>
          </div>
          <div className="table-wrap">
            <table className="table table--clickable">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Project</th>
                  <th>Reviewer</th>
                  <th>Round</th>
                  <th>Score</th>
                  <th>Decision</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {completed.map((r) => {
                  const project = data.projects.find((p) => p.id === r.project_id);
                  return (
                    <tr key={r.id} onClick={() => project && navigate(`/projects/${project.id}`)}>
                      <td><span className="mono-code">{r.project_ref}</span></td>
                      <td>
                        <span className="cell-strong">{project?.title ?? 'Project removed'}</span>
                        <span className="cell-sub">{r.reason_codes.join(', ')}</span>
                      </td>
                      <td>{r.reviewer}</td>
                      <td>{r.round}</td>
                      <td><strong>{r.total}/100</strong></td>
                      <td>
                        <div className="badge-row">
                          <Badge
                            variant={r.decision === 'approved' ? 'success' : r.decision === 'hold' ? 'warning' : 'danger'}
                          >
                            {r.decision}
                          </Badge>
                          <GradeBadge grade={r.grade} />
                        </div>
                      </td>
                      <td>{formatDate(r.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {completed.length === 0 && (
            <div className="empty-state"><p>No completed reviews match your search.</p></div>
          )}
        </Card>
      )}
    </div>
  );
}
