import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export function ToastList({ toasts, onDismiss }) {
  if (!toasts?.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[80] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const tone = toast.type === 'error'
          ? 'border-rose-200 bg-rose-50 text-rose-900'
          : toast.type === 'warning'
            ? 'border-amber-200 bg-amber-50 text-amber-950'
            : toast.type === 'info'
              ? 'border-blue-200 bg-blue-50 text-blue-950'
              : 'border-teal-200 bg-teal-50 text-teal-950';
        const Icon = toast.type === 'error'
          ? XCircle
          : toast.type === 'warning'
            ? AlertTriangle
            : toast.type === 'info'
              ? Info
              : CheckCircle2;

        return (
          <div
            className={`flex items-start gap-3 rounded-2xl border p-4 shadow-lg ${tone}`}
            key={toast.id}
            role="status"
          >
            <Icon aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
            <div className="min-w-0 flex-1">
              {toast.title && <p className="text-sm font-bold">{toast.title}</p>}
              <p className="text-sm">{toast.message}</p>
            </div>
            <button
              aria-label="Dismiss notification"
              className="rounded-lg p-1 opacity-70 transition hover:opacity-100"
              onClick={() => onDismiss(toast.id)}
              type="button"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmTone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
  children,
}) {
  if (!open) return null;

  return (
    <div
      aria-labelledby="confirm-dialog-title"
      aria-modal="true"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-[#102a43]" id="confirm-dialog-title">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            className="btn-secondary px-4 py-2.5"
            disabled={busy}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            className={
              confirmTone === 'danger'
                ? 'inline-flex items-center gap-2 rounded-xl bg-rose-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-800 disabled:opacity-60'
                : 'btn-primary px-5 py-2.5'
            }
            disabled={busy}
            onClick={onConfirm}
            type="button"
          >
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
