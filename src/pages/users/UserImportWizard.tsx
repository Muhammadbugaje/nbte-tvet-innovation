// ============================================================================
// Import people (API mode) — eehub-2 wizard:
// 1 Template → 2 Upload (drop zone, type/size checked in the browser and on
// the server) → 3 Review (create / update / error per row, nothing saved) →
// 4 Done (counts + temporary passwords shown once, downloadable as CSV).
// ============================================================================

import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Switch';
import { Icon } from '../../components/ui/icons';
import { spring } from '../../components/ui/motion';
import { api, ApiError, downloadFile, upload } from '../../data/apiClient';
import { scheduleHydrate } from '../../data/apiSync';
import { toast } from '../../store/toastStore';
import { burstConfetti } from '../../utils/micro';

interface Row { row: number; email: string; data: Record<string, string>; errors: string[]; action: 'create' | 'update' | 'error' }
interface Preview { token: string; counts: { create: number; update: number; error: number; total: number }; rows: Row[]; truncated: boolean }
interface Result { created: number; updated: number; skipped: number; credentials: Array<{ email: string; full_name: string; temporary_password: string }> }

const STEPS = ['Template', 'Upload', 'Review', 'Done'];
const MAX_MB = 10;

export function UserImportWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [over, setOver] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [skip, setSkip] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reset = () => { setStep(0); setFile(null); setPreview(null); setResult(null); setError(''); setSkip(false); setProgress(null); };
  const close = () => { if (busy) return; onClose(); window.setTimeout(reset, 300); };

  const choose = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    const ext = f.name.split('.').pop()?.toLowerCase();
    if (ext !== 'csv' && ext !== 'xlsx') { setError('Use a .csv or .xlsx file.'); return; }
    if (f.size > MAX_MB * 1024 * 1024) { setError(`The file is larger than ${MAX_MB} MB.`); return; }
    setFile(f);
    setProgress(0);
    const form = new FormData();
    form.append('file', f, f.name);
    try {
      const p = await upload<Preview>('/api/v1/users/import/preview/', form, setProgress);
      setPreview(p);
      setStep(2);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The file could not be read.');
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  };

  const commit = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      const r = await api.post<Result>('/api/v1/users/import/commit/', { token: preview.token, skip_errors: skip });
      setResult(r);
      setStep(3);
      scheduleHydrate(0);
      if (r.created + r.updated > 0) burstConfetti();
      toast.success('Import applied', `${r.created} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ''}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  const downloadCredentials = () => {
    if (!result?.credentials.length) return;
    const esc = (v: string) => `"${v.replace(/"/g, '""').replace(/^([=+\-@\t\r])/, "'$1")}"`;
    const csv = ['email,full_name,temporary_password', ...result.credentials.map((c) => [c.email, c.full_name, c.temporary_password].map(esc).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'nbte-new-accounts.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const canCommit = !!preview && (preview.counts.error === 0 || skip) && preview.counts.create + preview.counts.update > 0;

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!busy}
      size="xl"
      tone="brand"
      icon={<Icon name="upload" size={20} />}
      title="Import people"
      description="Add or update many accounts from a spreadsheet. Nothing is saved until you confirm."
      footer={
        <>
          {step === 1 && <Button variant="ghost" onClick={() => setStep(0)}>Back</Button>}
          {step === 2 && <Button variant="ghost" onClick={() => { setPreview(null); setStep(1); }} disabled={busy}>Choose another file</Button>}
          <span className="actas__spacer" />
          {step === 0 && <Button variant="primary" onClick={() => setStep(1)}>I have my file</Button>}
          {step === 2 && <Button variant="primary" onClick={commit} disabled={!canCommit} isBusy={busy}>Apply {preview ? preview.counts.create + preview.counts.update : 0} change{preview && preview.counts.create + preview.counts.update === 1 ? '' : 's'}</Button>}
          {step === 3 && <Button variant="primary" onClick={close}>Done</Button>}
        </>
      }
    >
      <ol className="dh-steps" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
            <b>{i < step ? <Icon name="check" size={12} strokeWidth={3} /> : i + 1}</b>{s}
          </li>
        ))}
      </ol>

      <AnimatePresence>
        {error && <motion.div className="alert alert-danger" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>{error}</motion.div>}
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0, transition: spring.layer }} exit={{ opacity: 0, x: -18, transition: spring.exit }}>
          {step === 0 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <p className="muted" style={{ margin: 0 }}>Start from the template so the columns match. Each row is matched on <b>email</b>: existing people are updated, new emails become new accounts with a temporary password.</p>
              <div className="dh-grid">
                <button type="button" className="dh-card" onClick={() => void downloadFile('/api/v1/users/import/template/', 'nbte-users-template.xlsx')}>
                  <span className="dh-card__icon"><Icon name="sheet" /></span>
                  <h4>Download the template</h4>
                  <p>Excel file with the columns and a note on each one.</p>
                </button>
                <button type="button" className="dh-card" onClick={() => void downloadFile('/api/v1/users/export/?as=xlsx', 'nbte-users.xlsx')}>
                  <span className="dh-card__icon"><Icon name="download" /></span>
                  <h4>Or start from everyone</h4>
                  <p>Export the current list, edit it, and import it back.</p>
                </button>
              </div>
              <details className="disclose">
                <summary>Columns</summary>
                <div>
                  <table className="err-table">
                    <thead><tr><th>Column</th><th>Required</th><th>Notes</th></tr></thead>
                    <tbody>
                      <tr><td>email</td><td>Yes</td><td>Matches an existing account or creates one.</td></tr>
                      <tr><td>full_name</td><td>Yes</td><td></td></tr>
                      <tr><td>role</td><td>Yes</td><td>nbte_desk_officer, ir_officer, review_committee, ict_publisher, institution_desk_officer, industry_partner</td></tr>
                      <tr><td>institution_id</td><td>For institution officers</td><td>e.g. inst-fpb</td></tr>
                      <tr><td>status</td><td>No</td><td>active (default) or inactive</td></tr>
                      <tr><td>organisation, phone</td><td>No</td><td></td></tr>
                    </tbody>
                  </table>
                  <p className="field-hint">Superadmin accounts and passwords can never be imported. Up to 2,000 rows and 10 MB.</p>
                </div>
              </details>
            </div>
          )}

          {step === 1 && (
            <label
              className={`dropzone ${over ? 'is-over' : ''} ${file ? 'has-file' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); void choose(e.dataTransfer.files?.[0]); }}
            >
              <input ref={input} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void choose(e.target.files?.[0])} />
              <span className="dropzone__icon"><Icon name="upload" size={24} /></span>
              <strong>{file ? file.name : 'Drop your .xlsx or .csv here'}</strong>
              <span>{progress !== null ? 'Checking every row…' : 'or click to choose a file · up to 10 MB'}</span>
              {progress !== null && <div className="meter" style={{ width: '60%' }}><div className="meter__fill" style={{ transform: `scaleX(${Math.max(0.05, progress)})` }} /></div>}
            </label>
          )}

          {step === 2 && preview && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="result-tiles">
                <div className="result-tile is-new"><span>New accounts</span><strong>{preview.counts.create}</strong></div>
                <div className="result-tile is-changed"><span>Updates</span><strong>{preview.counts.update}</strong></div>
                <div className="result-tile is-error"><span>Rows with errors</span><strong>{preview.counts.error}</strong></div>
                <div className="result-tile"><span>Rows in file</span><strong>{preview.counts.total}</strong></div>
              </div>
              {preview.counts.error > 0 && (
                <span className="switch-row">
                  <Switch checked={skip} onChange={setSkip} size="sm" label="Skip rows with errors" />
                  <span>Skip the {preview.counts.error} row{preview.counts.error === 1 ? '' : 's'} with errors and import the rest</span>
                </span>
              )}
              <div className="scroll-box">
                <table className="err-table">
                  <thead><tr><th>Row</th><th>Result</th><th>Email</th><th>Name</th><th>Role</th><th>Problems</th></tr></thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.row} className={r.action === 'error' ? 'is-error' : ''}>
                        <td className="tabular">{r.row}</td>
                        <td><span className={`chip ${r.action === 'create' ? 'chip--green' : r.action === 'update' ? 'chip--blue' : 'chip--red'}`}>{r.action === 'create' ? 'New' : r.action === 'update' ? 'Update' : 'Error'}</span></td>
                        <td>{r.data.email}</td>
                        <td>{r.data.full_name}</td>
                        <td>{r.data.role}</td>
                        <td className="errs">{r.errors.join(' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {preview.truncated && <p className="field-hint">Showing the first 500 rows. Every row is checked.</p>}
            </div>
          )}

          {step === 3 && result && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="result-tiles">
                <div className="result-tile is-new"><span>Added</span><strong>{result.created}</strong></div>
                <div className="result-tile is-changed"><span>Updated</span><strong>{result.updated}</strong></div>
                <div className="result-tile is-error"><span>Skipped</span><strong>{result.skipped}</strong></div>
                <div className="result-tile"><span>Total</span><strong>{result.created + result.updated + result.skipped}</strong></div>
              </div>
              {result.credentials.length > 0 && (
                <>
                  <div className="alert alert-warning" role="note">
                    <strong>Temporary passwords are shown only now.</strong> Download them and share each one privately. Everyone must choose their own password at first sign-in.
                  </div>
                  <div><Button variant="primary" onClick={downloadCredentials}><Icon name="download" /> Download sign-in details (.csv)</Button></div>
                  <div className="scroll-box">
                    <table className="err-table">
                      <thead><tr><th>Email</th><th>Name</th><th>Temporary password</th></tr></thead>
                      <tbody>{result.credentials.map((c) => <tr key={c.email}><td>{c.email}</td><td>{c.full_name}</td><td><code>{c.temporary_password}</code></td></tr>)}</tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}
