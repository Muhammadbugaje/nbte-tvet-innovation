// ============================================================================
// NBTE TVET Innovation — Toast Store
// Global, framework-light notifications (works outside a single page).
// ============================================================================

import { useSyncExternalStore } from 'react';

export type ToastType = 'success' | 'danger' | 'warning' | 'info';

export interface AppToast {
  id: string;
  title: string;
  message?: string;
  type: ToastType;
  duration: number;
}

const DEFAULT_DURATION = 4000;
let toasts: AppToast[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return toasts;
}

export function dismissToast(id: string) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function pushToast(
  title: string,
  message?: string,
  type: ToastType = 'success',
  duration = DEFAULT_DURATION,
) {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `toast-${Date.now()}-${Math.random()}`;
  toasts = [...toasts, { id, title, message, type, duration }];
  emit();
  if (duration > 0) {
    setTimeout(() => dismissToast(id), duration);
  }
  return id;
}

export const toast = {
  success: (title: string, message?: string) => pushToast(title, message, 'success'),
  error: (title: string, message?: string) => pushToast(title, message, 'danger', 5500),
  warning: (title: string, message?: string) => pushToast(title, message, 'warning'),
  info: (title: string, message?: string) => pushToast(title, message, 'info'),
  dismiss: dismissToast,
};

export function useToasts(): AppToast[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
