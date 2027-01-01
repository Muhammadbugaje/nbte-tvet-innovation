// ============================================================================
// Smart settings (superadmin) — typed, grouped, validated server settings
// from the backend catalogue (core/settings_catalogue.py). Each change is
// checked by the server and written to the audit trail.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { api } from '../../data/apiClient';
import { toast } from '../../store/toastStore';
import { confirmDialog } from '../ui/ConfirmDialog';

interface Entry {
  key: string;
  label: string;
  description: string;
  type: 'int' | 'bool' | 'str' | 'choice';
  group: string;
  value: number | boolean | string;
  default: number | boolean | string;
  is_default: boolean;
  min: number | null;
  max: number | null;
  choices: string[];
  updated_at: string | null;
  updated_by: string | null;
}
interface Group {
  name: string;
  entries: Entry[];
}

const msg = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

function SettingRow({ entry, onSaved }: { entry: Entry; onSaved: (e: Entry) => void }) {
  const [draft, setDraft] = useState(String(entry.value));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setDraft(String(entry.value)), [entry.value]);

  const save = async (value: unknown) => {
    setBusy(true);
    setError('');
    try {
      const next = await api.patch<Entry>(`/api/v1/config/${entry.key}/`, { value });
      onSaved(next);
      toast.success('Setting saved', `${entry.label} updated.`);
    } catch (err) {
      setError(msg(err));
      setDraft(String(entry.value));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      onSaved(await api.post<Entry>(`/api/v1/config/${entry.key}/reset/`));
      toast.success('Back to default', `${entry.label} uses the standard value again.`);
    } catch (err) {
      toast.error('Not reset', msg(err));
    } finally {
      setBusy(false);
    }
  };

  const dirty = draft !== String(entry.value);
  const range =
    entry.type === 'int' && entry.min !== null && entry.max !== null ? `${entry.min}–${entry.max}` : '';

  return (
    <div className="smart-setting">
      <div className="smart-setting__text">
        <strong>
          {entry.label}
          {!entry.is_default && <Badge variant="info">Changed</Badge>}
        </strong>
        <p>{entry.description}</p>
        {error ? (
          <small className="field-error" role="alert">
            {error}
          </small>
        ) : (
          <small>
            Default {String(entry.default)}
            {range ? ` · allowed ${range}` : ''}
            {entry.updated_by ? ` · last changed by ${entry.updated_by}` : ''}
          </small>
        )}
      </div>
      <div className="smart-setting__control">
        {entry.type === 'bool' ? (
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(entry.value)}
            aria-label={entry.label}
            className={`perm-toggle ${entry.value ? 'is-on' : ''}`}
            disabled={busy}
            onClick={() => save(!entry.value)}
          />
        ) : (
          <form
            className="smart-setting__control"
            onSubmit={(e) => {
              e.preventDefault();
              if (dirty) void save(entry.type === 'int' ? draft.trim() : draft);
            }}
          >
            <input
              className="input"
              aria-label={entry.label}
              inputMode={entry.type === 'int' ? 'numeric' : undefined}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              style={entry.type === 'str' ? { width: 220, textAlign: 'left' } : undefined}
            />
            {dirty && (
              <Button type="submit" size="sm" isBusy={busy}>
                Save
              </Button>
            )}
          </form>
        )}
        {!entry.is_default && !dirty && (
          <Button type="button" size="sm" variant="ghost" onClick={reset} disabled={busy}>
            Reset
          </Button>
        )}
      </div>
    </div>
  );
}

