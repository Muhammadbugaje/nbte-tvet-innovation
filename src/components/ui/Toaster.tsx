// ============================================================================
// NBTE TVET Innovation — Global Toaster (Liquid Glass)
// Toasts spring in from the top-right, re-flow with layout springs when one
// leaves, and drain a thin timer rail. Hover pauses nothing (store-driven),
// but the rail is decorative only.
// ============================================================================

import { AnimatePresence, motion } from 'framer-motion';
import { useToasts, dismissToast } from '../../store/toastStore';

const ICONS: Record<string, string> = {
  success: 'M20 6 9 17l-5-5',
  danger: 'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  warning: 'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  info: 'M12 16v-4m0-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
};

export function Toaster() {
  const toasts = useToasts();
  return (
    <div className="toasts-container" aria-label="Notifications" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            className={`toast app-toast glass-toast toast-${t.type}`}
            initial={{ opacity: 0, y: -14, scale: 0.94, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transition: { type: 'spring', stiffness: 420, damping: 30 } }}
            exit={{ opacity: 0, x: 40, scale: 0.96, filter: 'blur(4px)', transition: { duration: 0.2 } }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.1, right: 0.6 }}
            onDragEnd={(_, info) => { if (info.offset.x > 90) dismissToast(t.id); }}
          >
            <span className={`app-toast__icon app-toast__icon--${t.type}`} aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICONS[t.type]} />
              </svg>
            </span>
            <div className="toast__body">
              <div className="toast__title">{t.title}</div>
              {t.message && <div className="toast__message">{t.message}</div>}
            </div>
            <button type="button" className="toast__close" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
            {t.duration > 0 && <span className="glass-toast__rail" aria-hidden="true" style={{ animationDuration: `${t.duration}ms` }} />}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
