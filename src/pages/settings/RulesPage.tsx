// ============================================================================
// NBTE TVET Innovation — Rules Management
// Portal operating rules that govern submission, review and publication
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { toast } from '../../store/toastStore';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

type Severity = 'low' | 'medium' | 'high' | 'critical';

interface RuleRecord {
  id: string;
  code: string;
  title: string;
  summary: string;
  category: string;
  severity: Severity;
  active: boolean;
  appliesTo: string[];
  created_at: string;
}

const DEFAULT_RULES: RuleRecord[] = [
  {
    id: 'rule-001', code: 'PUB-01', title: 'Publication gate',
    summary: 'Only the institution name, project title, summary and a cleared photo may be published to the public showcase. Internal scores and reviewer notes remain confidential.',
    category: 'Publication', severity: 'critical', active: true,
    appliesTo: ['ict_publisher', 'superadmin'], created_at: new Date().toISOString(),
  },
  {
    id: 'rule-002', code: 'SUB-02', title: '39-question instrument',
    summary: 'Every project submission must complete all 39 questions of the NBTE innovation instrument before it can be submitted for review.',
    category: 'Submission', severity: 'high', active: true,
    appliesTo: ['institution_desk_officer', 'superadmin'], created_at: new Date().toISOString(),
  },
  {
    id: 'rule-003', code: 'REV-03', title: '10-point assessment',
    summary: 'Reviews use the NBTE 10-point checklist covering problem statement, methodology, feasibility, budget, sustainability and more. A score below 6 returns the project.',
    category: 'Review', severity: 'high', active: true,
    appliesTo: ['review_committee', 'superadmin'], created_at: new Date().toISOString(),
  },
  {
    id: 'rule-004', code: 'CLR-04', title: 'Clearance versions',
    summary: 'Summary and photo each carry independent clearance versions. Re-submission of either field increments its version and resets clearance to pending.',
    category: 'Clearance', severity: 'medium', active: true,
    appliesTo: ['nbte_desk_officer', 'review_committee', 'ict_publisher', 'superadmin'], created_at: new Date().toISOString(),
  },
  {
    id: 'rule-005', code: 'ENQ-05', title: 'Enquiry routing',
    summary: 'Industry enquiries must be routed to the relevant institution within 5 working days. High-priority enquiries require a response within 3 days.',
    category: 'Enquiries', severity: 'medium', active: true,
    appliesTo: ['ir_officer', 'superadmin'], created_at: new Date().toISOString(),
  },
  {
    id: 'rule-006', code: 'ACC-06', title: 'Role-based access',
    summary: 'Portal sections are gated by role. Superadmin can override any permission. Inactive accounts cannot sign in.',
    category: 'Access', severity: 'critical', active: true,
    appliesTo: ['superadmin'], created_at: new Date().toISOString(),
  },
];

function loadRules(): RuleRecord[] {
  const stored = localStorage.getItem('nbte-rules');
  if (stored) try { return JSON.parse(stored); } catch { /* fall through */ }
  return DEFAULT_RULES;
}

type FormState = {
  code: string;
  title: string;
  summary: string;
  category: string;
  severity: Severity;
  active: boolean;
  appliesTo: string;
};

