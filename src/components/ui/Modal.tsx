// ============================================================================
// NBTE TVET Innovation — Modal / Drawer
// Liquid-glass dialog that materialises (blur + scale + opacity), traps focus,
// returns focus to its trigger, stacks (Esc closes only the top layer) and
// can be a right-edge drawer. Reduced motion → cross-fade (MotionConfig).
// ============================================================================

import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { materialize, scrim, spring } from './motion';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** center (default) or a drawer pinned to the right edge */
  variant?: 'center' | 'drawer';
  /** A small icon tile beside the title. */
  icon?: React.ReactNode;
  tone?: 'default' | 'danger' | 'warning' | 'brand';
  footer?: React.ReactNode;
  /** false: Esc / backdrop do nothing (e.g. while saving). */
  dismissible?: boolean;
  className?: string;
  children: React.ReactNode;
}

const stack: string[] = [];
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

const drawerMotion = {
  hidden: { x: '104%', opacity: 0.6 },
  shown: { x: 0, opacity: 1, transition: spring.drawer },
  gone: { x: '104%', opacity: 0.6, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } },
};

export function Modal({
  open, onClose, title, description, size = 'md', variant = 'center', icon, tone = 'default',
  footer, dismissible = true, className = '', children,
}: ModalProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dismissRef = useRef(dismissible);
  dismissRef.current = dismissible;

  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    stack.push(id);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // First focus: [data-autofocus], else first field, else the panel itself.
    const t = window.setTimeout(() => {
      const root = panel.current;
      if (!root) return;
      const target = root.querySelector<HTMLElement>('[data-autofocus]')
        ?? root.querySelector<HTMLElement>('.modal__body input, .modal__body select, .modal__body textarea')
        ?? root;
      target.focus({ preventScroll: true });
    }, 40);

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === 'Escape' && dismissRef.current) {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === 'Tab' && panel.current) {
        const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      const i = stack.lastIndexOf(id);
      if (i >= 0) stack.splice(i, 1);
      if (!stack.length) document.body.style.overflow = prevOverflow;
      trigger?.focus?.({ preventScroll: true });
    };
  }, [open, id]);

  if (typeof document === 'undefined') return null;
  const drawer = variant === 'drawer';
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="overlay"
          className={`modal-overlay ${drawer ? 'modal-overlay--drawer' : ''}`}
          role="presentation"
          variants={scrim}
          initial="hidden"
          animate="shown"
          exit="gone"
          onMouseDown={(e) => { if (e.target === e.currentTarget && dismissible) onClose(); }}
        >
          <motion.div
            ref={panel}
            tabIndex={-1}
            className={`modal modal--${size} ${drawer ? 'modal--drawer' : ''} modal--tone-${tone} ${className}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={title ? undefined : 'Dialog'}
            aria-describedby={description ? descId : undefined}
            variants={drawer ? drawerMotion : materialize}
            initial="hidden"
            animate="shown"
            exit="gone"
          >
            <div className="modal__header">
              {icon && <span className={`modal__icon modal__icon--${tone}`} aria-hidden="true">{icon}</span>}
              <div className="modal__heading">
                {title && <h2 className="modal__title" id={titleId}>{title}</h2>}
                {description && <p className="modal__description" id={descId}>{description}</p>}
              </div>
              {dismissible && (
                <button type="button" className="modal__close" onClick={onClose} aria-label="Close dialog">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              )}
            </div>
            <div className="modal__body">{children}</div>
            {footer && <div className="modal__footer">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
