// ============================================================================
// Data Hub (API mode, superadmin) — eehub-2 layout on the NBTE ICT engine.
//   · Dataset cards grouped by area: rows, freshness, dependencies; tap to
//     pick for export, "Peek" opens a masked 5-row preview.
//   · Export: the whole workbook, the picked sheets, a blank template, or one
//     table as CSV. Every export is kept in Recent jobs for re-download.
//   · Import: 4-step stepper — Upload → Preview (new / changed / unchanged /
//     errors per sheet, error rows listed) → Confirm (a safety backup of
//     everything is taken first) → Done. One transaction; any error = nothing.
// ============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Menu, MenuItem, MenuLabel } from '../ui/Menu';
import { Icon, relativeTime } from '../ui/icons';
import { spring, listChild, listParent } from '../ui/motion';
import { confirmDialog } from '../ui/ConfirmDialog';
import { api, ApiError, downloadFile, upload } from '../../data/apiClient';
import { scheduleHydrate } from '../../data/apiSync';
import { toast } from '../../store/toastStore';
import { burstConfetti } from '../../utils/micro';

interface TableInfo { key: string; title: string; count: number; group: string; description: string; icon: string; depends_on: string[]; fields: number; updated_at: string | null }
interface SheetReport { new: number; changed: number; unchanged: number; errors: number; error_rows: Array<{ row: number; message: string }> }
interface Report { token?: string; sheets: Record<string, SheetReport>; errors: number; applied: boolean; dry_run: boolean; backup_job_id?: number; totals?: Totals }
interface Totals { new: number; changed: number; unchanged: number; errors: number }
interface Job { id: number; kind: 'export' | 'import' | 'backup'; status: string; tables: string[]; summary: Record<string, number | boolean | string>; by: string; created_at: string; file_name: string; downloadable: boolean; note: string }
interface Preview { title: string; count: number; columns: string[]; masked: string[]; rows: Array<Record<string, unknown>> }

const STEPS = ['Upload', 'Preview', 'Confirm', 'Done'];
const KIND_LABEL = { export: 'Export', import: 'Import', backup: 'Safety backup' };

function sum(report: Report): Totals {
  return Object.values(report.sheets).reduce((a, s) => ({ new: a.new + s.new, changed: a.changed + s.changed, unchanged: a.unchanged + s.unchanged, errors: a.errors + s.errors }), { new: 0, changed: 0, unchanged: 0, errors: 0 });
}

