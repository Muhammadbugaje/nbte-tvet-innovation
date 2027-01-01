// ============================================================================
// Idle sign-out (security.idle_minutes smart setting, NBTE ICT session policy).
// A signed-in screen left untouched warns one minute before the limit with a
// live countdown ring, then signs out. Any activity in any tab resets it.
// 0 turns it off. Act-as sessions have their own server-side end time.
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { auth, useAuthUser } from '../../store/authStore';
import { usePortalData } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import { API_ENABLED } from '../../data/config';

const WARN_MS = 60_000;
const KEY = 'nbte-last-activity';

export function IdleGuard() {
  const user = useAuthUser();
  const data = usePortalData();
  const minutes = Number((data.settings as { idleMinutes?: number }).idleMinutes ?? 30);
  const limit = minutes * 60_000;
  const [warnLeft, setWarnLeft] = useState<number | null>(null);
  const last = useRef(Date.now());

  useEffect(() => {
    if (!API_ENABLED || !user || !minutes) return;
    let lastWrite = 0;
    const bump = () => {
      const now = Date.now();
      last.current = now;
      if (now - lastWrite > 5000) {
        lastWrite = now;
        try { localStorage.setItem(KEY, String(now)); } catch { /* private mode */ }
      }
    };
    const onStorage = (e: StorageEvent) => { if (e.key === KEY && e.newValue) last.current = Number(e.newValue); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));
    window.addEventListener('storage', onStorage);
    bump();
    const t = window.setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle >= limit) {
        window.clearInterval(t);
        setWarnLeft(null);
        auth.logout();
        toast.info('Signed out for your security', `No activity for ${minutes} minutes.`);
      } else if (idle >= limit - WARN_MS) {
        setWarnLeft(limit - idle);
      } else {
        setWarnLeft(null);
      }
    }, 1000);
    return () => {
      window.clearInterval(t);
      events.forEach((ev) => window.removeEventListener(ev, bump));
      window.removeEventListener('storage', onStorage);
    };
  }, [user, limit, minutes]);

  const secs = Math.ceil((warnLeft ?? 0) / 1000);
  const C = 2 * Math.PI * 34;
  return (
    <Modal
      open={warnLeft !== null}
      onClose={() => { last.current = Date.now(); setWarnLeft(null); }}
      size="sm"
      tone="warning"
      title="Still there?"
      description={`For your security you will be signed out after ${minutes} minutes without activity.`}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={() => auth.logout()}>Sign out now</Button>
          <Button variant="primary" type="button" data-autofocus onClick={() => { last.current = Date.now(); setWarnLeft(null); }}>Stay signed in</Button>
        </>
      }
    >
      <div className="idle-ring" role="timer" aria-live="polite" aria-label={`${secs} seconds left`}>
        <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="34" className="idle-ring__track" />
          <circle cx="42" cy="42" r="34" className="idle-ring__fill" strokeDasharray={C} strokeDashoffset={C * (1 - secs / 60)} />
        </svg>
        <span className="idle-ring__num tabular">{secs}</span>
      </div>
    </Modal>
  );
}
