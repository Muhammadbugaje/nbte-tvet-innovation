// ============================================================================
// NBTE TVET Innovation — Excel Import / Export Workspace
// Real exports from the persisted store, workbook preview and validated import.
// ============================================================================

import { useMemo, useRef, useState } from 'react';
import { API_ENABLED } from '../../data/config';
import { DataHubPanel } from '../../components/portal/DataHubPanel';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { importRows, usePortalData } from '../../store/portalStore';
import type { ExportTable } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import {
  downloadAllWorkbook,
  downloadExport,
  downloadTemplate,
  EXCEL_TABLES,
  readSheet,
  tableMeta,
} from '../../utils/excel';

type ImportState =
  | { status: 'idle' }
  | { status: 'reading'; file: string }
  | { status: 'preview'; file: string; rows: Array<Record<string, unknown>> }
  | { status: 'done'; file: string; rows: number }
  | { status: 'error'; message: string };

export default function ExcelImportExportPage() {
  if (API_ENABLED) {
    return (
      <div className="excel-page">
        <div className="page-header page-header--row">
          <div>
            <h1>Data Hub</h1>
            <p>Export the live registries to Excel, edit offline, preview every change, then apply it in one transaction.</p>
          </div>
          <div className="page-header__actions">
            <Link to="/settings" className="btn btn-ghost">Back to settings</Link>
          </div>
        </div>
        <DataHubPanel />
      </div>
    );
  }
  return <LocalExcelImportExport />;
}

