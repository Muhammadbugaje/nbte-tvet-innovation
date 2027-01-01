// ============================================================================
// Act-as banner — shown while a superadmin acts as another user (API mode).
// Amber glass bar: who is acting as whom, read-only / changes badge, a
// countdown ring with the end time, collapse (remembered), and Return.
// ============================================================================

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { auth, ROLE_LABELS, useAuthUser, useImpersonator } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { spring } from '../ui/motion';

const COLLAPSE_KEY = 'nbte-imp-collapsed';

function left(expires?: string) {
  if (!expires) return { ms: 0, label: '' };
  const ms = Math.max(0, new Date(expires).getTime() - Date.now());
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return { ms, label: `${m}:${String(s).padStart(2, '0')}` };
}

export function ImpersonationBanner() {
  const user = useAuthUser();
  const imp = useImpersonator();
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem(COLLAPSE_KEY);
      return saved === null ? window.innerWidth <= 720 : saved === '1';
    } catch { return false; }
  });

  useEffect(() => {
    if (!imp) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [imp]);

  useEffect(() => {
    document.body.classList.toggle('is-acting-as', !!imp);
    return () => document.body.classList.remove('is-acting-as');
  }, [imp]);

  const toggle = () => setCollapsed((c) => {
    try { localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1'); } catch { /* private mode */ }
    return !c;
  });

  const stop = async () => {
    setBusy(true);
    try {
      await auth.stopImpersonating();
      toast.success('Back to your account', 'The act-as session has ended.');
    } catch (err) {
      toast.error('Could not end act-as', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remaining = left(imp?.expires_at);
  const total = imp?.started_at && imp?.expires_at
    ? new Date(imp.expires_at).getTime() - new Date(imp.started_at).getTime()
    : 30 * 60000;
  const frac = Math.max(0, Math.min(1, remaining.ms / (total || 1)));
  const C = 2 * Math.PI * 9;
  const ends = imp?.expires_at ? new Date(imp.expires_at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' }) : '';
  const readOnly = imp?.mode !== 'write';

  return (
    <AnimatePresence>
      {imp && user && (
        <motion.div
          className={`imp-banner ${collapsed ? 'is-collapsed' : ''} ${remaining.ms < 60000 ? 'is-ending' : ''}`}
          role="status"
          aria-live="polite"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={spring.layer}
        >
          <div className="imp-banner__inner">
            <span className="imp-banner__pill"><span className="imp-banner__pulse" aria-hidden="true" />Acting as</span>
            <motion.span className="imp-banner__who" layout transition={spring.snappy}>
              <strong>{collapsed ? user.full_name.split(' ')[0] : user.full_name}</strong>
              {!collapsed && <span className="imp-banner__role"> · {ROLE_LABELS[user.role]}</span>}
            </motion.span>
            <span className={`imp-banner__mode ${readOnly ? '' : 'is-write'}`}>{readOnly ? 'Read-only' : 'Changes allowed'}</span>
            {!collapsed && <span className="imp-banner__by">by {imp.full_name}{imp.reason ? ` — “${imp.reason}”` : ''}</span>}
            <span className="imp-banner__timer" title={`Ends at ${ends}`}>
              <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                <circle cx="11" cy="11" r="9" className="imp-ring__track" />
                <circle cx="11" cy="11" r="9" className="imp-ring__fill" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
              </svg>
              <span className="tabular">{remaining.label}</span>
              {!collapsed && <small>ends {ends}</small>}
            </span>
            <button type="button" className="imp-banner__stop" onClick={stop} disabled={busy}>
              {busy ? 'Returning…' : collapsed ? 'Return' : `Return to ${imp.full_name.split(' ')[0]}`}
            </button>
            <button type="button" className="imp-banner__collapse" onClick={toggle} aria-label={collapsed ? 'Expand banner' : 'Collapse banner'} aria-expanded={!collapsed}>
              <motion.svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" animate={{ rotate: collapsed ? 180 : 0 }} transition={spring.snappy}>
                <path d="m15 6-6 6 6 6" />
              </motion.svg>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
