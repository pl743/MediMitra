import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export function ToastList({ toasts, onDismiss }) {
  if (!toasts?.length) return null;

  return (
    <div
      aria-live="polite"
      className="cs-toast-stack"
    >
      {toasts.map((toast) => {
        const tone = toast.type === 'error'
          ? 'cs-toast-item--error'
          : toast.type === 'warning'
            ? 'cs-toast-item--warning'
            : toast.type === 'info'
              ? 'cs-toast-item--info'
              : '';
        const Icon = toast.type === 'error'
          ? XCircle
          : toast.type === 'warning'
            ? AlertTriangle
            : toast.type === 'info'
              ? Info
              : CheckCircle2;

        return (
          <div
            className={`cs-toast-item${tone ? ` ${tone}` : ''}`}
            key={toast.id}
            role="status"
          >
            <Icon aria-hidden="true" className="cs-toast-icon" size={18} />
            <div className="cs-toast-body">
              {toast.title && <p className="cs-toast-title">{toast.title}</p>}
              <p className="cs-toast-msg">{toast.message}</p>
            </div>
            <button
              aria-label="Dismiss notification"
              className="cs-toast-close"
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
      className="cs-modal-overlay cs-modal-overlay--dark"
      role="dialog"
    >
      <div className="cs-modal-card cs-modal-card--sm">
        <h2 className="cs-section-heading-navy" id="confirm-dialog-title">
          {title}
        </h2>
        <p className="cs-page-desc">{message}</p>
        {children && <div className="cs-mt-1">{children}</div>}
        <div className="cs-modal-footer--plain">
          <button
            className="btn-secondary cs-btn-pad"
            disabled={busy}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            className={
              confirmTone === 'danger'
                ? 'cs-btn-danger-solid'
                : 'btn-primary cs-btn-pad'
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