export function DataHubPanel() {
  const [tables, setTables] = useState<TableInfo[] | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [peek, setPeek] = useState<Preview | null>(null);
  const [step, setStep] = useState(0);
  const [over, setOver] = useState(false);
  const [fileName, setFileName] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = () => {
    api.get<TableInfo[]>('/api/v1/datahub/tables/').then(setTables).catch(() => setTables([]));
    api.get<Job[]>('/api/v1/datahub/jobs/').then(setJobs).catch(() => setJobs([]));
  };
  useEffect(load, []);

  const groups = useMemo(() => {
    const out: Record<string, TableInfo[]> = {};
    (tables ?? []).forEach((t) => { (out[t.group] ||= []).push(t); });
    return out;
  }, [tables]);
  const totalRows = (tables ?? []).reduce((a, t) => a + t.count, 0);
  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  const qs = picked.length ? `tables=${picked.join(',')}` : '';

  const exportNow = async (kind: 'all' | 'picked' | 'template' | 'csv') => {
    try {
      if (kind === 'csv') {
        if (picked.length !== 1) { toast.info('Pick one table', 'CSV holds a single table — select exactly one card.'); return; }
        await downloadFile(`/api/v1/datahub/export/?tables=${picked[0]}&as=csv`, `nbte-${picked[0]}.csv`);
      } else if (kind === 'template') {
        await downloadFile(`/api/v1/datahub/export/?template=1&${qs}`, 'nbte-template.xlsx');
      } else {
        await downloadFile(`/api/v1/datahub/export/?${kind === 'picked' ? qs : ''}`, 'nbte-datahub.xlsx');
      }
      toast.success('Export ready', 'Saved to your downloads and kept in Recent jobs.');
      load();
    } catch (err) {
      toast.error('Export failed', err instanceof ApiError ? err.message : 'Try again.');
    }
  };

  const openPeek = async (key: string) => {
    try { setPeek(await api.get<Preview>(`/api/v1/datahub/tables/${key}/preview/`)); } catch { toast.error('Preview failed', 'Try again.'); }
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) { toast.error('Workbook refused', 'Use the .xlsx workbook from an export.'); return; }
    setFileName(file.name);
    setReport(null);
    setProgress(0);
    const form = new FormData();
    form.append('file', file, file.name);
    try {
      const r = await upload<Report>('/api/v1/datahub/import/preview/', form, setProgress);
      setReport(r);
      setStep(1);
      load();
    } catch (err) {
      toast.error('Workbook refused', err instanceof ApiError ? err.message : 'Try again.');
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  };

  const commit = async () => {
    if (!report?.token) return;
    const t = sum(report);
    const ok = await confirmDialog({
      title: `Apply ${t.new + t.changed} change${t.new + t.changed === 1 ? '' : 's'}?`,
      body: <>A safety backup of every table is taken first, then <b>{t.new} new</b> and <b>{t.changed} changed</b> rows are written in one transaction. Rows are never deleted.</>,
      tone: 'warning', confirmLabel: 'Back up and apply',
      typeToConfirm: t.new + t.changed >= 50 ? 'APPLY' : undefined,
    });
    if (!ok) return;
    setStep(2);
    setBusy(true);
    try {
      const done = await api.post<Report>('/api/v1/datahub/import/commit/', { token: report.token });
      setReport({ ...done, token: undefined });
      setStep(3);
      if (done.applied) {
        burstConfetti();
        toast.success('Import applied', 'Every change was written in one transaction.');
        scheduleHydrate(0);
      }
      load();
    } catch (err) {
      setStep(1);
      toast.error('Import failed', err instanceof ApiError ? err.message : 'Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  const resetImport = () => { setReport(null); setStep(0); setFileName(''); };
  const totals = report ? sum(report) : null;
  const errorRows = report ? Object.entries(report.sheets).flatMap(([key, s]) => s.error_rows.map((r) => ({ key, ...r }))) : [];
  const title = (key: string) => tables?.find((t) => t.key === key)?.title ?? key;

  return (
    <div className="dh-layout">
      <div>
        <div className="stat-tiles">
          <div className="stat-tile"><span className="stat-tile__label">Tables</span><span className="stat-tile__value">{tables?.length ?? '—'}</span><span className="stat-tile__sub">{Object.keys(groups).length} areas</span></div>
          <div className="stat-tile"><span className="stat-tile__label">Rows</span><span className="stat-tile__value">{tables ? totalRows.toLocaleString() : '—'}</span><span className="stat-tile__sub">across every table</span></div>
          <div className="stat-tile"><span className="stat-tile__label">Jobs</span><span className="stat-tile__value">{jobs.length}</span><span className="stat-tile__sub">exports, imports, backups</span></div>
          <div className="stat-tile"><span className="stat-tile__label">Last backup</span><span className="stat-tile__value" style={{ fontSize: '1.05rem', marginTop: 12 }}>{relativeTime(jobs.find((j) => j.kind === 'backup')?.created_at)}</span><span className="stat-tile__sub">taken before each import</span></div>
        </div>

        <section className="dh-section">
          <div className="dh-section__head">
            <h2>Export</h2>
            <div className="mgmt-head__actions">
              <AnimatePresence>
                {picked.length > 0 && (
                  <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}>
                    <Button variant="ghost" size="sm" onClick={() => setPicked([])}>Clear {picked.length}</Button>
                  </motion.span>
                )}
              </AnimatePresence>
              <Menu label="More exports" trigger={(p) => <Button variant="ghost" {...p}>More <Icon name="arrow" size={14} /></Button>}>
                <MenuLabel>{picked.length ? `${picked.length} picked` : 'All tables'}</MenuLabel>
                <MenuItem icon={<Icon name="file" />} onSelect={() => void exportNow('template')}>Blank template (.xlsx)</MenuItem>
                <MenuItem icon={<Icon name="table" />} onSelect={() => void exportNow('csv')} disabled={picked.length !== 1} hint="1 table">One table as CSV</MenuItem>
              </Menu>
              <Button variant="primary" onClick={() => void exportNow(picked.length ? 'picked' : 'all')}>
                <Icon name="download" /> {picked.length ? `Export ${picked.length} table${picked.length === 1 ? '' : 's'}` : 'Export everything'}
              </Button>
            </div>
          </div>
          {tables === null ? (
            <div className="dh-grid">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 150, borderRadius: 18 }} />)}</div>
          ) : Object.entries(groups).map(([group, items]) => (
            <div key={group} style={{ marginBottom: 16 }}>
              <p className="ui-menu__group" style={{ padding: '0 2px 8px' }}>{group}</p>
              <motion.div className="dh-grid" variants={listParent} initial="hidden" animate="shown">
                {items.map((t) => {
                  const on = picked.includes(t.key);
                  return (
                    <motion.div key={t.key} variants={listChild} className={`dh-card ${on ? 'is-picked' : ''}`} role="button" tabIndex={0} aria-pressed={on}
                      onClick={() => toggle(t.key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(t.key); } }}>
                      <div className="dh-card__top">
                        <span className="dh-card__icon"><Icon name={t.icon} /></span>
                        <span className="dh-card__count">{t.count.toLocaleString()}</span>
                      </div>
                      <h4>{t.title}</h4>
                      <p>{t.description}</p>
                      <div className="dh-card__meta">
                        <span className="chip">{t.fields} columns</span>
                        {t.updated_at && <span className="chip">updated {relativeTime(t.updated_at)}</span>}
                        {t.depends_on.length > 0 && <span className="chip" title={`Needs ${t.depends_on.map(title).join(', ')}`}>needs {t.depends_on.length}</span>}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                        <button type="button" className="quick-chip" onClick={(e) => { e.stopPropagation(); void openPeek(t.key); }}><Icon name="eye" size={12} /> Peek</button>
                        <AnimatePresence>{on && <motion.span className="chip chip--green" initial={{ scale: 0 }} animate={{ scale: 1, transition: spring.thumb }} exit={{ scale: 0 }}><Icon name="check" size={11} strokeWidth={3} /> picked</motion.span>}</AnimatePresence>
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>
          ))}
        </section>

        <section className="dh-section">
          <div className="dh-section__head"><h2>Import</h2>{step > 0 && <Button variant="ghost" size="sm" onClick={resetImport} disabled={busy}>Start over</Button>}</div>
          <div className="panel" style={{ padding: 18 }}>
            <ol className="dh-steps" aria-label="Import steps">
              {STEPS.map((s, i) => (
                <li key={s} className={i === step ? (step === 3 && report && !report.applied ? 'is-failed' : 'is-current') : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
                  <b>{i < step ? <Icon name="check" size={12} strokeWidth={3} /> : i + 1}</b>{s}
                </li>
              ))}
            </ol>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: spring.layer }} exit={{ opacity: 0, y: -6, transition: spring.exit }}>
                {step === 0 && (
                  <label className={`dropzone ${over ? 'is-over' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                    onDrop={(e) => { e.preventDefault(); setOver(false); void choose(e.dataTransfer.files?.[0]); }}>
                    <input ref={input} type="file" accept=".xlsx" onChange={(e) => void choose(e.target.files?.[0])} />
                    <span className="dropzone__icon"><Icon name="upload" size={24} /></span>
                    <strong>{fileName || 'Drop an edited workbook here'}</strong>
                    <span>{progress !== null ? 'Checking every row in a dry run…' : 'or click to choose · .xlsx from an export · nothing is saved yet'}</span>
                    {progress !== null && <div className="meter" style={{ width: '60%' }}><div className="meter__fill" style={{ transform: `scaleX(${Math.max(0.05, progress)})` }} /></div>}
                  </label>
                )}
                {(step === 1 || step === 2) && report && totals && (
                  <div style={{ display: 'grid', gap: 12 }}>
                    <p className="muted" style={{ margin: 0 }}><Icon name="sheet" size={14} /> {fileName}</p>
                    <div className="result-tiles">
                      <div className="result-tile is-new"><span>New</span><strong>{totals.new}</strong></div>
                      <div className="result-tile is-changed"><span>Changed</span><strong>{totals.changed}</strong></div>
                      <div className="result-tile"><span>Unchanged</span><strong>{totals.unchanged}</strong></div>
                      <div className="result-tile is-error"><span>Errors</span><strong>{totals.errors}</strong></div>
                    </div>
                    <div className="scroll-box">
                      <table className="err-table">
                        <thead><tr><th>Sheet</th><th>New</th><th>Changed</th><th>Unchanged</th><th>Errors</th></tr></thead>
                        <tbody>{Object.entries(report.sheets).map(([k, s]) => (
                          <tr key={k} className={s.errors ? 'is-error' : ''}><td>{title(k)}</td><td className="tabular">{s.new}</td><td className="tabular">{s.changed}</td><td className="tabular muted">{s.unchanged}</td><td className="tabular">{s.errors || '—'}</td></tr>
                        ))}</tbody>
                      </table>
                    </div>
                    {errorRows.length > 0 && (
                      <details className="disclose" open>
                        <summary>{errorRows.length} row{errorRows.length === 1 ? '' : 's'} to fix</summary>
                        <div className="scroll-box">
                          <table className="err-table"><tbody>{errorRows.slice(0, 200).map((r) => <tr key={`${r.key}-${r.row}`} className="is-error"><td>{title(r.key)}</td><td className="tabular">row {r.row}</td><td className="errs">{r.message}</td></tr>)}</tbody></table>
                        </div>
                      </details>
                    )}
                    {totals.errors > 0 ? (
                      <div className="alert alert-warning">Fix the {totals.errors} error{totals.errors === 1 ? '' : 's'} in the workbook and upload it again. Any error stops the whole import, so nothing has changed.</div>
                    ) : (
                      <div className="mgmt-head__actions">
                        <Button variant="primary" onClick={commit} isBusy={busy} disabled={!totals.new && !totals.changed}><Icon name="shield" /> Back up and apply {totals.new + totals.changed}</Button>
                        <Button variant="ghost" onClick={resetImport} disabled={busy}>Discard</Button>
                        {!totals.new && !totals.changed && <span className="muted">Nothing would change.</span>}
                      </div>
                    )}
                  </div>
                )}
                {step === 3 && report && (
                  <div className="empty" style={{ padding: 28 }}>
                    <motion.span className="empty__icon" style={{ background: report.applied ? 'var(--success-subtle)' : 'var(--danger-subtle)', color: report.applied ? 'var(--success)' : 'var(--danger)' }} initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0, transition: spring.thumb }}>
                      <Icon name={report.applied ? 'check' : 'x'} size={26} strokeWidth={2.6} />
                    </motion.span>
                    <h3>{report.applied ? 'Import applied' : 'Nothing was changed'}</h3>
                    <p>{report.applied ? `${totals?.new} new and ${totals?.changed} changed rows written. A safety backup was taken first (job #${report.backup_job_id}).` : 'The import found errors and rolled everything back.'}</p>
                    <Button variant="ghost" onClick={resetImport}>Import another workbook</Button>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        <section className="dh-section">
          <div className="dh-section__head"><h2>Recent jobs</h2><Button variant="ghost" size="sm" onClick={load}><Icon name="refresh" /> Refresh</Button></div>
          <div className="panel">
            {jobs.length === 0 ? (
              <div className="empty"><span className="empty__icon"><Icon name="history" size={22} /></span><h3>No jobs yet</h3><p>Exports, imports and safety backups appear here.</p></div>
            ) : (
              <table className="dtable">
                <thead><tr><th>Job</th><th>Status</th><th>Tables</th><th>By</th><th>When</th><th className="col-actions" /></tr></thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id}>
                      <td><span className="who"><span className="dh-card__icon" style={{ width: 32, height: 32 }}><Icon name={j.kind === 'backup' ? 'shield' : j.kind === 'import' ? 'upload' : 'download'} /></span><span className="who__text"><strong>{KIND_LABEL[j.kind]} #{j.id}</strong><small>{j.file_name || j.note}</small></span></span></td>
                      <td><span className={`chip ${j.status === 'succeeded' ? 'chip--green' : j.status === 'failed' ? 'chip--red' : 'chip--blue'}`}><span className="dot" />{j.status}</span>
                        {j.kind === 'import' && j.summary && typeof j.summary.new === 'number' && <small className="muted" style={{ marginLeft: 6 }}>+{String(j.summary.new)} ~{String(j.summary.changed)}</small>}</td>
                      <td className="muted">{j.tables.length > 3 ? `${j.tables.length} tables` : j.tables.map(title).join(', ')}</td>
                      <td className="muted">{j.by}</td>
                      <td className="muted tabular">{relativeTime(j.created_at)}</td>
                      <td className="col-actions">{j.downloadable && <button type="button" className="icon-btn" aria-label={`Download job ${j.id}`} onClick={() => void downloadFile(`/api/v1/datahub/jobs/${j.id}/download/`, j.file_name)}><Icon name="download" /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      <aside className="dh-guide" aria-label="How the Data Hub works">
        <h3>How this works</h3>
        <ol>
          <li>Pick tables (or none for everything) and <b>export</b> the workbook.</li>
          <li>Edit it in Excel. Each row is matched on its <b>id</b>; give new rows a new id.</li>
          <li><b>Upload</b> it. A dry run shows exactly what would change — nothing is saved.</li>
          <li><b>Apply</b>. A safety backup of every table is taken, then all changes are written in one transaction.</li>
        </ol>
        <p style={{ marginTop: 12 }}><Icon name="lock" size={13} /> Passwords and files are never exported. Formulas are refused on import and neutralised on export. Only superadmins can use the Data Hub, and never while acting as someone else.</p>
      </aside>

      <Modal open={!!peek} onClose={() => setPeek(null)} size="xl" title={peek ? `${peek.title} — first rows` : ''} description={peek ? `${peek.count.toLocaleString()} rows · ${peek.columns.length} columns${peek.masked.length ? ` · ${peek.masked.length} hidden for privacy` : ''}` : ''} icon={<Icon name="eye" size={20} />}>
        {peek && (
          <div className="scroll-box" style={{ maxHeight: '60vh' }}>
            <table className="err-table">
              <thead><tr>{peek.columns.map((c) => <th key={c}>{c}{peek.masked.includes(c) && ' (hidden)'}</th>)}</tr></thead>
              <tbody>{peek.rows.map((r, i) => <tr key={i}>{peek.columns.map((c) => <td key={c}>{String(r[c] ?? '')}</td>)}</tr>)}</tbody>
            </table>
            {peek.rows.length === 0 && <p className="muted" style={{ padding: 12 }}>This table is empty.</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