export function SmartSettingsPanel() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setGroups((await api.get<{ groups: Group[] }>('/api/v1/config/')).groups);
    } catch (err) {
      setError(msg(err));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const replace = (next: Entry) =>
    setGroups((gs) =>
      (gs ?? []).map((g) => ({ ...g, entries: g.entries.map((e) => (e.key === next.key ? next : e)) })),
    );

  if (error) {
    return (
      <Card>
        <div className="card-body">
          <p className="field-error">{error}</p>
          <Button variant="ghost" onClick={load}>
            Try again
          </Button>
        </div>
      </Card>
    );
  }
  if (!groups) {
    return (
      <Card>
        <div className="card-body skeleton-lines" aria-busy="true">
          <span className="skeleton" />
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      </Card>
    );
  }
  return (
    <div className="settings-stack">
      {groups.map((g) => (
        <Card key={g.name}>
          <div className="card-header">
            <div>
              <h3>{g.name}</h3>
              <p className="dash-subtle">
                {g.entries.filter((e) => !e.is_default).length
                  ? `${g.entries.filter((e) => !e.is_default).length} changed from the standard values`
                  : 'Using the standard values'}
              </p>
            </div>
          </div>
          <div className="card-body" style={{ paddingTop: 0, paddingBottom: 0 }}>
            {g.entries.map((e) => (
              <SettingRow key={e.key} entry={e} onSaved={replace} />
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ account requests */
interface DeletionRequest {
  id: number;
  status: 'pending' | 'approved' | 'declined' | 'withdrawn';
  reason: string;
  created_at: string;
  decided_at: string | null;
  decision_note: string;
  decided_by: string | null;
  user: { id: string; full_name: string; email: string; role: string };
}

const STATUS_VARIANT: Record<DeletionRequest['status'], 'warning' | 'danger' | 'neutral' | 'success'> = {
  pending: 'warning',
  approved: 'danger',
  declined: 'neutral',
  withdrawn: 'neutral',
};

export function AccountRequestsPanel() {
  const [rows, setRows] = useState<DeletionRequest[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api.get<{ results: DeletionRequest[] }>('/api/v1/auth/deletion-requests/')).results);
    } catch (err) {
      toast.error('Could not load requests', msg(err));
      setRows([]);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (row: DeletionRequest, decision: 'approve' | 'decline') => {
    if (decision === 'approve' && !(await confirmDialog({ title: `Close ${row.user.full_name}'s account?`, body: 'They will be signed out everywhere and their account closed. This cannot be undone.', tone: 'danger', confirmLabel: 'Close account', typeToConfirm: row.user.full_name }))) {
      return;
    }
    const note = decision === 'decline' ? window.prompt('Reason for declining (shown to the person):') ?? '' : '';
    setBusy(`${row.id}-${decision}`);
    try {
      await api.post(`/api/v1/auth/deletion-requests/${row.id}/decide/`, { decision, note });
      toast.success(decision === 'approve' ? 'Account closed' : 'Request declined', row.user.email);
      await load();
    } catch (err) {
      toast.error('Not decided', msg(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <div className="card-header">
        <div>
          <h3>Account deletion requests</h3>
          <p className="dash-subtle">Approving switches the account off and blanks optional personal details.</p>
        </div>
      </div>
      <div className="card-body" style={{ paddingTop: 0, paddingBottom: 0 }}>
        {rows === null ? (
          <div className="skeleton-lines" style={{ padding: 'var(--space-4) 0' }}>
            <span className="skeleton" />
            <span className="skeleton" />
          </div>
        ) : rows.length === 0 ? (
          <p className="dash-subtle" style={{ padding: 'var(--space-4) 0' }}>
            No one has asked to close their account.
          </p>
        ) : (
          rows.map((row) => (
            <div className="request-row" key={row.id}>
              <div className="request-row__text">
                <strong>{row.user.full_name}</strong> <span className="dash-subtle">{row.user.email}</span>{' '}
                <Badge variant={STATUS_VARIANT[row.status]}>{row.status}</Badge>
                <p>{row.reason || 'No reason given.'}</p>
                <small className="dash-subtle">
                  Asked {new Date(row.created_at).toLocaleDateString()}
                  {row.decided_by ? ` · decided by ${row.decided_by}` : ''}
                  {row.decision_note ? ` — ${row.decision_note}` : ''}
                </small>
              </div>
              {row.status === 'pending' && (
                <div className="cell-actions">
                  <Button size="sm" variant="ghost" isBusy={busy === `${row.id}-decline`} onClick={() => decide(row, 'decline')}>
                    Decline
                  </Button>
                  <Button size="sm" variant="danger" isBusy={busy === `${row.id}-approve`} onClick={() => decide(row, 'approve')}>
                    Approve
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
