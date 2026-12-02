// ============================================================================
// NBTE TVET Innovation — Projects List Page
// ============================================================================

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { usePortalData } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';

const STATUS_BADGE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary'> = {
  draft: 'neutral',
  submitted: 'info',
  under_review: 'warning',
  approved: 'success',
  published: 'primary',
  hold: 'danger',
  rejected: 'danger',
  withdrawn: 'neutral',
};

const STATUSES = [
  { value: 'all', label: 'All status' },
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'approved', label: 'Approved / cleared' },
  { value: 'published', label: 'Published' },
  { value: 'hold', label: 'On hold' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

export default function ProjectsListPage() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('all');

  const visible = useMemo(() => {
    if (user?.role === 'institution_desk_officer' && user.institution_id) {
      return data.projects.filter((p) => p.institution_id === user.institution_id);
    }
    return data.projects;
  }, [data.projects, user]);

  const categories = useMemo(
    () => Array.from(new Set(visible.map((p) => p.category))).sort(),
    [visible],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visible.filter((p) => {
      const matchStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchCategory = category === 'all' || p.category === category;
      const matchSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.institution_name.toLowerCase().includes(q) ||
        p.project_ref.toLowerCase().includes(q);
      return matchStatus && matchCategory && matchSearch;
    });
  }, [visible, statusFilter, category, searchQuery]);

  const counts = useMemo(() => {
    return {
      total: visible.length,
      pending: visible.filter((p) => p.status === 'submitted' || p.status === 'under_review').length,
      published: visible.filter((p) => p.status === 'published').length,
    };
  }, [visible]);

  return (
    <div className="projects-list-page">
      <div className="page-header" data-tour="page-header">
        <h1>{user?.role === 'institution_desk_officer' ? 'My Projects' : 'Projects'}</h1>
        <p>
          {counts.total} projects · {counts.pending} in the clearance pipeline · {counts.published} published
        </p>
      </div>

      <div className="filters-bar" data-tour="project-filters">
        <div className="filter-group">
          <label className="filter-label" htmlFor="project-status">Status</label>
          <select
            id="project-status"
            className="input filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label className="filter-label" htmlFor="project-category">Category</label>
          <select
            id="project-category"
            className="input filter-select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="filter-group search-group">
          <Input
            label="Search"
            id="project-search"
            placeholder="Search by title, institution or reference…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <Button variant="primary" data-tour="project-submit" onClick={() => navigate('/projects/submit')}>Submit New Project</Button>
      </div>

      <Card>
        <div className="card-body">
          <div className="table-wrap" data-tour="project-table">
            <table className="table table--clickable">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Title</th>
                  <th>Institution</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} onClick={() => navigate(`/projects/${p.id}`)}>
                    <td><span className="mono-code">{p.project_ref || 'Draft'}</span></td>
                    <td><span className="cell-strong">{p.title}</span></td>
                    <td>{p.institution_name}</td>
                    <td>{p.category}</td>
                    <td>
                      <Badge variant={STATUS_BADGE[p.status]}>
                        {p.status.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="cell-arrow">→</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 && (
            <div className="empty-state">
              <p>No projects found matching your criteria.</p>
              <Button variant="ghost" size="sm" onClick={() => { setStatusFilter('all'); setCategory('all'); setSearchQuery(''); }}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
