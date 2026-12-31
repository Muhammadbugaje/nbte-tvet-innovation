// ============================================================================
// Data Hub (API mode, superadmin) — ported from the NBTE ICT System Data Hub.
// Export any registry to Excel (with a README sheet and a blank template),
// edit offline, then upload: the server dry-runs the whole workbook in one
// transaction and shows new / changed / unchanged / error rows per sheet.
// Nothing is written until you confirm, and any error rolls everything back.
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { api, ApiError, downloadFile, upload } from '../../data/apiClient';
import { scheduleHydrate } from '../../data/apiSync';
import { toast } from '../../store/toastStore';

interface TableInfo { key: string; title: string; count: number }
interface SheetReport { new: number; changed: number; unchanged: number; errors: number; error_rows: Array<{ row: number; message: string }> }
interface Report { token?: string; sheets: Record<string, SheetReport>; errors: number; applied: boolean; dry_run: boolean }

export function DataHubPanel() {
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [committing, setCommitting] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = () => api.get<TableInfo[]>('/api/v1/datahub/tables/').then(setTables).catch(() => setTables([]));
  useEffect(() => void load(), []);

  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  const qs = picked.length ? `tables=${picked.join(',')}` : '';

  const preview = async (file: File | undefined) => {
    if (!file) return;
    setReport(null);
    setProgress(0);
    const form = new FormData();
    form.append('file', file, file.name);
    try {
      setReport(await upload<Report>('/api/v1/datahub/import/preview/', form, setProgress));
    } catch (err) {
      toast.error('Workbook refused', err instanceof ApiError ? err.message : 'Try again.');
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  };

  const commit = async () => {
    if (!report?.token) return;
    setCommitting(true);
    try {
      const done = await api.post<Report>('/api/v1/datahub/import/commit/', { token: report.token });
      setReport({ ...done, token: undefined });
      if (done.applied) {
        toast.success('Import applied', 'Every change was written in one transaction.');
        scheduleHydrate(0);
        void load();
      }
    } catch (err) {
      toast.error('Import failed', err instanceof ApiError ? err.message : 'Nothing was changed.');
    } finally {
      setCommitting(false);
    }
  };

  const totals = report
    ? Object.values(report.sheets).reduce((a, s) => ({ new: a.new + s.new, changed: a.changed + s.changed }), { new: 0, changed: 0 })
    : null;

  return (
    <div className="datahub">
      <Card>
        <div className="card-header">
          <h3>1 · Export</h3>
          <Badge variant="info">{picked.length ? `${picked.length} selected` : 'All tables'}</Badge>
        </div>
        <div className="datahub__tables">
          {tables.map((t, i) => (
            <motion.button
              type="button"
              key={t.key}
              className={`datahub__table ${picked.includes(t.key) ? 'is-on' : ''}`}
              onClick={() => toggle(t.key)}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { delay: i * 0.03 } }}
              whileTap={{ scale: 0.97 }}
              aria-pressed={picked.includes(t.key)}
            >
              <strong>{t.title}</strong>
              <small>{t.count.toLocaleString()} rows</small>
            </motion.button>
          ))}
        </div>
        <div className="datahub__actions">
          <Button variant="primary" onClick={() => downloadFile(`/api/v1/datahub/export/?${qs}`, 'nbte-datahub.xlsx')}>Download workbook</Button>
          <Button variant="ghost" onClick={() => downloadFile(`/api/v1/datahub/export/?template=1&${qs}`, 'nbte-template.xlsx')}>Blank template</Button>
        </div>
        <p className="dash-subtle">Each sheet has a README, header notes and a hidden key column. Passwords and files are never exported.</p>
      </Card>

      <Card>
        <div className="card-header"><h3>2 · Upload and preview</h3></div>
        <label className={`datahub__drop ${progress !== null ? 'is-busy' : ''}`}>
          <input ref={input} type="file" accept=".xlsx" hidden onChange={(e) => preview(e.target.files?.[0])} />
          <strong>Choose an edited .xlsx</strong>
          <small>Rows are matched by id. Formulas are refused. Nothing is saved yet.</small>
          {progress !== null && (
            <span className="progress-bar" aria-label="Upload progress">
              <motion.span className="progress-bar__fill" animate={{ width: `${Math.round(progress * 100)}%` }} />
            </span>
          )}
        </label>

        <AnimatePresence>
          {report && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <table className="table datahub__report">
                <thead><tr><th>Sheet</th><th>New</th><th>Changed</th><th>Unchanged</th><th>Errors</th></tr></thead>
                <tbody>
                  {Object.entries(report.sheets).map(([key, s]) => (
                    <tr key={key} className={s.errors ? 'has-errors' : ''}>
                      <td>{tables.find((t) => t.key === key)?.title ?? key}</td>
                      <td>{s.new}</td><td>{s.changed}</td><td className="muted">{s.unchanged}</td>
                      <td>{s.errors ? <Badge variant="danger">{s.errors}</Badge> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {Object.entries(report.sheets).flatMap(([key, s]) => s.error_rows.map((r) => ({ key, ...r }))).slice(0, 30).map((r) => (
                <div key={`${r.key}-${r.row}`} className="alert alert-danger datahub__error">
                  <strong>{r.key} · row {r.row}</strong> {r.message}
                </div>
              ))}
              {report.applied ? (
                <div className="alert alert-success">Applied — {totals?.new} new, {totals?.changed} changed.</div>
              ) : report.errors ? (
                <div className="alert alert-warning">Fix the {report.errors} error{report.errors === 1 ? '' : 's'} and upload again. Nothing was changed.</div>
              ) : (
                <div className="datahub__actions">
                  <Button variant="primary" isBusy={committing} onClick={commit} disabled={!totals?.new && !totals?.changed}>
                    Apply {totals?.new} new and {totals?.changed} changed
                  </Button>
                  <Button variant="ghost" onClick={() => setReport(null)}>Discard</Button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </div>
  );
}
