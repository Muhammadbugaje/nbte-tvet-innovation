// ============================================================================
// Audit log (API mode, superadmin): every create / change / delete, sign-in,
// act-as session, document and import — with who, on whose behalf, and what.
// ============================================================================

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { api } from '../../data/apiClient';
import { API_ENABLED } from '../../data/config';

interface Entry {
  id: number;
  actor: string;
  impersonator: string | null;
  action: string;
  model_label: string;
  object_pk: string;
  object_repr: string;
  changes: Record<string, { old?: unknown; new?: unknown }> | null;
  note: string;
  ip: string;
  created_at: string;
}

const TONE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  create: 'success', update: 'info', delete: 'danger', impersonation_start: 'warning', impersonation_stop: 'warning',
  document_issue: 'success', document_revoke: 'danger', datahub_import: 'warning', datahub_export: 'neutral',
  config_change: 'warning', device_signed_out: 'neutral', data_export: 'neutral', login: 'neutral',
};

interface ActAs {
  id: number;
  staff: string;
  target: string;
  target_email: string;
  reason: string;
  started_at: string;
  expires_at: string;
  ended_at: string | null;
}

/** Act-as history (port of NBTE ICT impersonation log): who acted as whom, why, and for how long. */
function ActAsHistory() {
  const [rows, setRows] = useState<ActAs[] | null>(null);
  useEffect(() => {
    if (!API_ENABLED) return;
    api.get<ActAs[]>('/api/v1/impersonate/sessions/').then(setRows).catch(() => setRows([]));
  }, []);
  if (!API_ENABLED || !rows || rows.length === 0) return null;
  const minutes = (r: ActAs) => {
    const end = r.ended_at ? new Date(r.ended_at) : new Date(Math.min(Date.now(), new Date(r.expires_at).getTime()));
    return Math.max(1, Math.round((end.getTime() - new Date(r.started_at).getTime()) / 60000));
  };
  const live = (r: ActAs) => !r.ended_at && new Date(r.expires_at).getTime() > Date.now();
  return (
    <Card className="actas-card">
      <div className="card-header">
        <div>
          <h3>Act-as sessions</h3>
          <p className="dash-subtle">Every time a superadmin worked as someone else. Each is time-boxed and fully audited.</p>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Started</th><th>Superadmin</th><th>Acted as</th><th>Reason</th><th>Length</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 10).map((r) => (
              <tr key={r.id}>
                <td className="mono-code">{new Date(r.started_at).toLocaleString()}</td>
                <td>{r.staff}</td>
                <td><span className="cell-strong">{r.target}</span><br /><small className="dash-subtle">{r.target_email}</small></td>
                <td>{r.reason}</td>
                <td>{live(r) ? <Badge variant="warning">Live now</Badge> : `${minutes(r)} min`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const show = (v: unknown) => (v === undefined || v === null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v)).slice(0, 160);

export default function AuditLogPage() {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ count: number; results: Entry[] } | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    if (!API_ENABLED) return;
    const params = new URLSearchParams({ page: String(page) });
    if (q.trim()) params.set('q', q.trim());
    if (action) params.set('action', action);
    const t = setTimeout(() => {
      api.get<{ count: number; results: Entry[] }>(`/api/v1/audit/?${params}`).then(setData).catch(() => setData({ count: 0, results: [] }));
    }, 200);
    return () => clearTimeout(t);
  }, [q, action, page]);

  return (
    <div>
      <div className="page-header page-header--row">
        <div>
          <h1>Audit log</h1>
          <p>{data ? `${data.count.toLocaleString()} recorded events` : 'Loading…'} · kept on the server, read-only</p>
        </div>
      </div>
      <ActAsHistory />
      {!API_ENABLED && <div className="alert alert-info">The audit log is recorded by the live NBTE server (VITE_DATA_BACKEND=api).</div>}
      <div className="filters-bar">
        <input className="input" placeholder="Search who or what…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className="input filter-select" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
          <option value="">All actions</option>
          {Object.keys(TONE).map((a) => <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>)}
        </select>
      </div>
      <Card>
        {!data ? (
          <div className="skeleton-stack">{Array.from({ length: 6 }, (_, i) => <span key={i} className="skeleton-line" />)}</div>
        ) : (
          <ul className="audit-list">
            {data.results.map((e, i) => (
              <motion.li key={e.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i, 12) * 0.02 } }}>
                <button type="button" className="audit-list__row" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                  <Badge variant={TONE[e.action] ?? 'neutral'}>{e.action.replace(/_/g, ' ')}</Badge>
                  <span className="audit-list__what"><strong>{e.object_repr || e.object_pk}</strong> <small>{e.model_label}</small></span>
                  <span className="audit-list__who">
                    {e.actor || 'System'}
                    {e.impersonator && <small> via {e.impersonator}</small>}
                  </span>
                  <time>{new Date(e.created_at).toLocaleString()}</time>
                </button>
                {open === e.id && (
                  <motion.div className="audit-list__detail" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                    {e.note && <p>{e.note}</p>}
                    {e.changes && Object.keys(e.changes).length > 0 && (
                      <table className="table">
                        <thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
                        <tbody>
                          {Object.entries(e.changes).map(([f, c]) => (
                            <tr key={f}><td>{f}</td><td className="muted">{show(c.old)}</td><td>{show(c.new)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <small className="muted">IP {e.ip || 'unknown'}</small>
                  </motion.div>
                )}
              </motion.li>
            ))}
            {data.results.length === 0 && <li className="muted">No events match.</li>}
          </ul>
        )}
        {data && data.count > 50 && (
          <div className="datahub__actions">
            <Button variant="ghost" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span className="muted">Page {page} of {Math.ceil(data.count / 50)}</span>
            <Button variant="ghost" size="sm" disabled={page * 50 >= data.count} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
