// ============================================================================
// Act-as sessions (superadmin): live sessions first with "End now", then the
// history — mode, reason, length, requests made, how it ended. Opening a row
// shows the recorded page log (NBTE ICT "every page is recorded").
// ============================================================================

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Icon, relativeTime } from '../ui/icons';
import { listChild, listParent } from '../ui/motion';
import { confirmDialog } from '../ui/ConfirmDialog';
import { api, ApiError } from '../../data/apiClient';
import { API_ENABLED } from '../../data/config';
import { ROLE_LABELS } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import type { UserRole } from '../../types';

interface Session {
  id: number; staff: string; target: string; target_email: string; target_role: UserRole; reason: string;
  mode: 'read' | 'write'; minutes: number; started_at: string; expires_at: string; ended_at: string | null;
  end_reason: string; request_count: number; live: boolean; ip: string; page_log?: Array<{ m: string; p: string; t: string }>;
}
const ENDED: Record<string, string> = { stopped: 'Returned', expired: 'Timed out', ended_by_admin: 'Ended by admin' };

export function ActAsSessions() {
  const [rows, setRows] = useState<Session[] | null>(null);
  const [open, setOpen] = useState<Session | null>(null);
  const load = () => api.get<Session[]>('/api/v1/impersonate/sessions/').then(setRows).catch(() => setRows([]));
  useEffect(() => { if (API_ENABLED) void load(); }, []);
  if (!API_ENABLED || !rows || rows.length === 0) return null;

  const view = async (s: Session) => {
    try { setOpen(await api.get<Session>(`/api/v1/impersonate/sessions/${s.id}/`)); } catch { toast.error('Could not open', 'Try again.'); }
  };
  const end = async (s: Session) => {
    if (!(await confirmDialog({ title: `End ${s.staff}'s act-as session?`, body: `They stop acting as ${s.target} immediately.`, tone: 'warning', confirmLabel: 'End now' }))) return;
    try { await api.post(`/api/v1/impersonate/sessions/${s.id}/end/`, {}); toast.success('Session ended', ''); void load(); }
    catch (err) { toast.error('Could not end it', err instanceof ApiError ? err.message : ''); }
  };
  const length = (s: Session) => {
    const end = s.ended_at ? new Date(s.ended_at).getTime() : Math.min(Date.now(), new Date(s.expires_at).getTime());
    return Math.max(1, Math.round((end - new Date(s.started_at).getTime()) / 60000));
  };

  return (
    <section className="dh-section">
      <div className="dh-section__head">
        <div>
          <h2>Act-as sessions</h2>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 'var(--fs-sm)' }}>Every time a superadmin saw the portal as someone else — why, for how long, and every page they opened.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void load()}><Icon name="refresh" /> Refresh</Button>
      </div>
      <div className="panel">
        <table className="dtable">
          <thead><tr><th>Acted as</th><th>By</th><th>Mode</th><th>Reason</th><th>Length</th><th>Requests</th><th>Outcome</th><th className="col-actions" /></tr></thead>
          <motion.tbody variants={listParent} initial="hidden" animate="shown">
            {rows.slice(0, 25).map((s) => (
              <motion.tr key={s.id} variants={listChild}>
                <td><button type="button" className="link-btn who" onClick={() => void view(s)}><span className="who__text"><strong>{s.target}</strong><small>{ROLE_LABELS[s.target_role] ?? s.target_role} · {s.target_email}</small></span></button></td>
                <td className="muted">{s.staff}</td>
                <td><span className={`chip ${s.mode === 'write' ? 'chip--amber' : ''}`}>{s.mode === 'write' ? 'Changes' : 'Read-only'}</span></td>
                <td className="muted" style={{ maxWidth: 240 }}>{s.reason}</td>
                <td className="tabular">{length(s)} min</td>
                <td className="tabular">{s.request_count}</td>
                <td>{s.live ? <span className="chip chip--amber"><span className="dot" />Live now</span> : <span className="chip">{ENDED[s.end_reason] ?? 'Ended'}</span>}<small className="muted" style={{ display: 'block' }}>{relativeTime(s.started_at)}</small></td>
                <td className="col-actions">{s.live ? <Button variant="ghost" size="sm" onClick={() => void end(s)}>End now</Button> : <button type="button" className="icon-btn" aria-label="Open page log" onClick={() => void view(s)}><Icon name="eye" /></button>}</td>
              </motion.tr>
            ))}
          </motion.tbody>
        </table>
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} variant="drawer" title={open ? `${open.staff} as ${open.target}` : ''} description={open ? `${open.mode === 'write' ? 'Changes allowed' : 'Read-only'} · ${open.minutes} min limit · from ${open.ip || 'unknown IP'}` : ''}>
        {open && (
          <>
            <dl className="facts" style={{ marginBottom: 16 }}>
              <div><dt>Reason</dt><dd>{open.reason}</dd></div>
              <div><dt>Outcome</dt><dd>{open.live ? 'Live now' : ENDED[open.end_reason] ?? 'Ended'}</dd></div>
              <div><dt>Started</dt><dd>{new Date(open.started_at).toLocaleString('en-NG')}</dd></div>
              <div><dt>Requests</dt><dd>{open.request_count}</dd></div>
            </dl>
            <h4 style={{ margin: '0 0 10px' }}>Page log</h4>
            {(open.page_log ?? []).length === 0 ? <p className="muted">Nothing was opened.</p> : (
              <ol className="timeline">
                {(open.page_log ?? []).map((e, i) => (
                  <li key={i} className={e.m !== 'GET' ? 'is-imp' : ''}><strong>{e.m}</strong> <code style={{ fontSize: '0.78rem' }}>{e.p}</code><small>{new Date(e.t).toLocaleTimeString('en-NG')}</small></li>
                ))}
              </ol>
            )}
          </>
        )}
      </Modal>
    </section>
  );
}
