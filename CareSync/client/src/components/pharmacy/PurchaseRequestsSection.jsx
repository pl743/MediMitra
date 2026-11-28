import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

function statusBadge(status) {
  if (status === 'approved') return 'cs-tone-emerald';
  if (status === 'rejected') return 'cs-tone-rose';
  return 'cs-tone-amber';
}

export function PurchaseRequestsSection({ onToast, refreshSignal = 0 }) {
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [medicines, setMedicines] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [priority, setPriority] = useState('normal');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState([{ medicineId: '', requestedQuantity: '20', notes: '' }]);

  useEffect(() => {
    let active = true;
    const params = { page, limit: 15 };
    if (statusFilter) params.status = statusFilter;

    withAuthRefresh(() => api.get('/pharmacy/purchase-requests', { params }))
      .then(({ data }) => {
        if (!active) return;
        setRequests(data.data.requests || []);
        setPagination(data.data.pagination || { page: 1, pages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Purchase requests could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, page, reloadKey, refreshSignal]);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/medicines/search', { params: { page: 1, limit: 100 } }))
      .then(({ data }) => {
        if (active) setMedicines(data.data.medicines || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function submitRequest(event) {
    event.preventDefault();
    const validItems = rows.filter((r) => r.medicineId && Number(r.requestedQuantity) > 0);
    if (validItems.length === 0) {
      onToast({ type: 'warning', message: 'Add at least one medicine with a valid quantity.' });
      return;
    }

    setSubmitting(true);
    try {
      await withAuthRefresh(() =>
        api.post('/pharmacy/purchase-requests', {
          items: validItems.map((r) => ({
            medicineId: r.medicineId,
            requestedQuantity: Number(r.requestedQuantity),
            ...(r.notes.trim() ? { notes: r.notes.trim() } : {}),
          })),
          priority,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        })
      );
      onToast({ type: 'success', message: 'Purchase replenishment request submitted for review.' });
      setRows([{ medicineId: '', requestedQuantity: '20', notes: '' }]);
      setNotes('');
      setPriority('normal');
      setShowForm(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not submit purchase request.') });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="cs-page-stack">
      <div className="cs-flex-between-start">
        <div>
          <h1 className="cs-portal-h1">Purchase Requests</h1>
          <p className="cs-copy-slate">
            Submit stock replenishment requests and track approval status. Financial approvals remain restricted to authorized administrators.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm((v) => !v)} type="button">
          <Plus aria-hidden="true" size={16} /> New Purchase Request
        </button>
      </div>

      {showForm && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <form className="cs-modal-card cs-modal-card--2xl cs-stack-md" onSubmit={submitRequest}>
            <div className="cs-ph-modal-head cs-ph-modal-head--tight">
              <div>
                <h2 className="cs-section-heading-navy">Create Stock Replenishment Request</h2>
                <p className="cs-record-meta">Select medicines and required quantities for administrator review.</p>
              </div>
              <button aria-label="Close modal" className="cs-modal-close" onClick={() => setShowForm(false)} type="button">
                <X size={18} />
              </button>
            </div>
            <div className="cs-stack-sm">
              {rows.map((row, index) => (
                <div className="cs-ph-purchase-row" key={index}>
                  <label className="cs-filter-label">
                    Medicine
                    <select
                      className="form-control cs-mt-1 cs-input-compact-sm"
                      onChange={(e) => {
                        const val = e.target.value;
                        setRows((prev) => prev.map((r, i) => (i === index ? { ...r, medicineId: val } : r)));
                      }}
                      required
                      value={row.medicineId}
                    >
                      <option value="">Select medicine</option>
                      {medicines.map((m) => (
                        <option key={m._id} value={m._id}>{m.brandName} · {m.genericName} {m.strength || ''}</option>
                      ))}
                    </select>
                  </label>
                  <label className="cs-filter-label">
                    Quantity
                    <input
                      className="form-control cs-mt-1 cs-input-compact-sm"
                      min={1}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRows((prev) => prev.map((r, i) => (i === index ? { ...r, requestedQuantity: val } : r)));
                      }}
                      required
                      type="number"
                      value={row.requestedQuantity}
                    />
                  </label>
                  <label className="cs-filter-label">
                    Item note (optional)
                    <input
                      className="form-control cs-mt-1 cs-input-compact-sm"
                      maxLength={250}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRows((prev) => prev.map((r, i) => (i === index ? { ...r, notes: val } : r)));
                      }}
                      value={row.notes}
                    />
                  </label>
                  <div className="cs-ph-items-end">
                    {rows.length > 1 && (
                      <button
                        aria-label="Remove item row"
                        className="btn-secondary cs-btn-danger-outline cs-btn-icon-pad"
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                        type="button"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <button
              className="btn-secondary cs-btn-sm-pad cs-self-start"
              onClick={() => setRows((prev) => [...prev, { medicineId: '', requestedQuantity: '20', notes: '' }])}
              type="button"
            >
              <Plus size={14} /> Add another medicine
            </button>

            <div className="cs-doctor-form-grid-2">
              <label className="cs-filter-label">
                Priority
                <select className="form-control cs-mt-1" onChange={(e) => setPriority(e.target.value)} value={priority}>
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label className="cs-filter-label">
                Request Notes
                <input className="form-control cs-mt-1" maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Justification or supplier notes..." value={notes} />
              </label>
            </div>
            <div className="cs-modal-footer cs-m-0">
              <button className="btn-secondary" onClick={() => setShowForm(false)} type="button">Cancel</button>
              <button className="btn-primary" disabled={submitting} type="submit">
                {submitting ? 'Submitting…' : 'Submit Purchase Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="cs-page-actions">
        {[
          ['', 'All Requests'],
          ['pending', 'Pending'],
          ['approved', 'Approved'],
          ['rejected', 'Rejected'],
        ].map(([val, label]) => (
          <button
            className={`cs-ph-tab-btn-dark cs-ph-tab-btn-dark--outline${statusFilter === val ? ' cs-ph-tab-btn-dark--active' : ''}`}
            key={val || 'all'}
            onClick={() => {
              setPage(1);
              setStatusFilter(val);
            }}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <SkeletonList count={3} />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
      )}
      {!loading && !error && requests.length === 0 && (
        <EmptyState title="No purchase requests found" message="Create a purchase request when stock levels need replenishment." />
      )}

      {!loading && !error && requests.length > 0 && (
        <div className="cs-stack-md">
          {requests.map((reqItem) => (
            <article className="cs-panel-sm" key={reqItem._id}>
              <div className="cs-flex-between-start">
                <div className="cs-rx-top-left">
                  <span className="cs-consent-icon">
                    <ShoppingCart aria-hidden="true" size={18} />
                  </span>
                  <div>
                    <div className="cs-consent-title-row">
                      <h2 className="cs-card-title-navy">
                        Request #{String(reqItem._id).slice(-6).toUpperCase()}
                      </h2>
                      <span className={`cs-pill ${statusBadge(reqItem.status)}`}>
                        {reqItem.status}
                      </span>
                      {reqItem.priority === 'urgent' && (
                        <span className="cs-pill cs-tone-rose">Urgent</span>
                      )}
                    </div>
                    <p className="cs-record-meta cs-mt-1">
                      Requested {new Date(reqItem.createdAt).toLocaleString()}
                      {reqItem.reviewedAt ? ` · Reviewed ${new Date(reqItem.reviewedAt).toLocaleString()}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              <ul className="cs-ph-purchase-list">
                {(reqItem.items || []).map((item, idx) => (
                  <li className="cs-ph-purchase-li" key={idx}>
                    <span className="cs-ph-dd-bold">{item.medicineName}</span>
                    <span className="cs-ph-td-muted">
                      Requested: <strong>{item.requestedQuantity}</strong> (Stock at request: {item.currentStock})
                    </span>
                  </li>
                ))}
              </ul>
              {reqItem.notes && <p className="cs-ph-note-xs">Request notes: {reqItem.notes}</p>}
              {reqItem.reviewNote && (
                <p className="cs-ph-review-note">Admin review note: {reqItem.reviewNote}</p>
              )}
            </article>
          ))}
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Purchase requests pagination" className="cs-border-pagination">
          <button className="btn-secondary cs-btn-xs-pad" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="cs-pagination-copy">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary cs-btn-xs-pad" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}
    </div>
  );
}