export default function RulesPage() {
  const [rules, setRules] = useState<RuleRecord[]>(loadRules);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RuleRecord | null>(null);
  const [form, setForm] = useState<FormState>({ code: '', title: '', summary: '', category: '', severity: 'medium', active: true, appliesTo: '' });
  const [error, setError] = useState('');

  const categories = useMemo(() => Array.from(new Set(rules.map((r) => r.category))).sort(), [rules]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rules.filter((r) => {
      const matchCat = categoryFilter === 'all' || r.category === categoryFilter;
      const matchQuery = !q || r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [rules, query, categoryFilter]);

  const severityBadge: Record<Severity, 'danger' | 'warning' | 'info' | 'success'> = {
    low: 'info', medium: 'warning', high: 'danger', critical: 'danger',
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = () => {
    if (!form.code?.trim() || !form.title?.trim() || !form.summary?.trim()) {
      setError('Code, title and summary are required.');
      return;
    }
    const code = form.code.trim().toUpperCase().replace(/\s+/g, '-');
    if (!editing && rules.some((r) => r.code === code)) {
      setError('A rule with this code already exists.');
      return;
    }
    const appliesTo = form.appliesTo.split(',').map((s) => s.trim()).filter(Boolean);
    const next: RuleRecord = {
      id: editing?.id || `rule-${Date.now()}`,
      code,
      title: form.title.trim(),
      summary: form.summary.trim(),
      category: form.category || 'General',
      severity: form.severity,
      active: form.active,
      appliesTo,
      created_at: editing?.created_at ?? new Date().toISOString(),
    };
    const updated = editing
      ? rules.map((r) => (r.id === editing.id ? next : r))
      : [next, ...rules];
    setRules(updated);
    localStorage.setItem('nbte-rules', JSON.stringify(updated));
    toast.success('Rule saved', `${next.code} — ${next.title}.`);
    setOpen(false);
  };

  const remove = async (rule: RuleRecord) => {
    if (!(await confirmDialog({ title: `Delete rule ${rule.code}?`, body: 'The workflow stops checking this rule.', tone: 'danger', confirmLabel: 'Delete rule' }))) return;
    const updated = rules.filter((r) => r.id !== rule.id);
    setRules(updated);
    localStorage.setItem('nbte-rules', JSON.stringify(updated));
    toast.warning('Rule removed', `${rule.code} is no longer enforced.`);
  };

  const toggleActive = (rule: RuleRecord) => {
    const updated = rules.map((r) => (r.id === rule.id ? { ...r, active: !r.active } : r));
    setRules(updated);
    localStorage.setItem('nbte-rules', JSON.stringify(updated));
  };

  return (
    <div className="rules-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Portal rules</h1>
          <p>Operating rules that govern submission, review, clearance and publication.</p>
        </div>
        <div className="page-header__actions">
          <Button variant="primary" onClick={() => { setEditing(null); setForm({ code: '', title: '', summary: '', category: '', severity: 'medium', active: true, appliesTo: '' }); setOpen(true); }}>
            Add rule
          </Button>
        </div>
      </div>

      <div className="filters-bar">
        <div className="filter-group">
          <label className="filter-label">Category</label>
          <select id="rule-category" className="input filter-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="filter-group search-group">
          <Input id="rule-search" label="Search" placeholder="Search by code, title or summary…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <Card>
        <div className="card-body">
          <div className="table-wrap">
            <table className="table table--clickable">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Rule</th>
                  <th>Category</th>
                  <th>Severity</th>
                  <th>Applies to</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td><span className="mono-code">{r.code}</span></td>
                    <td>
                      <span className="cell-strong">{r.title}</span>
                      <span className="cell-sub">{r.summary}</span>
                    </td>
                    <td>{r.category}</td>
                    <td><Badge variant={severityBadge[r.severity]}>{r.severity}</Badge></td>
                    <td>{r.appliesTo.join(', ') || 'All roles'}</td>
                    <td>
                      <Badge variant={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={r.active}
                          className={`perm-toggle ${r.active ? 'is-on' : ''}`}
                          onClick={() => toggleActive(r)}
                          aria-label={`${r.code} active status`}
                        />
                        <Button variant="subtle" size="sm" onClick={() => { setEditing(r); setForm({ ...r, appliesTo: r.appliesTo.join(', ') }); setOpen(true); }}>
                          Edit
                        </Button>
                        <Button variant="subtle" size="sm" className="text-danger" onClick={() => remove(r)}>
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 && (
            <div className="empty-state">
              <p>No rules match your filters.</p>
              <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setCategoryFilter('all'); }}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit rule' : 'Add rule'}
        description={editing ? `Update ${editing.code} — ${editing.title}.` : 'Create a new portal operating rule.'}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="rule-form">{editing ? 'Save changes' : 'Add rule'}</Button>
          </>
        }
      >
        <form id="rule-form" className="form-grid" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
          {error && <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</div>}
          <div className="field field--full">
            <label className="field-label" htmlFor="rule-code">Rule code</label>
            <Input id="rule-code" value={form.code} onChange={(e) => set('code', e.target.value)} placeholder="e.g. PUB-01" required maxLength={20} />
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="rule-title">Title</label>
            <Input id="rule-title" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Publication gate" required />
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="rule-summary">Summary</label>
            <textarea id="rule-summary" className="input" rows={3} value={form.summary} onChange={(e) => set('summary', e.target.value)} placeholder="What does this rule require…" required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="rule-category-field">Category</label>
            <Input id="rule-category-field" value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="e.g. Publication" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="rule-severity">Severity</label>
            <select id="rule-severity" className="input" value={form.severity} onChange={(e) => set('severity', e.target.value as Severity)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="rule-applies">Applies to roles (comma-separated)</label>
            <Input id="rule-applies" value={form.appliesTo} onChange={(e) => set('appliesTo', e.target.value)} placeholder="e.g. ict_publisher, superadmin" hint="Leave blank to apply to all roles" />
          </div>
          <div className="field field--full">
            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', cursor: 'pointer' }}>
              <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} />
              Active rule
            </label>
          </div>
        </form>
      </Modal>

      <div className="dash-note" style={{ marginTop: 'var(--space-6)' }}>
        <span className="dash-note__icon" aria-hidden="true">i</span>
        Rules are stored in your browser (localStorage). They guide portal behaviour and are shown
        to users where relevant.
      </div>
    </div>
  );
}
