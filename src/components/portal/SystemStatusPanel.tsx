// ============================================================================
// System connection (superadmin) — which backend this site talks to and
// whether its database, migrations, email and storage are healthy.
// Read-only on purpose: connection addresses and secrets live in the server's
// .env and in public/app-config.json, never in a form anyone could change from
// the browser. See docs/DEPLOYMENT_GUIDE.docx.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { api } from '../../data/apiClient';
import { getApiUrl } from '../../data/runtimeConfig';

interface Status {
  version: string;
  debug: boolean;
  database: { engine: string; ok: boolean; latency_ms: number; provider: string };
  migrations: { pending: number; names: string[] };
  email: { configured: boolean; backend: string; host: string; from: string };
  storage: { media_mode: 'links_only' | 'uploads_allowed'; file_storage: string };
  cors_origins: string[];
  allowed_hosts: string[];
  server_time: string;
}

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

function Row({ label, value, tone, hint, i }: { label: string; value: string; tone: Tone; hint?: string; i: number }) {
  return (
    <motion.div className="sys-row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.04 * i } }}>
      <div>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </div>
      <Badge variant={tone}>{value}</Badge>
    </motion.div>
  );
}

export function SystemStatusPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [roundTrip, setRoundTrip] = useState<number | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    const t0 = performance.now();
    try {
      setStatus(await api.get<Status>('/api/v1/system/status/'));
      setRoundTrip(Math.round(performance.now() - t0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The API could not be reached.');
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const s = status;
  return (
    <Card className="sys-panel">
      <div className="sys-panel__head">
        <div>
          <h3>System connection</h3>
          <p className="field-hint">What this site is connected to right now. Addresses and secrets are set on the server, not here.</p>
        </div>
        <Button variant="ghost" onClick={() => void load()} isBusy={busy}>Test connection</Button>
      </div>

      <div className="sys-api">
        <small>API address in use</small>
        <code>{getApiUrl()}</code>
        {roundTrip !== null && <span className="sys-api__rt">{roundTrip} ms round trip</span>}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {s && (
        <div className="sys-rows">
          <Row i={0} label="Database" value={s.database.ok ? `${s.database.engine} · ${s.database.latency_ms} ms` : 'Unreachable'}
            tone={s.database.ok ? (s.database.engine === 'sqlite' ? 'warning' : 'success') : 'danger'}
            hint={s.database.engine === 'sqlite' ? 'Local file database: fine for testing, not for production.' : `Provider ${s.database.provider}`} />
          <Row i={1} label="Database migrations" value={s.migrations.pending === 0 ? 'Up to date' : s.migrations.pending < 0 ? 'Unknown' : `${s.migrations.pending} pending`}
            tone={s.migrations.pending === 0 ? 'success' : 'danger'} hint={s.migrations.names.join(', ') || undefined} />
          <Row i={2} label="Email" value={s.email.configured ? `SMTP · ${s.email.host}` : 'Not configured'}
            tone={s.email.configured ? 'success' : 'warning'}
            hint={s.email.configured ? `Sends as ${s.email.from}` : 'Password-reset and notification emails are only written to the server log. Set the EMAIL_* values in the server .env.'} />
          <Row i={3} label="Media" value={s.storage.media_mode === 'links_only' ? 'Links only' : 'Uploads allowed'} tone="neutral"
            hint="Change it in Smart settings → Media & files." />
          <Row i={4} label="Debug mode" value={s.debug ? 'On' : 'Off'} tone={s.debug ? 'danger' : 'success'}
            hint={s.debug ? 'Turn DJANGO_DEBUG off on any public server.' : undefined} />
          <Row i={5} label="Allowed frontends (CORS)" value={`${s.cors_origins.length}`} tone={s.cors_origins.length ? 'neutral' : 'warning'}
            hint={s.cors_origins.join(' · ') || 'None: browsers will refuse to call the API.'} />
          <Row i={6} label="Server version" value={s.version} tone="neutral" hint={`Server time ${s.server_time}`} />
        </div>
      )}
    </Card>
  );
}
