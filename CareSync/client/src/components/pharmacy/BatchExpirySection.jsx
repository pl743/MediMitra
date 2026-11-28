import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Ban, CalendarClock, Plus, Search, X } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { ConfirmDialog } from '../PharmacyDialogs.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

function batchBadge(batch) {
  if (batch.status === 'unavailable') return { label: 'Unavailable', cls: 'cs-tone-slate-700' };
  if (batch.isExpired || batch.status === 'expired') return { label: 'Expired · Blocked', cls: 'cs-tone-rose' };
  if (batch.status === 'depleted' || batch.quantity <= 0) return { label: 'Depleted', cls: 'cs-tone-slate' };
  if (batch.isNearExpiry) return { label: `Expiring in ${batch.daysUntilExpiry}d`, cls: 'cs-tone-amber' };
  return { label: 'Active · FEFO Ready', cls: 'cs-tone-teal' };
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
    <div className="cs-page-stack">
      <div className="cs-flex-between-start">
        <div>
          <h1 className="cs-portal-h1">Batch & Expiry Management</h1>
          <p className="cs-copy-slate">
            Track multiple batches per medicine with FEFO ordering. Expired batches are automatically flagged and blocked from dispensing.
          </p>
        </div>
        <button className="btn-primary cs-btn-pad" onClick={() => setShowAddBatchModal(true)} type="button">
          <Plus aria-hidden="true" size={16} /> Add Batch
        </button>
      </div>

      <div className="cs-ph-filter-bar">
        <div className="cs-page-actions">
          {[
            ['all', 'All Batches'],
            ['active', 'Active Batches'],
            ['expiring_soon', 'Expiring Soon (30d)'],
            ['expired', 'Expired'],
            ['unavailable', 'Unavailable'],
          ].map(([val, label]) => (
            <button
              className={`cs-ph-tab-btn-dark${viewFilter === val ? ' cs-ph-tab-btn-dark--active' : ''}`}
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
        <div className="cs-search-icon-wrap cs-ph-search-md-w">
          <Search aria-hidden="true" className="cs-search-icon-svg" size={15} />
          <input
            className="form-control cs-input-search-xs"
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
        <div className="cs-ph-table-card">
          <div className="cs-ph-table-wrap">
            <table className="cs-ph-table cs-ph-table--batches">
              <thead>
                <tr>
                  <th>Batch Number</th>
                  <th>Medicine Name</th>
                  <th>Manufacturing Date</th>
                  <th>Expiry Date</th>
                  <th>Available Quantity</th>
                  <th>Expiry Status</th>
                  <th className="cs-ph-th-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => {
                  const badge = batchBadge(batch);
                  return (
                    <tr key={batch._id}>
                      <td className="cs-ph-mono-id">
                        {batch.batchNumber}
                      </td>
                      <td>
                        <p className="cs-card-title-navy">{batch.medicineId?.brandName}</p>
                        <p className="cs-lab-test-meta cs-m-0">
                          {batch.medicineId?.genericName} · {batch.medicineId?.strength}
                        </p>
                      </td>
                      <td className="cs-ph-td-xs">
                        {new Date(batch.manufacturingDate).toLocaleDateString()}
                      </td>
                      <td className="cs-ph-td-xs">
                        <span className={`cs-ph-expiry-flag ${
                          batch.isExpired ? 'cs-ph-expiry-flag--expired' : batch.isNearExpiry ? 'cs-ph-expiry-flag--soon' : ''
                        }`}>
                          <CalendarClock size={12} /> {new Date(batch.expiryDate).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="cs-ph-td-xs-bold">
                        {batch.quantity} <span className="cs-ph-td-sub">/ {batch.initialQuantity}</span>
                      </td>
                      <td>
                        <span className={`cs-pill cs-pill--lg ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="cs-ph-td-right">
                        {batch.status !== 'unavailable' && (
                          <button
                            className="btn-secondary cs-btn-danger-outline--soft cs-btn-compact-pad"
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

          <div className="cs-ph-mobile-list">
            {batches.map((batch) => {
              const badge = batchBadge(batch);
              return (
                <article className="cs-ph-mobile-item" key={batch._id}>
                  <div className="cs-doctor-mobile-top">
                    <div>
                      <p className="cs-ph-mono-id cs-m-0">{batch.batchNumber}</p>
                      <p className="cs-card-title-navy">{batch.medicineId?.brandName}</p>
                    </div>
                    <span className={`cs-pill cs-pill--xs ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="cs-ph-note-xs cs-m-0">
                    Qty: <strong>{batch.quantity}</strong> · Mfg: {new Date(batch.manufacturingDate).toLocaleDateString()} · Exp: {new Date(batch.expiryDate).toLocaleDateString()}
                  </p>
                  {batch.status !== 'unavailable' && (
                    <button className="btn-secondary cs-btn-danger-outline--soft cs-btn-compact-pad cs-self-start" onClick={() => setUnavailableTarget(batch)} type="button">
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
        <nav aria-label="Batches pagination" className="cs-border-pagination">
          <button className="btn-secondary cs-btn-xs-pad" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="cs-pagination-copy">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary cs-btn-xs-pad" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}

      {showAddBatchModal && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <form className="cs-modal-card cs-modal-card--2xl" onSubmit={createBatch}>
            <div className="cs-ph-modal-head">
              <div>
                <h2 className="cs-section-heading-navy">Register Medicine Batch</h2>
                <p className="cs-record-meta">Add a batch with manufacturing and expiry dates for FEFO tracking.</p>
              </div>
              <button aria-label="Close modal" className="cs-modal-close" onClick={() => setShowAddBatchModal(false)} type="button">
                <X size={18} />
              </button>
            </div>
            <div className="cs-doctor-form-grid-2 cs-mt-5">
              <label className="cs-filter-label cs-col-span-full-sm">Medicine
                <select className="form-control cs-mt-1" onChange={(e) => setBatchDraft((d) => ({ ...d, medicineId: e.target.value }))} required value={batchDraft.medicineId}>
                  <option value="">Select medicine</option>
                  {medicines.map((m) => (
                    <option key={m._id} value={m._id}>{m.brandName} · {m.genericName} {m.strength || ''}</option>
                  ))}
                </select>
              </label>
              <label className="cs-filter-label">Batch Number
                <input className="form-control cs-mt-1" maxLength={80} onChange={(e) => setBatchDraft((d) => ({ ...d, batchNumber: e.target.value }))} required value={batchDraft.batchNumber} />
              </label>
              <label className="cs-filter-label">Quantity
                <input className="form-control cs-mt-1" min={1} onChange={(e) => setBatchDraft((d) => ({ ...d, quantity: e.target.value }))} required type="number" value={batchDraft.quantity} />
              </label>
              <label className="cs-filter-label">Manufacturing Date
                <input className="form-control cs-mt-1" onChange={(e) => setBatchDraft((d) => ({ ...d, manufacturingDate: e.target.value }))} required type="date" value={batchDraft.manufacturingDate} />
              </label>
              <label className="cs-filter-label">Expiry Date
                <input className="form-control cs-mt-1" onChange={(e) => setBatchDraft((d) => ({ ...d, expiryDate: e.target.value }))} required type="date" value={batchDraft.expiryDate} />
              </label>
              <label className="cs-filter-label">Unit Price (if new to inventory)
                <input className="form-control cs-mt-1" min={0} onChange={(e) => setBatchDraft((d) => ({ ...d, price: e.target.value }))} placeholder="Optional if already stocked" step="0.01" type="number" value={batchDraft.price} />
              </label>
              <label className="cs-filter-label">Supplier
                <input className="form-control cs-mt-1" maxLength={120} onChange={(e) => setBatchDraft((d) => ({ ...d, supplier: e.target.value }))} value={batchDraft.supplier} />
              </label>
            </div>
            <div className="cs-modal-footer">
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
        <label className="cs-form-label">
          Reason
          <input
            className="form-control cs-form-control-mt"
            maxLength={300}
            onChange={(e) => setUnavailableReason(e.target.value)}
            value={unavailableReason}
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
