import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

function statusBadge(status) {
  if (status === 'approved') return 'bg-emerald-50 text-emerald-800';
  if (status === 'rejected') return 'bg-rose-50 text-rose-800';
  return 'bg-amber-50 text-amber-800';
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Purchase Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit stock replenishment requests and track approval status. Financial approvals remain restricted to authorized administrators.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm((v) => !v)} type="button">
          <Plus aria-hidden="true" size={16} /> New Purchase Request
        </button>
      </div>

      {showForm && (
        <div aria-modal="true" className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <form className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onSubmit={submitRequest}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#102a43]">Create Stock Replenishment Request</h2>
                <p className="text-xs text-slate-500">Select medicines and required quantities for administrator review.</p>
              </div>
              <button aria-label="Close modal" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setShowForm(false)} type="button">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
              {rows.map((row, index) => (
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[2fr_1fr_2fr_auto]" key={index}>
                  <label className="text-xs font-semibold text-slate-700">
                    Medicine
                    <select
                      className="form-control mt-1 py-2 text-xs"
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
                  <label className="text-xs font-semibold text-slate-700">
                    Quantity
                    <input
                      className="form-control mt-1 py-2 text-xs"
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
                  <label className="text-xs font-semibold text-slate-700">
                    Item note (optional)
                    <input
                      className="form-control mt-1 py-2 text-xs"
                      maxLength={250}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRows((prev) => prev.map((r, i) => (i === index ? { ...r, notes: val } : r)));
                      }}
                      value={row.notes}
                    />
                  </label>
                  <div className="flex items-end">
                    {rows.length > 1 && (
                      <button
                        aria-label="Remove item row"
                        className="btn-secondary border-rose-200 p-2 text-rose-700"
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
              className="btn-secondary px-3.5 py-2 text-xs"
              onClick={() => setRows((prev) => [...prev, { medicineId: '', requestedQuantity: '20', notes: '' }])}
              type="button"
            >
              <Plus size={14} /> Add another medicine
            </button>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">
                Priority
                <select className="form-control mt-1" onChange={(e) => setPriority(e.target.value)} value={priority}>
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Request Notes
                <input className="form-control mt-1" maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Justification or supplier notes..." value={notes} />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button className="btn-secondary" onClick={() => setShowForm(false)} type="button">Cancel</button>
              <button className="btn-primary" disabled={submitting} type="submit">
                {submitting ? 'Submitting…' : 'Submit Purchase Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          ['', 'All Requests'],
          ['pending', 'Pending'],
          ['approved', 'Approved'],
          ['rejected', 'Rejected'],
        ].map(([val, label]) => (
          <button
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              statusFilter === val ? 'bg-teal-800 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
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
        <div className="space-y-4">
          {requests.map((reqItem) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={reqItem._id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
                    <ShoppingCart aria-hidden="true" size={18} />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-[#102a43]">
                        Request #{String(reqItem._id).slice(-6).toUpperCase()}
                      </h2>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadge(reqItem.status)}`}>
                        {reqItem.status}
                      </span>
                      {reqItem.priority === 'urgent' && (
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800">Urgent</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Requested {new Date(reqItem.createdAt).toLocaleString()}
                      {reqItem.reviewedAt ? ` · Reviewed ${new Date(reqItem.reviewedAt).toLocaleString()}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50 px-3.5 text-xs">
                {(reqItem.items || []).map((item, idx) => (
                  <li className="flex flex-wrap justify-between gap-2 py-2.5" key={idx}>
                    <span className="font-semibold text-slate-800">{item.medicineName}</span>
                    <span className="text-slate-600">
                      Requested: <strong>{item.requestedQuantity}</strong> (Stock at request: {item.currentStock})
                    </span>
                  </li>
                ))}
              </ul>
              {reqItem.notes && <p className="mt-2 text-xs text-slate-600">Request notes: {reqItem.notes}</p>}
              {reqItem.reviewNote && (
                <p className="mt-1 text-xs font-medium text-slate-700">Admin review note: {reqItem.reviewNote}</p>
              )}
            </article>
          ))}
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Purchase requests pagination" className="flex items-center justify-between border-t border-slate-200 pt-4">
          <button className="btn-secondary px-4 py-2" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary px-4 py-2" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}
    </div>
  );
}
