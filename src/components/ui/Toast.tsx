// ============================================================================
// NBTE TVET Innovation — Toast Notification Component
// Styling from NBTE QA components.css .toast classes
// ============================================================================

import React, { useEffect, useState } from 'react';

export interface Toast {
  id: string;
  title: string;
  message?: string;
  type: 'info' | 'success' | 'warning' | 'danger';
  duration?: number;
}

interface ToastContainerProps {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}

const TYPE_CLASS: Record<Toast['type'], string> = {
  info: 'toast-info',
  success: 'toast-success',
  warning: 'toast-warning',
  danger: 'toast-danger',
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div className="toasts-container" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast ${TYPE_CLASS[toast.type]} toast-in`}
          role="alert"
        >
          <div className="toast__body">
            <div className="toast__title">{toast.title}</div>
            {toast.message && <div className="toast__message">{toast.message}</div>}
          </div>
          <button
            type="button"
            className="toast__close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const add = (toast: Omit<Toast, 'id'>) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { ...toast, id }]);
    if (toast.duration !== 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, toast.duration ?? 4000);
    }
    return id;
  };

  const dismiss = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const success = (title: string, message?: string, duration?: number) =>
    add({ title, message, type: 'success', duration });
  const error = (title: string, message?: string, duration?: number) =>
    add({ title, message, type: 'danger', duration });
  const warning = (title: string, message?: string, duration?: number) =>
    add({ title, message, type: 'warning', duration });
  const info = (title: string, message?: string, duration?: number) =>
    add({ title, message, type: 'info', duration });

  return { toasts, add, dismiss, success, error, warning, info };
}
