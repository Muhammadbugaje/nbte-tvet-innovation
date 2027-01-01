// ============================================================================
// NBTE TVET Innovation — Business Rules
// Guardrails that protect the submission, review and publication workflow.
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import {
  addRule,
  deleteRule,
  toggleRule,
  updateRule,
  usePortalData,
} from '../../store/portalStore';
import type { RuleRecord, RuleSeverity } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

const SEVERITIES: RuleSeverity[] = ['critical', 'warning', 'info'];

const SEVERITY_BADGE: Record<RuleSeverity, 'danger' | 'warning' | 'info'> = {
  critical: 'danger',
  warning: 'warning',
  info: 'info',
};

const MODULES = [
  'projects',
  'reviews',
  'publications',
  'enquiries',
  'institutions',
  'users',
  'permissions',
  'settings',
];

const EMPTY_FORM = {
  code: '',
  name: '',
  description: '',
  module: 'projects',
  severity: 'warning' as RuleSeverity,
  enabled: true,
};

type FormState = typeof EMPTY_FORM;

export default function RulesPage() {
  const data = usePortalData();
  const [query, setQuery] = useState('');
  const [module, setModule] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RuleRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.rules.filter((r) => {
      const matchModule = module === 'all' || r.module === module;
      const matchSeverity = severity === 'all' || r.severity === severity;
      const matchQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q);
      return matchModule && matchSeverity && matchQuery;
    });
  }, [data.rules, query, module, severity]);

  const counts = useMemo(
    () => ({
      total: data.rules.length,
      enabled: data.rules.filter((r) => r.enabled).length,
      critical: data.rules.filter((r) => r.severity === 'critical').length,
      disabled: data.rules.filter((r) => !r.enabled).length,
    }),
    [data.rules],
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  };

  const openEdit = (record: RuleRecord) => {
    setEditing(record);
    setForm({
      code: record.code,
      name: record.name,
      description: record.description,
      module: record.module,
      severity: record.severity,
      enabled: record.enabled,
    });
    setError('');
    setOpen(true);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      setError('Code and name are required.');
      return;
    }
    try {
      if (editing) {
        updateRule(editing.id, form);
        toast.success('Rule updated', form.name);
      } else {
        addRule(form);
        toast.success('Rule created', form.name);
      }
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save rule.');
    }
  };

  const remove = async (record: RuleRecord) => {
    if (!(await confirmDialog({ title: `Delete the rule “${record.name}”?`, tone: 'danger', confirmLabel: 'Delete rule' }))) return;
    deleteRule(record.id);
    toast.warning('Rule deleted', record.name);
  };

  return (
    <div className="management-page rules-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Business Rules</h1>
          <p>The guardrails that keep submissions complete and publication trustworthy.</p>
        </div>
        <div className="page-header__actions">
          <Button variant="primary" data-tour="rule-new" onClick={openAdd}>New rule</Button>
        </div>
      </div>

      <div className="summary-strip" data-tour="rule-summary">
        <div className="summary-strip__item">
          <span>Total rules</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Enabled</span>
          <strong>{counts.enabled}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Critical</span>
          <strong>{counts.critical}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Disabled</span>
          <strong>{counts.disabled}</strong>
        </div>
      </div>

      <div className="management-toolbar">
        <Input
          label="Search"
          id="rule-search"
          placeholder="Search rules…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="management-toolbar__actions">
          <select className="input filter-select" value={module} onChange={(e) => setModule(e.target.value)} aria-label="Filter by module">
            <option value="all">All modules</option>
            {MODULES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <select className="input filter-select" value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Filter by severity">
            <option value="all">All severities</option>
            {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="rule-list" data-tour="rule-list">
        {filtered.map((record) => (
          <Card key={record.id} className={`rule-card rule-card--${record.severity} ${record.enabled ? '' : 'is-disabled'}`}>
            <div className="rule-card__main">
              <div className="rule-card__top">
                <span className="mono-code">{record.code}</span>
                <Badge variant={SEVERITY_BADGE[record.severity]}>{record.severity}</Badge>
                <Badge variant="neutral">{record.module}</Badge>
              </div>
              <h3>{record.name}</h3>
              <p>{record.description}</p>
            </div>
            <div className="rule-card__side">
              <button
                type="button"
                className={`status-toggle ${record.enabled ? 'is-on' : ''}`}
                onClick={() => {
                  toggleRule(record.id);
                  toast.info('Rule status changed', `${record.name} is now ${record.enabled ? 'disabled' : 'enabled'}.`);
                }}
                aria-pressed={record.enabled}
              >
                <span className="status-toggle__dot" />
                {record.enabled ? 'Enabled' : 'Disabled'}
              </button>
              <div className="row-actions">
                <Button variant="subtle" size="sm" onClick={() => openEdit(record)}>Edit</Button>
                <Button variant="subtle" size="sm" className="text-danger" onClick={() => remove(record)}>Delete</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {filtered.length === 0 && (
        <Card>
          <div className="empty-state">
            <p>No rules match your filters.</p>
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setModule('all'); setSeverity('all'); }}>
              Clear filters
            </Button>
          </div>
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit rule' : 'New business rule'}
        description="Rules are recorded as policy guardrails. Critical rules should not be disabled in production."
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="rule-form">
              {editing ? 'Save changes' : 'Create rule'}
            </Button>
          </>
        }
      >
        <form id="rule-form" className="form-grid" onSubmit={save} noValidate>
          {error && <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</div>}
          <Input label="Code" id="rule-code" value={form.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="RULE-…" maxLength={24} required />
          <div className="field">
            <label className="field-label" htmlFor="rule-module">Module</label>
            <select id="rule-module" className="input" value={form.module} onChange={(e) => set('module', e.target.value)}>
              {MODULES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="field field--full">
            <Input label="Rule name" id="rule-name" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Dual clearance gate" required />
          </div>
          <div className="field field--full">
            <label className="field-label" htmlFor="rule-description">Description</label>
            <textarea id="rule-description" className="input" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="What the rule enforces and when." />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="rule-severity">Severity</label>
            <select id="rule-severity" className="input" value={form.severity} onChange={(e) => set('severity', e.target.value as RuleSeverity)}>
              {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="check-row" style={{ marginTop: 26 }}>
              <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
              <span>Enabled</span>
            </label>
          </div>
        </form>
      </Modal>
    </div>
  );
}
