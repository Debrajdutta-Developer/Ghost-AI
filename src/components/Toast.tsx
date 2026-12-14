import { useSyncExternalStore } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  notifications,
  type NotificationManager,
  type ToastItem,
  type ToastVariant,
} from '../lib/notifications/notification-manager';

interface ToastProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    container: string;
    icon: string;
  }
> = {
  success: {
    container:
      'bg-white/95 dark:bg-[#1B1F27]/95 border-slate-200/90 dark:border-slate-700/90 text-slate-900 dark:text-slate-100',
    icon: 'text-emerald-600 dark:text-emerald-400',
  },
  info: {
    container:
      'bg-white/95 dark:bg-[#1B1F27]/95 border-slate-200/90 dark:border-slate-700/90 text-slate-900 dark:text-slate-100',
    icon: 'text-blue-600 dark:text-blue-400',
  },
  error: {
    container:
      'bg-rose-50/95 dark:bg-rose-950/90 border-rose-200 dark:border-rose-800/80 text-rose-900 dark:text-rose-100',
    icon: 'text-rose-600 dark:text-rose-400',
  },
};

export function Toast({ toast, onDismiss }: ToastProps) {
  const styles = VARIANT_STYLES[toast.variant];
  const isError = toast.variant === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      data-testid="ghost-toast"
      className={`pointer-events-auto flex items-center gap-2.5 max-w-xs sm:max-w-sm rounded-xl border px-3.5 py-2.5 shadow-[0_6px_24px_rgba(15,23,42,0.10)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.42)] backdrop-blur-md transition-all duration-200 ${styles.container}`}
    >
      {toast.variant === 'success' ? (
        <CheckCircle2 className={`w-4 h-4 shrink-0 ${styles.icon}`} aria-hidden="true" />
      ) : toast.variant === 'error' ? (
        <AlertCircle className={`w-4 h-4 shrink-0 ${styles.icon}`} aria-hidden="true" />
      ) : (
        <Info className={`w-4 h-4 shrink-0 ${styles.icon}`} aria-hidden="true" />
      )}

      <div className="min-w-0 flex items-baseline gap-1.5 text-xs leading-snug">
        <span className="font-semibold tracking-tight whitespace-nowrap">{toast.message}</span>
        {toast.detail && (
          <span className="text-slate-600 dark:text-slate-400 truncate">{toast.detail}</span>
        )}
      </div>

      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label={`Dismiss ${toast.message} notification`}
        className="ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

interface ToastViewportProps {
  manager?: NotificationManager;
}

export function ToastViewport({ manager = notifications }: ToastViewportProps) {
  const items = useSyncExternalStore(
    manager.subscribe,
    manager.getSnapshot,
    manager.getSnapshot,
  );

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed z-50 top-16 right-3 sm:top-auto sm:bottom-5 sm:right-5 flex flex-col items-end gap-2 max-w-[calc(100vw-1.5rem)]"
    >
      {items.map((item) => (
        <Toast key={item.id} toast={item} onDismiss={manager.dismiss} />
      ))}
    </div>
  );
}
