// ============================================================================
// Act-as banner — shown while a superadmin is acting as another user (API mode).
// Every action taken here is recorded in the audit log under both names.
// ============================================================================

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { auth, ROLE_LABELS, useAuthUser, useImpersonator } from '../../store/authStore';
import { toast } from '../../store/toastStore';

function remaining(expires?: string) {
  if (!expires) return '';
  const ms = new Date(expires).getTime() - Date.now();
  if (ms <= 0) return 'ending';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(s).padStart(2, '0')} left`;
}

export function ImpersonationBanner() {
  const user = useAuthUser();
  const imp = useImpersonator();
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!imp) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [imp]);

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

  return (
    <AnimatePresence>
      {imp && user && (
        <motion.div
          className="imp-banner"
          role="status"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        >
          <div className="imp-banner__inner">
            <span className="imp-banner__pulse" aria-hidden="true" />
            <span>
              <strong>{imp.full_name}</strong> is acting as <strong>{user.full_name}</strong>
              <span className="imp-banner__role"> · {ROLE_LABELS[user.role]}</span>
            </span>
            <span className="imp-banner__timer">{remaining(imp.expires_at)}</span>
            <button type="button" className="btn btn-sm imp-banner__stop" onClick={stop} disabled={busy}>
              Return to my account
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
