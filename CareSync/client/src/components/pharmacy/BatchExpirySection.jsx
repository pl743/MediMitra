import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Ban, CalendarClock, Plus, Search, X } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { ConfirmDialog } from '../PharmacyDialogs.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

function batchBadge(batch) {
  if (batch.status === 'unavailable') return { label: 'Unavailable', cls: 'bg-slate-100 text-slate-700' };
  if (batch.isExpired || batch.status === 'expired') return { label: 'Expired · Blocked', cls: 'bg-rose-50 text-rose-800' };
  if (batch.status === 'depleted' || batch.quantity <= 0) return { label: 'Depleted', cls: 'bg-slate-100 text-slate-600' };
  if (batch.isNearExpiry) return { label: `Expiring in ${batch.daysUntilExpiry}d`, cls: 'bg-amber-50 text-amber-800' };
  return { label: 'Active · FEFO Ready', cls: 'bg-teal-50 text-teal-800' };
}

export function BatchExpirySection({ onToast, refreshSignal = 0 }) {
  const [batches, setBatches] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewFilter, setViewFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [medicines, setMedicines] = useState([]);
  const [showAddBatchModal, setShowAddBatchModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [batchDraft, setBatchDraft] = useState({
    medicineId: '',
    batchNumber: '',
    manufacturingDate: '',
    expiryDate: '',
    quantity: '',
    price: '',
    supplier: '',
    notes: '',
  });

  const [unavailableTarget, setUnavailableTarget] = useState(null);
  const [unavailableReason, setUnavailableReason] = useState('Expired or recalled batch removed from dispensing stock');

  useEffect(() => {
    let active = true;
    const params = { filter: viewFilter, page, limit: 15 };
    if (search.trim()) params.q = search.trim();

    withAuthRefresh(() => api.get('/pharmacy/batches', { params }))
      .then(({ data }) => {
        if (!active) return;
        setBatches(data.data.batches || []);
        setPagination(data.data.pagination || { page: 1, pages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Batches could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [viewFilter, page, search, reloadKey, refreshSignal]);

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

  async function createBatch(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await withAuthRefresh(() =>
        api.post('/pharmacy/batches', {
          medicineId: batchDraft.medicineId,
          batchNumber: batchDraft.batchNumber.trim(),
          manufacturingDate: batchDraft.manufacturingDate,
          expiryDate: batchDraft.expiryDate,
          quantity: Number(batchDraft.quantity),
          ...(batchDraft.price !== '' ? { price: Number(batchDraft.price) } : {}),
          ...(batchDraft.supplier.trim() ? { supplier: batchDraft.supplier.trim() } : {}),
          ...(batchDraft.notes.trim() ? { notes: batchDraft.notes.trim() } : {}),
        })
      );
      onToast({ type: 'success', message: `Batch ${batchDraft.batchNumber} added.` });
      setBatchDraft({
        medicineId: '',
        batchNumber: '',
        manufacturingDate: '',
        expiryDate: '',
        quantity: '',
        price: '',
        supplier: '',
        notes: '',
      });
      setShowAddBatchModal(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not add medicine batch.') });
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmMarkUnavailable() {
    if (!unavailableTarget) return;
    setSubmitting(true);
    try {
      await withAuthRefresh(() =>
        api.patch(`/pharmacy/batches/${unavailableTarget._id}/mark-unavailable`, {
          reason: unavailableReason.trim() || undefined,
        })
      );
      onToast({ type: 'info', message: `Batch ${unavailableTarget.batchNumber} marked unavailable and deducted from active stock.` });
      setUnavailableTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not mark batch unavailable.') });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102a43]">Batch & Expiry Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track multiple batches per medicine with FEFO ordering. Expired batches are automatically flagged and blocked from dispensing.
          </p>
        </div>
        <button className="btn-primary px-4 py-2.5 text-sm" onClick={() => setShowAddBatchModal(true)} type="button">
          <Plus aria-hidden="true" size={16} /> Add Batch
        </button>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            ['all', 'All Batches'],
            ['active', 'Active Batches'],
            ['expiring_soon', 'Expiring Soon (30d)'],
            ['expired', 'Expired'],
            ['unavailable', 'Unavailable'],
          ].map(([val, label]) => (
            <button
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                viewFilter === val ? 'bg-teal-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              key={val}
              onClick={() => {
                setPage(1);
                setViewFilter(val);
              }}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-64">
          <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input
            className="form-control py-2 pl-9 text-xs"
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Batch number or medicine..."
            type="search"
            value={search}
          />
        </div>
      </div>

      {loading && <SkeletonList count={4} />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
      )}
      {!loading && !error && batches.length === 0 && (
        <EmptyState title="No batches found" message="Try switching filters or add a new medicine batch." />
      )}

      {!loading && !error && batches.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Batch Number</th>
                  <th className="px-4 py-3.5 font-semibold">Medicine Name</th>
                  <th className="px-4 py-3.5 font-semibold">Manufacturing Date</th>
                  <th className="px-4 py-3.5 font-semibold">Expiry Date</th>
                  <th className="px-4 py-3.5 font-semibold">Available Quantity</th>
                  <th className="px-4 py-3.5 font-semibold">Expiry Status</th>
                  <th className="px-4 py-3.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((batch) => {
                  const badge = batchBadge(batch);
                  return (
                    <tr className="hover:bg-slate-50/70" key={batch._id}>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#102a43]">
                        {batch.batchNumber}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#102a43]">{batch.medicineId?.brandName}</p>
                        <p className="text-xs capitalize text-slate-500">
                          {batch.medicineId?.genericName} · {batch.medicineId?.strength}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {new Date(batch.manufacturingDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <span className={`inline-flex items-center gap-1 font-semibold ${
                          batch.isExpired ? 'text-rose-700' : batch.isNearExpiry ? 'text-amber-800' : 'text-slate-700'
                        }`}>
                          <CalendarClock size={12} /> {new Date(batch.expiryDate).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-sm font-semibold text-[#102a43]">
                        {batch.quantity} <span className="text-xs font-normal text-slate-400">/ {batch.initialQuantity}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {batch.status !== 'unavailable' && (
                          <button
                            className="btn-secondary border-rose-200 px-3 py-1.5 text-xs text-rose-800"
                            onClick={() => setUnavailableTarget(batch)}
                            type="button"
                          >
                            <Ban aria-hidden="true" size={13} /> Mark Unavailable
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-slate-100 md:hidden">
            {batches.map((batch) => {
              const badge = batchBadge(batch);
              return (
                <article className="space-y-2 p-4" key={batch._id}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold text-slate-600">{batch.batchNumber}</p>
                      <p className="font-semibold text-[#102a43]">{batch.medicineId?.brandName}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Qty: <strong>{batch.quantity}</strong> · Mfg: {new Date(batch.manufacturingDate).toLocaleDateString()} · Exp: {new Date(batch.expiryDate).toLocaleDateString()}
                  </p>
                  {batch.status !== 'unavailable' && (
                    <button className="btn-secondary border-rose-200 px-3 py-1.5 text-xs text-rose-800" onClick={() => setUnavailableTarget(batch)} type="button">
                      Mark Unavailable
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Batches pagination" className="flex items-center justify-between border-t border-slate-200 pt-4">
          <button className="btn-secondary px-4 py-2" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary px-4 py-2" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}

      {showAddBatchModal && (
        <div aria-modal="true" className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <form className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onSubmit={createBatch}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#102a43]">Register Medicine Batch</h2>
                <p className="text-xs text-slate-500">Add a batch with manufacturing and expiry dates for FEFO tracking.</p>
              </div>
              <button aria-label="Close modal" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setShowAddBatchModal(false)} type="button">
                <X size={18} />
              </button>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700 sm:col-span-2">Medicine
                <select className="form-control mt-1" onChange={(e) => setBatchDraft((d) => ({ ...d, medicineId: e.target.value }))} required value={batchDraft.medicineId}>
                  <option value="">Select medicine</option>
                  {medicines.map((m) => (
                    <option key={m._id} value={m._id}>{m.brandName} · {m.genericName} {m.strength || ''}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700">Batch Number
                <input className="form-control mt-1" maxLength={80} onChange={(e) => setBatchDraft((d) => ({ ...d, batchNumber: e.target.value }))} required value={batchDraft.batchNumber} />
              </label>
              <label className="text-xs font-semibold text-slate-700">Quantity
                <input className="form-control mt-1" min={1} onChange={(e) => setBatchDraft((d) => ({ ...d, quantity: e.target.value }))} required type="number" value={batchDraft.quantity} />
              </label>
              <label className="text-xs font-semibold text-slate-700">Manufacturing Date
                <input className="form-control mt-1" onChange={(e) => setBatchDraft((d) => ({ ...d, manufacturingDate: e.target.value }))} required type="date" value={batchDraft.manufacturingDate} />
              </label>
              <label className="text-xs font-semibold text-slate-700">Expiry Date
                <input className="form-control mt-1" onChange={(e) => setBatchDraft((d) => ({ ...d, expiryDate: e.target.value }))} required type="date" value={batchDraft.expiryDate} />
              </label>
              <label className="text-xs font-semibold text-slate-700">Unit Price (if new to inventory)
                <input className="form-control mt-1" min={0} onChange={(e) => setBatchDraft((d) => ({ ...d, price: e.target.value }))} placeholder="Optional if already stocked" step="0.01" type="number" value={batchDraft.price} />
              </label>
              <label className="text-xs font-semibold text-slate-700">Supplier
                <input className="form-control mt-1" maxLength={120} onChange={(e) => setBatchDraft((d) => ({ ...d, supplier: e.target.value }))} value={batchDraft.supplier} />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button className="btn-secondary" onClick={() => setShowAddBatchModal(false)} type="button">Cancel</button>
              <button className="btn-primary" disabled={submitting} type="submit">{submitting ? 'Adding…' : 'Save Batch'}</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        busy={submitting}
        confirmLabel="Mark Unavailable"
        confirmTone="danger"
        message={`Remove batch ${unavailableTarget?.batchNumber || ''} from sellable stock and record it in the audit log?`}
        onCancel={() => setUnavailableTarget(null)}
        onConfirm={confirmMarkUnavailable}
        open={Boolean(unavailableTarget)}
        title="Mark Batch Unavailable"
      >
        <label className="block text-sm font-semibold text-slate-700">
          Reason
          <input
            className="form-control mt-1.5"
            maxLength={300}
            onChange={(e) => setUnavailableReason(e.target.value)}
            value={unavailableReason}
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