function LocalExcelImportExport() {
  const data = usePortalData();
  const [table, setTable] = useState<ExportTable>('institutions');
  const [importTable, setImportTable] = useState<ExportTable>('institutions');
  const [state, setState] = useState<ImportState>({ status: 'idle' });
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const counts: Record<ExportTable, number> = {
    institutions: data.institutions.length,
    projects: data.projects.length,
    users: data.users.length,
    reviews: data.reviews.length,
    enquiries: data.enquiries.length,
    categories: data.categories.length,
    requestTypes: data.requestTypes.length,
    rules: data.rules.length,
  };

  const meta = tableMeta(importTable);
  const previewColumns = useMemo(() => {
    if (state.status === 'preview' && state.rows[0]) return Object.keys(state.rows[0]).slice(0, 6);
    return meta.columns.slice(0, 6);
  }, [state, meta]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setState({ status: 'error', message: 'That file is larger than 8 MB. Split it into smaller workbooks.' });
      return;
    }
    setState({ status: 'reading', file: file.name });
    try {
      const rows = await readSheet(file);
      if (!rows.length) {
        setState({ status: 'error', message: 'No rows found. Check that the first sheet has a header row and data.' });
        return;
      }
      setState({ status: 'preview', file: file.name, rows });
    } catch (err) {
      setState({ status: 'error', message: err instanceof Error ? err.message : 'Could not read that workbook.' });
    }
  };

  const confirmImport = () => {
    if (state.status !== 'preview') return;
    try {
      const count = importRows(importTable, state.rows);
      setState({ status: 'done', file: state.file, rows: count });
      if (count === 0) {
        toast.warning('Nothing imported', 'Every row was missing a required field or already existed.');
      } else {
        toast.success('Import complete', `${count} row${count === 1 ? '' : 's'} added to ${meta.label.toLowerCase()}.`);
      }
    } catch (err) {
      setState({ status: 'error', message: err instanceof Error ? err.message : 'Import failed.' });
    }
  };

  return (
    <div className="excel-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Excel Import / Export</h1>
          <p>Move data in and out of the portal with validated Excel workbooks.</p>
        </div>
        <div className="page-header__actions">
          <Link to="/settings" className="btn btn-ghost">Back to settings</Link>
          <Button variant="primary" onClick={() => { downloadAllWorkbook(); toast.success('Export ready', 'All 8 tables downloaded as one workbook.'); }}>
            Export everything
          </Button>
        </div>
      </div>

      <div className="summary-strip">
        <div className="summary-strip__item"><span>Tables</span><strong>{EXCEL_TABLES.length}</strong></div>
        <div className="summary-strip__item"><span>Institutions</span><strong>{counts.institutions}</strong></div>
        <div className="summary-strip__item"><span>Projects</span><strong>{counts.projects}</strong></div>
        <div className="summary-strip__item"><span>Records</span><strong>{Object.values(counts).reduce((a, b) => a + b, 0)}</strong></div>
      </div>

      <div className="excel-layout">
        {/* Export */}
        <Card>
          <div className="card-header">
            <div>
              <h3>1. Export data</h3>
              <p className="dash-subtle">Choose a table, then download a formatted workbook.</p>
            </div>
            <Badge variant="info">.xlsx</Badge>
          </div>
          <div className="card-body">
            <div className="table-picker">
              {EXCEL_TABLES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className={`table-picker__item ${table === t.value ? 'is-active' : ''}`}
                  onClick={() => setTable(t.value)}
                >
                  <span className="table-picker__label">{t.label}</span>
                  <span className="table-picker__count">{counts[t.value]}</span>
                </button>
              ))}
            </div>
            <div className="export-preview">
              <div>
                <strong>{tableMeta(table).label}</strong>
                <p>{tableMeta(table).description}</p>
                <div className="export-columns">
                  {tableMeta(table).columns.map((c) => <span key={c} className="mono-code">{c}</span>)}
                </div>
              </div>
            </div>
            <Button
              variant="primary"
              block
              onClick={() => {
                const n = downloadExport(table);
                toast.success('Export downloaded', `${n} ${tableMeta(table).label.toLowerCase()} rows.`);
              }}
            >
              Download {tableMeta(table).label} ({counts[table]})
            </Button>
          </div>
        </Card>

        {/* Import */}
        <Card>
          <div className="card-header">
            <div>
              <h3>2. Import data</h3>
              <p className="dash-subtle">Upload a workbook, preview it, then confirm.</p>
            </div>
            <Badge variant={state.status === 'done' ? 'success' : state.status === 'error' ? 'danger' : 'warning'}>
              {state.status === 'idle' ? 'Ready' : state.status === 'reading' ? 'Reading…' : state.status === 'preview' ? 'Review' : state.status === 'done' ? 'Imported' : 'Error'}
            </Badge>
          </div>
          <div className="card-body">
            <div className="field">
              <label className="field-label" htmlFor="import-table">Target table</label>
              <select
                id="import-table"
                className="input"
                value={importTable}
                onChange={(e) => { setImportTable(e.target.value as ExportTable); setState({ status: 'idle' }); }}
              >
                {EXCEL_TABLES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            <div
              className={`import-drop ${dragging ? 'is-dragging' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFile(e.dataTransfer.files?.[0]);
              }}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => { void handleFile(e.target.files?.[0]); e.target.value = ''; }}
                className="sr-only"
                id="excel-file"
              />
              <button type="button" className="import-drop__button" onClick={() => inputRef.current?.click()}>
                <span className="import-drop__icon" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                  </svg>
                </span>
                <strong>{state.status === 'reading' ? 'Reading file…' : 'Choose a workbook'}</strong>
                <small>or drag and drop .xlsx, .xls or .csv (max 8 MB)</small>
              </button>
            </div>

            <p className="field-hint">
              Expected columns: {meta.columns.map((c) => <span key={c} className="mono-code">{c}</span>)}
            </p>

            {state.status === 'error' && (
              <div className="alert alert-danger" role="alert" style={{ marginTop: 'var(--space-3)' }}>
                {state.message}
              </div>
            )}

            {state.status === 'done' && (
              <div className="alert alert-success" role="alert" style={{ marginTop: 'var(--space-3)' }}>
                Imported <strong>{state.rows}</strong> row{state.rows === 1 ? '' : 's'} from {state.file}.
                <button type="button" className="link-button" onClick={() => setState({ status: 'idle' })}>Import another</button>
              </div>
            )}

            {state.status === 'preview' && (
              <div className="import-preview">
                <div className="import-preview__head">
                  <strong>{state.file}</strong>
                  <span>{state.rows.length} row{state.rows.length === 1 ? '' : 's'} detected</span>
                </div>
                <div className="table-wrap">
                  <table className="table table--compact">
                    <thead>
                      <tr>{previewColumns.map((c) => <th key={c}>{c}</th>)}</tr>
                    </thead>
                    <tbody>
                      {state.rows.slice(0, 5).map((row, i) => (
                        <tr key={i}>
                          {previewColumns.map((c) => (
                            <td key={c}>{String(row[c] ?? '—').slice(0, 40)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="import-preview__actions">
                  <Button variant="ghost" onClick={() => setState({ status: 'idle' })}>Cancel</Button>
                  <Button variant="primary" onClick={confirmImport}>
                    Import {state.rows.length} row{state.rows.length === 1 ? '' : 's'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Templates */}
      <Card>
        <div className="card-header">
          <div>
            <h3>3. Download a template</h3>
            <p className="dash-subtle">Templates contain the exact headers the importer expects, plus one example row.</p>
          </div>
          <Badge variant="neutral">8 templates</Badge>
        </div>
        <div className="card-body">
          <div className="template-grid">
            {EXCEL_TABLES.map((t) => (
              <div className="template-card" key={t.value}>
                <div>
                  <strong>{t.label}</strong>
                  <small>{t.columns.length} columns · {counts[t.value]} current records</small>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { downloadTemplate(t.value); toast.success('Template downloaded', `${t.label} template saved.`); }}
                >
                  Template
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card className="excel-help">
        <div className="card-header"><h3>Import rules</h3></div>
        <div className="card-body">
          <ul className="help-list">
            <li>The first row must contain column headers; extra columns are ignored.</li>
            <li>Rows with a duplicate unique key (institution code, user email, category code) are skipped.</li>
            <li>Imported projects are attached to the institution matching <span className="mono-code">institution_code</span>.</li>
            <li>The import only adds records — it never deletes or overwrites existing data.</li>
            <li>Download a full backup before importing a large workbook.</li>
          </ul>
        </div>
      </Card>
    </div>
  );
}
