// ============================================================================
// NBTE TVET Research & Innovation — Assignment queue
// The NBTE desk assigns each Submitted project to one active committee
// reviewer with a due date. Reassignment is refused once a review exists.
// ============================================================================

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/workflow/Badges';
import { assignReviewer, usePortalData } from '../../store/portalStore';
import type { ProjectRecord } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';

function formatDate(value?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AssignmentQueuePage() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ProjectRecord | null>(null);
  const [reviewerId, setReviewerId] = useState('');
  const [dueAt, setDueAt] = useState('');

  const reviewers = useMemo(
    () => data.users.filter((u) => u.role === 'review_committee' && u.status === 'active'),
    [data.users],
  );

  const workload = useMemo(() => {
    const map = new Map<string, number>();
    data.projects
      .filter((p) => p.status === 'under_review')
      .forEach((p) => {
        if (!p.assigned_reviewer_id) return;
        map.set(p.assigned_reviewer_id, (map.get(p.assigned_reviewer_id) ?? 0) + 1);
      });
    return map;
  }, [data.projects]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.projects
      .filter((p) => ['submitted', 'under_review'].includes(p.status))
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.project_ref.toLowerCase().includes(q) || p.institution_name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aAssigned = a.assigned_reviewer_id ? 1 : 0;
        const bAssigned = b.assigned_reviewer_id ? 1 : 0;
        if (aAssigned !== bAssigned) return aAssigned - bAssigned;
        return (a.review_due_at ?? '9999').localeCompare(b.review_due_at ?? '9999');
      });
  }, [data.projects, query]);

  const unassignedCount = rows.filter((p) => !p.assigned_reviewer_id).length;
  const overdueCount = rows.filter(
    (p) => p.assigned_reviewer_id && p.review_due_at && new Date(p.review_due_at).getTime() < Date.now(),
  ).length;

  const openAssign = (project: ProjectRecord) => {
    setSelected(project);
    setReviewerId(project.assigned_reviewer_id ?? reviewers[0]?.id ?? '');
    const base = project.review_due_at
      ? new Date(project.review_due_at)
      : new Date(Date.now() + data.settings.defaultReviewDays * 86_400_000);
    setDueAt(base.toISOString().slice(0, 10));
  };

  const save = () => {
    if (!selected) return;
    try {
      assignReviewer(selected.id, reviewerId, dueAt, user?.full_name);
      toast.success('Reviewer assigned', `${selected.project_ref} is due ${dueAt}.`);
      setSelected(null);
    } catch (err) {
      toast.error('Assignment blocked', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="assignment-page">
      <div className="page-header page-header--row">
        <div>
          <p className="page-eyebrow">Quality assurance</p>
          <h1>Assignment queue</h1>
          <p>Assign each submitted project to one active committee reviewer and set the due date.</p>
        </div>
        <div className="page-header__actions">
          <Button variant="ghost" onClick={() => navigate('/reviews')}>Open review queue</Button>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item">
          <span>Waiting for a reviewer</span>
          <strong>{unassignedCount}</strong>
          <small>Status is Submitted</small>
        </div>
        <div className="stat-strip__item">
          <span>Active reviews</span>
          <strong>{rows.length - unassignedCount}</strong>
          <small>Assigned and in progress</small>
        </div>
        <div className="stat-strip__item">
          <span>Overdue reviews</span>
          <strong>{overdueCount}</strong>
          <small>{overdueCount ? 'Chase the reviewer' : 'All inside the window'}</small>
        </div>
        <div className="stat-strip__item">
          <span>Active reviewers</span>
          <strong>{reviewers.length}</strong>
          <small>Committee members</small>
        </div>
      </div>

      <div className="assignment-grid">
        <Card className="assignment-main">
          <div className="card-header">
            <div>
              <h3>Projects to assign</h3>
              <p className="dash-subtle">Unassigned projects appear first. Default review window: {data.settings.defaultReviewDays} days.</p>
            </div>
            <Badge variant={unassignedCount ? 'warning' : 'success'}>{unassignedCount} unassigned</Badge>
          </div>

          <div className="review-toolbar__search" style={{ marginBottom: '1rem' }}>
            <label className="visually-hidden" htmlFor="assign-search">Search projects</label>
            <input
              id="assign-search"
              className="input"
              placeholder="Search reference, project or institution…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Institution</th>
                  <th>Reviewer</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const late = p.assigned_reviewer_id && p.review_due_at && new Date(p.review_due_at).getTime() < Date.now();
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className="cell-strong">{p.title}</span>
                        <span className="cell-sub mono-code">{p.project_ref || 'Draft'}</span>
                      </td>
                      <td>{p.institution_name}</td>
                      <td>
                        {p.assigned_reviewer_name ? (
                          <span>{p.assigned_reviewer_name}</span>
                        ) : (
                          <Badge variant="warning">Unassigned</Badge>
                        )}
                      </td>
                      <td>
                        {p.review_due_at ? (
                          <Badge variant={late ? 'danger' : 'info'}>{formatDate(p.review_due_at)}</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td><StatusBadge status={p.status} /></td>
                      <td className="table-actions">
                        <Button variant={p.assigned_reviewer_id ? 'ghost' : 'primary'} size="sm" onClick={() => openAssign(p)}>
                          {p.assigned_reviewer_id ? 'Reassign' : 'Assign'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && (
            <div className="empty-state">
              <h3>Everything is assigned</h3>
              <p>No submitted project is waiting for a reviewer.</p>
            </div>
          )}
        </Card>

        <Card className="assignment-side">
          <div className="card-header"><h3>Reviewer workload</h3><Badge variant="info">{reviewers.length}</Badge></div>
          <div className="workload-list">
            {reviewers.map((reviewer) => {
              const load = workload.get(reviewer.id) ?? 0;
              return (
                <div className="workload-item" key={reviewer.id}>
                  <span className="avatar avatar--sm">{reviewer.full_name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
                  <div>
                    <strong>{reviewer.full_name}</strong>
                    <span>{load === 0 ? 'No active reviews' : `${load} active review${load === 1 ? '' : 's'}`}</span>
                  </div>
                  <Badge variant={load === 0 ? 'success' : load > 2 ? 'danger' : 'info'}>{load}</Badge>
                </div>
              );
            })}
          </div>
          <p className="dash-subtle">
            Reassignment is refused as soon as a review has been submitted, so the audit trail always shows who decided.
          </p>
        </Card>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Assign ${selected?.project_ref ?? 'project'}`}
        description="The project moves to Under review and the reviewer is notified by a simulated email."
        size="md"
      >
        {selected && (
          <>
            <div className="assign-context">
              <strong>{selected.title}</strong>
              <span>{selected.institution_name}</span>
              <span>Current status: {selected.status.replace(/_/g, ' ')}</span>
            </div>
            <div className="form-grid">
              <div className="field field--full">
                <label className="field-label" htmlFor="assign-reviewer">Committee reviewer</label>
                <select id="assign-reviewer" className="input" value={reviewerId} onChange={(e) => setReviewerId(e.target.value)}>
                  {reviewers.map((reviewer) => (
                    <option key={reviewer.id} value={reviewer.id}>
                      {reviewer.full_name} — {workload.get(reviewer.id) ?? 0} active
                    </option>
                  ))}
                </select>
              </div>
              <div className="field field--full">
                <label className="field-label" htmlFor="assign-due">Review due date</label>
                <input id="assign-due" className="input" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
                <span className="field-hint">The reviewer sees an overdue flag once this date passes.</span>
              </div>
            </div>
          </>
        )}
        <div className="modal-actions">
          <Button variant="ghost" onClick={() => setSelected(null)}>Cancel</Button>
          <Button variant="primary" onClick={save}>Assign reviewer</Button>
        </div>
      </Modal>
    </div>
  );
}
