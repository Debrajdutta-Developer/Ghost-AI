/**
 * Lightweight, framework-agnostic global notification manager for GHOST AI.
 *
 * Designed for use with React's useSyncExternalStore and direct imperative
 * calls from application hooks/services without React Context boilerplate.
 */

export type ToastVariant = 'success' | 'info' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  detail?: string;
  variant: ToastVariant;
  durationMs: number;
  createdAt: number;
  /** Optional dedupe key so rapid repeated updates coalesce smoothly. */
  key?: string;
}

export interface ShowToastOptions {
  message: string;
  detail?: string;
  variant?: ToastVariant;
  durationMs?: number;
  key?: string;
}

type Listener = () => void;

export interface NotificationManager {
  getSnapshot: () => readonly ToastItem[];
  subscribe: (listener: Listener) => () => void;
  show: (options: ShowToastOptions) => string;
  saved: (detail?: string) => string;
  info: (message: string, detail?: string) => string;
  error: (message: string, detail?: string) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const MAX_VISIBLE_TOASTS = 3;
const DEFAULT_DURATION_MS: Record<ToastVariant, number> = {
  success: 2600,
  info: 3200,
  error: 4800,
};

export function createNotificationManager(): NotificationManager {
  let toasts: ToastItem[] = [];
  let seq = 0;
  const listeners = new Set<Listener>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const clearTimer = (id: string) => {
    const existing = timers.get(id);
    if (existing !== undefined) {
      clearTimeout(existing);
      timers.delete(id);
    }
  };

  const dismiss = (id: string) => {
    clearTimer(id);
    const next = toasts.filter((t) => t.id !== id);
    if (next.length !== toasts.length) {
      toasts = next;
      emit();
    }
  };

  const scheduleAutoDismiss = (id: string, durationMs: number) => {
    clearTimer(id);
    if (durationMs <= 0) {
      return;
    }
    const timer = setTimeout(() => {
      dismiss(id);
    }, durationMs);
    if (typeof timer === 'object' && timer !== null && 'unref' in timer && typeof timer.unref === 'function') {
      timer.unref();
    }
    timers.set(id, timer);
  };

  const show = (options: ShowToastOptions): string => {
    const message = options.message.trim();
    if (!message) {
      return '';
    }
    const variant: ToastVariant = options.variant ?? 'info';
    const durationMs = options.durationMs ?? DEFAULT_DURATION_MS[variant];
    const now = Date.now();

    // If a toast with the same dedupe key is already visible, update it in place
    // and extend its auto-dismiss timer instead of stacking duplicates.
    if (options.key) {
      const existing = toasts.find((t) => t.key === options.key);
      if (existing) {
        toasts = toasts.map((t) =>
          t.id === existing.id
            ? {
                ...t,
                message,
                detail: options.detail?.trim() || undefined,
                variant,
                durationMs,
                createdAt: now,
              }
            : t,
        );
        scheduleAutoDismiss(existing.id, durationMs);
        emit();
        return existing.id;
      }
    }

    seq += 1;
    const id = `toast-${now.toString(36)}-${seq}`;
    const item: ToastItem = {
      id,
      message,
      detail: options.detail?.trim() || undefined,
      variant,
      durationMs,
      createdAt: now,
      key: options.key,
    };

    const next = [...toasts, item];
    if (next.length > MAX_VISIBLE_TOASTS) {
      const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
      for (const old of evicted) {
        clearTimer(old.id);
      }
      toasts = next.slice(-MAX_VISIBLE_TOASTS);
    } else {
      toasts = next;
    }

    scheduleAutoDismiss(id, durationMs);
    emit();
    return id;
  };

  const saved = (detail?: string): string =>
    show({
      message: 'Saved',
      detail,
      variant: 'success',
      key: 'workspace-saved',
    });

  const info = (message: string, detail?: string): string =>
    show({
      message,
      detail,
      variant: 'info',
    });

  const error = (message: string, detail?: string): string =>
    show({
      message,
      detail,
      variant: 'error',
    });

  const clear = () => {
    for (const id of Array.from(timers.keys())) {
      clearTimer(id);
    }
    if (toasts.length > 0) {
      toasts = [];
      emit();
    }
  };

  return {
    getSnapshot: () => toasts,
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    show,
    saved,
    info,
    error,
    dismiss,
    clear,
  };
}

export const notifications = createNotificationManager();
