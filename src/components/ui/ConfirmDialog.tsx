// ============================================================================
// confirmDialog() — promise-based replacement for window.confirm.
//   if (!(await confirmDialog({ title: 'Delete rule?', tone: 'danger' }))) return;
// Options: typeToConfirm (type the name to enable the button), withReason
// (returns the reason text), withPassword (returns the password for a
// server-side re-check). Resolves null/false when cancelled.
// ============================================================================

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';

export interface ConfirmOptions {
  title: string;
  body?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'brand';
  typeToConfirm?: string;
  withReason?: { label: string; placeholder?: string; required?: boolean };
  withPassword?: boolean;
}
export interface ConfirmResult { reason: string; password: string }

interface Pending extends ConfirmOptions { resolve: (v: ConfirmResult | null) => void }

let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Full result (reason/password) or null when cancelled. */
export function confirmAsk(opts: ConfirmOptions): Promise<ConfirmResult | null> {
  current?.resolve(null);
  return new Promise((resolve) => {
    current = { ...opts, resolve };
    emit();
  });
}

/** Boolean form for simple yes/no questions. */
export async function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return (await confirmAsk(opts)) !== null;
}

const ICONS = {
  danger: <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />,
  warning: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  brand: <><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></>,
};

export function ConfirmHost() {
  const pending = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => current,
  );
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => { setTyped(''); setReason(''); setPassword(''); }, [pending]);

  const settle = (value: ConfirmResult | null) => {
    pending?.resolve(value);
    current = null;
    emit();
  };

  const tone = pending?.tone ?? 'brand';
  const ok = !!pending
    && (!pending.typeToConfirm || typed.trim() === pending.typeToConfirm)
    && (!pending.withReason?.required || reason.trim().length >= 3)
    && (!pending.withPassword || password.length > 0);

  return (
    <Modal
      open={!!pending}
      onClose={() => settle(null)}
      size="sm"
      tone={tone}
      title={pending?.title}
      icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[tone]}</svg>}
      footer={pending && (
        <>
          <Button variant="ghost" type="button" onClick={() => settle(null)}>{pending.cancelLabel ?? 'Cancel'}</Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            type="submit"
            form="confirm-form"
            disabled={!ok}
            data-autofocus={!pending.typeToConfirm && !pending.withReason && !pending.withPassword ? true : undefined}
          >
            {pending.confirmLabel ?? 'Confirm'}
          </Button>
        </>
      )}
    >
      {pending && (
        <form
          id="confirm-form"
          className="confirm-body"
          onSubmit={(e) => { e.preventDefault(); if (ok) settle({ reason: reason.trim(), password }); }}
        >
          {pending.body && <div className="confirm-body__text">{pending.body}</div>}
          {pending.withReason && (
            <label className="field">
              <span className="field-label">{pending.withReason.label}{pending.withReason.required && <span className="field-required">*</span>}</span>
              <textarea className="input" rows={3} value={reason} placeholder={pending.withReason.placeholder} onChange={(e) => setReason(e.target.value)} maxLength={255} />
            </label>
          )}
          {pending.withPassword && (
            <label className="field">
              <span className="field-label">Your password</span>
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <span className="field-hint">Sensitive action — confirm it is really you.</span>
            </label>
          )}
          {pending.typeToConfirm && (
            <label className="field">
              <span className="field-label">Type <code className="confirm-code">{pending.typeToConfirm}</code> to confirm</span>
              <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
            </label>
          )}
        </form>
      )}
    </Modal>
  );
}
