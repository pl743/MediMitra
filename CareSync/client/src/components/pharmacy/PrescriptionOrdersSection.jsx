import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  PackageCheck,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { ConfirmDialog } from '../PharmacyDialogs.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

const statusLabels = {
  pending: 'Pending review',
  accepted: 'Accepted',
  processing: 'Processing',
  partially_dispensed: 'Partially dispensed',
  dispensed: 'Dispensed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

function statusBadge(status) {
  if (status === 'dispensed') return 'cs-tone-emerald';
  if (status === 'rejected' || status === 'cancelled') return 'cs-tone-slate-700';
  if (status === 'pending') return 'cs-tone-amber';
  return 'cs-tone-blue';
}

function formatDate(value) {
  if (!value) return 'Not recorded';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function PrescriptionOrdersSection({ onToast, refreshSignal = 0 }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState('');

  // Reject dialog state
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Accept dialog state
  const [acceptTarget, setAcceptTarget] = useState(null);

  // Dispense state
  const [dispenseItems, setDispenseItems] = useState([]);
  const [dispenseNotes, setDispenseNotes] = useState('');
  const [dispenseSubmitting, setDispenseSubmitting] = useState(false);
  const [catalogMedicines, setCatalogMedicines] = useState([]);

  // Reservations tab/panel
  const [reservations, setReservations] = useState([]);
  const [reservationsLoading, setReservationsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = { page, limit: 10 };
    if (statusFilter) params.status = statusFilter;
    if (priorityFilter) params.priority = priorityFilter;
    if (search.trim()) params.q = search.trim();

    withAuthRefresh(() => api.get('/pharmacy/orders', { params }))
      .then(({ data }) => {
        if (!active) return;
        setOrders(data.data.orders || []);
        setPagination(data.data.pagination || { page: 1, pages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Prescription orders could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, statusFilter, priorityFilter, search, reloadKey, refreshSignal]);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/reservations/pharmacy', { params: { page: 1, limit: 25 } }))
      .then(({ data }) => {
        if (active) setReservations(data.data.reservations || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReservationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey, refreshSignal]);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/medicines/search', { params: { page: 1, limit: 100 } }))
      .then(({ data }) => {
        if (active) setCatalogMedicines(data.data.medicines || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function hydrateOrderModal(order) {
    setSelectedOrder(order);
    setDispenseNotes('');
    setDispenseItems(
      (order.items || []).map((item) => ({
        orderItemId: item._id,
        prescribedMedicineName: item.prescribedMedicineName,
        remainingToDispense: item.remainingToDispense,
        medicineId: item.matchedMedicine?._id || '',
        quantity: Math.min(
          item.remainingToDispense || 0,
          item.availability?.availableQuantity || item.remainingToDispense || 1
        ),
        batchId: '',
        isSubstitution: false,
        prescriberAuthorized: false,
        prescriberAuthorizationNote: '',
        include: item.remainingToDispense > 0 && Boolean(item.availability?.isAvailable),
      }))
    );
  }

  async function openOrderDetail(orderId) {
    setDetailLoading(true);
    try {
      const { data } = await withAuthRefresh(() => api.get(`/pharmacy/orders/${orderId}`));
      hydrateOrderModal(data.data.order);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not load prescription order details.') });
    } finally {
      setDetailLoading(false);
    }
  }

  const orderIdParam = searchParams.get('orderId');
  useEffect(() => {
    if (!orderIdParam) return undefined;
    let active = true;
    withAuthRefresh(() => api.get(`/pharmacy/orders/${orderIdParam}`))
      .then(({ data }) => {
        if (!active) return;
        hydrateOrderModal(data.data.order);
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.delete('orderId');
          return next;
        }, { replace: true });
      })
      .catch((err) => {
        if (active) {
          onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not load prescription order details.') });
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderIdParam]);

  async function confirmAccept() {
    if (!acceptTarget) return;
    setBusyId(acceptTarget._id);
    try {
      await withAuthRefresh(() => api.patch(`/pharmacy/orders/${acceptTarget._id}/decision`, { status: 'accepted' }));
      onToast({ type: 'success', message: 'Prescription order accepted.' });
      setAcceptTarget(null);
      setReloadKey((k) => k + 1);
      if (selectedOrder?._id === acceptTarget._id) {
        openOrderDetail(acceptTarget._id);
      }
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not accept order.') });
    } finally {
      setBusyId('');
    }
  }

  async function confirmReject() {
    if (!rejectTarget || rejectionReason.trim().length < 3) return;
    setBusyId(rejectTarget._id);
    try {
      await withAuthRefresh(() =>
        api.patch(`/pharmacy/orders/${rejectTarget._id}/decision`, {
          status: 'rejected',
          rejectionReason: rejectionReason.trim(),
        })
      );
      onToast({ type: 'info', message: 'Prescription order rejected.' });
      setRejectTarget(null);
      setRejectionReason('');
      setReloadKey((k) => k + 1);
      if (selectedOrder?._id === rejectTarget._id) {
        setSelectedOrder(null);
      }
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not reject order.') });
    } finally {
      setBusyId('');
    }
  }

  async function submitDispense(event) {
    event.preventDefault();
    if (!selectedOrder) return;

    const toDispense = dispenseItems.filter((item) => item.include && Number(item.quantity) > 0);
    if (toDispense.length === 0) {
      onToast({ type: 'warning', message: 'Select at least one available medicine item to dispense.' });
      return;
    }

    for (const item of toDispense) {
      if (!item.medicineId) {
        onToast({ type: 'error', message: `Select a catalog medicine for ${item.prescribedMedicineName}.` });
        return;
      }
      if (item.isSubstitution && (!item.prescriberAuthorized || !item.prescriberAuthorizationNote.trim())) {
        onToast({
          type: 'error',
          message: `Prescriber authorization and note are required to substitute ${item.prescribedMedicineName}.`,
        });
        return;
      }
    }

    setDispenseSubmitting(true);
    try {
      await withAuthRefresh(() =>
        api.post(`/pharmacy/orders/${selectedOrder._id}/dispense`, {
          items: toDispense.map((item) => ({
            orderItemId: item.orderItemId,
            prescribedMedicineName: item.prescribedMedicineName,
            medicineId: item.medicineId,
            quantity: Number(item.quantity),
            ...(item.batchId ? { batchId: item.batchId } : {}),
            isSubstitution: item.isSubstitution,
            prescriberAuthorized: item.prescriberAuthorized,
            ...(item.prescriberAuthorizationNote.trim()
              ? { prescriberAuthorizationNote: item.prescriberAuthorizationNote.trim() }
              : {}),
          })),
          notes: dispenseNotes.trim() || undefined,
        })
      );
      onToast({ type: 'success', message: 'Medicine dispensed and inventory deducted via FEFO.' });
      setReloadKey((k) => k + 1);
      await openOrderDetail(selectedOrder._id);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not dispense prescription order.') });
    } finally {
      setDispenseSubmitting(false);
    }
  }

  async function respondReservation(reservationId, status) {
    setBusyId(reservationId);
    try {
      await withAuthRefresh(() => api.patch(`/reservations/${reservationId}/respond`, { status }));
      onToast({ type: 'success', message: `Reservation ${status}.` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not update reservation.') });
    } finally {
      setBusyId('');
    }
  }

  const activeReservations = reservations.filter((r) => ['pending', 'confirmed'].includes(r.status));

  return (
    <div className="cs-stack-xl">
      <div className="cs-flex-between-end">
        <div>
          <h1 className="cs-portal-h1">Prescription Orders</h1>
          <p className="cs-copy-slate">
            Review authorized prescription orders, check real-time FEFO batch availability, and dispense safely. Original doctor prescriptions are strictly read-only.
          </p>
        </div>
        <span className="cs-ph-count-meta">
          {pagination.total} order{pagination.total === 1 ? '' : 's'}
        </span>
      </div>

      <div className="cs-filter-card-grid-3">
        <label className="cs-filter-label">
          Search patient, doctor, or medicine
          <div className="cs-search-icon-wrap cs-form-control-mt">
            <Search aria-hidden="true" className="cs-search-icon-svg" size={15} />
            <input
              className="form-control cs-input-search-sm"
              maxLength={100}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search orders..."
              type="search"
              value={search}
            />
          </div>
        </label>
        <label className="cs-filter-label">
          Order status
          <select
            className="form-control cs-form-control-mt"
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            value={statusFilter}
          >
            <option value="">All statuses</option>
            {Object.entries(statusLabels).map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </label>
        <label className="cs-filter-label">
          Priority
          <select
            className="form-control cs-form-control-mt"
            onChange={(e) => {
              setPage(1);
              setPriorityFilter(e.target.value);
            }}
            value={priorityFilter}
          >
            <option value="">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="normal">Normal</option>
          </select>
        </label>
      </div>

      {loading && <SkeletonList count={4} />}
      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {!loading && !error && orders.length === 0 && (
        <EmptyState
          title="No prescription orders found"
          message="Authorized prescription orders routed to your pharmacy will appear here."
        />
      )}

      {!loading && !error && orders.length > 0 && (
        <div className="cs-stack-md">
          {orders.map((order) => (
            <article className="cs-panel-sm" key={order._id}>
              <div className="cs-upcoming-body cs-m-0">
                <div className="cs-min-w-0 cs-stack-xs">
                  <div className="cs-consent-title-row">
                    <h2 className="cs-card-title-navy">
                      {order.patientId?.firstName} {order.patientId?.lastName}
                    </h2>
                    <span className={`cs-pill ${statusBadge(order.status)}`}>
                      {statusLabels[order.status] || order.status}
                    </span>
                    {order.priority === 'urgent' && (
                      <span className="cs-pill cs-pill-flex cs-tone-rose">
                        <AlertTriangle aria-hidden="true" size={12} /> Urgent
                      </span>
                    )}
                    {order.isExpiredPrescription && (
                      <span className="cs-pill cs-pill-flex cs-tone-rose-100">
                        <ShieldAlert aria-hidden="true" size={12} /> Prescription Expired
                      </span>
                    )}
                  </div>
                  <p className="cs-copy-slate cs-m-0">
                    Prescriber: Dr. {order.doctorId?.firstName} {order.doctorId?.lastName}
                    {' · '}Ordered {formatDate(order.createdAt)}
                    {' · '}Valid until {new Date(order.validUntil).toLocaleDateString()}
                  </p>
                  <div className="cs-ph-order-chips">
                    {(order.items || []).map((item) => (
                      <span
                        className="cs-ph-order-chip"
                        key={item._id || item.prescribedMedicineName}
                      >
                        <strong>{item.prescribedMedicineName}</strong> · {item.dosage} · {item.duration} (Dispensed {item.dispensedQuantity}/{item.prescribedQuantity})
                      </span>
                    ))}
                  </div>
                  {order.rejectionReason && (
                    <p className="cs-ph-expired-warn cs-mt-1">Rejection reason: {order.rejectionReason}</p>
                  )}
                </div>

                <div className="cs-page-actions cs-shrink-0">
                  <button
                    className="btn-secondary cs-btn-sm-pad"
                    disabled={detailLoading}
                    onClick={() => openOrderDetail(order._id)}
                    type="button"
                  >
                    <Eye aria-hidden="true" size={14} /> Inspect & Dispense
                  </button>
                  {order.status === 'pending' && (
                    <>
                      <button
                        className="btn-primary cs-btn-sm-pad"
                        disabled={busyId === order._id}
                        onClick={() => setAcceptTarget(order)}
                        type="button"
                      >
                        <CheckCircle2 aria-hidden="true" size={14} /> Accept
                      </button>
                      <button
                        className="btn-secondary cs-btn-danger-outline--soft cs-btn-sm-pad"
                        disabled={busyId === order._id}
                        onClick={() => {
                          setRejectTarget(order);
                          setRejectionReason('');
                        }}
                        type="button"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Orders pagination" className="cs-border-pagination">
          <button
            className="btn-secondary cs-btn-xs-pad"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            type="button"
          >
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="cs-pagination-copy">Page {pagination.page} of {pagination.pages}</p>
          <button
            className="btn-secondary cs-btn-xs-pad"
            disabled={page >= pagination.pages}
            onClick={() => setPage((p) => p + 1)}
            type="button"
          >
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}

      {/* Patient Stock Reservations queue */}
      <section className="cs-panel-sm">
        <h2 className="cs-section-heading-navy">Patient Stock Reservations</h2>
        <p className="cs-subcopy-xs">
          Direct patient inventory hold requests assigned to your pharmacy.
        </p>
        {reservationsLoading ? (
          <div className="cs-mt-4"><SkeletonList count={2} /></div>
        ) : activeReservations.length === 0 ? (
          <p className="cs-lab-wait-note cs-mt-4">No pending or confirmed patient reservations right now.</p>
        ) : (
          <div className="cs-stack-sm cs-mt-4">
            {activeReservations.map((res) => (
              <div className="cs-ph-res-row" key={res._id}>
                <div>
                  <p className="cs-title-semibold-ink">
                    {res.medicineId?.brandName} · {res.quantity} unit(s)
                  </p>
                  <p className="cs-ph-note-xs cs-m-0">
                    Patient: {res.patientId?.firstName} {res.patientId?.lastName} · Status: <span className="cs-caps cs-fw-semibold">{res.status}</span>
                    {res.expiresAt ? ` · Expires: ${formatDate(res.expiresAt)}` : ''}
                  </p>
                  {res.patientNotes && (
                    <p className="cs-ph-note-xs cs-m-0">Note: {res.patientNotes}</p>
                  )}
                </div>
                <div className="cs-page-actions">
                  {res.status === 'pending' && (
                    <>
                      <button className="btn-primary cs-btn-compact-pad" disabled={busyId === res._id} onClick={() => respondReservation(res._id, 'confirmed')} type="button">Confirm</button>
                      <button className="btn-secondary cs-btn-danger-outline--soft cs-btn-compact-pad" disabled={busyId === res._id} onClick={() => respondReservation(res._id, 'rejected')} type="button">Reject</button>
                    </>
                  )}
                  {res.status === 'confirmed' && (
                    <button className="btn-primary cs-btn-compact-pad" disabled={busyId === res._id} onClick={() => respondReservation(res._id, 'fulfilled')} type="button">Mark Fulfilled</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Order Detail & Dispense Modal */}
      {selectedOrder && (
        <div
          aria-label="Prescription order inspection and dispensing"
          aria-modal="true"
          className="cs-modal-overlay cs-modal-overlay--preview"
          role="dialog"
        >
          <div className="cs-modal-card--4xl">
            <div className="cs-ph-dispense-head">
              <div>
                <h2 className="cs-section-heading-navy">Prescription Order Fulfillment</h2>
                <p className="cs-record-meta">
                  Patient: {selectedOrder.patientId?.firstName} {selectedOrder.patientId?.lastName}
                  {selectedOrder.patientId?.age ? ` (${selectedOrder.patientId.age}y)` : ''}
                  {' · '}Prescriber: Dr. {selectedOrder.doctorId?.firstName} {selectedOrder.doctorId?.lastName}
                </p>
              </div>
              <button
                aria-label="Close order modal"
                className="cs-modal-close"
                onClick={() => setSelectedOrder(null)}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <form className="cs-ph-dispense-form" onSubmit={submitDispense}>
              <div className="cs-ph-dispense-summary">
                <span><strong>Status:</strong> {statusLabels[selectedOrder.status] || selectedOrder.status}</span>
                <span>·</span>
                <span><strong>Prescription issued:</strong> {formatDate(selectedOrder.prescriptionId?.issuedAt)}</span>
                <span>·</span>
                <span className={selectedOrder.isExpiredPrescription ? 'cs-ph-expiry-badge-expired' : ''}>
                  <strong>Valid until:</strong> {new Date(selectedOrder.validUntil).toLocaleDateString()}
                </span>
              </div>

              {selectedOrder.isExpiredPrescription && (
                <p className="cs-error-inline cs-notice-inline--strong">
                  This prescription has passed its validity date and cannot be dispensed.
                </p>
              )}

              <div className="cs-stack-md">
                {(selectedOrder.items || []).map((item, idx) => {
                  const draft = dispenseItems[idx] || {};
                  const validBatches = item.availability?.validBatches || [];
                  const canDispenseOrder =
                    ['accepted', 'processing', 'partially_dispensed'].includes(selectedOrder.status) &&
                    !selectedOrder.isExpiredPrescription &&
                    item.remainingToDispense > 0;

                  return (
                    <div className="cs-ph-dispense-item" key={item._id || idx}>
                      <div className="cs-flex-between-start">
                        <div>
                          <p className="cs-card-title-navy">{item.prescribedMedicineName}</p>
                          <p className="cs-ph-note-xs cs-m-0">
                            Dosage: {item.dosage} · Frequency: {item.frequency} · Duration: {item.duration}
                          </p>
                          {item.instructions && <p className="cs-record-meta cs-mt-1">Instructions: {item.instructions}</p>}
                        </div>
                        <div className="cs-ph-right-meta">
                          <p className="cs-ph-dd-bold cs-m-0">
                            Dispensed {item.dispensedQuantity} / {item.prescribedQuantity}
                          </p>
                          <p className={item.availability?.isAvailable ? 'cs-ph-right-avail-ok' : 'cs-ph-right-avail-bad'}>
                            {item.availability?.isAvailable
                              ? `${item.availability.availableQuantity} unreserved in stock`
                              : 'Out of stock / Unavailable'}
                          </p>
                          {item.availability?.expiredStockQty > 0 && (
                            <p className="cs-ph-expired-warn">{item.availability.expiredStockQty} expired unit(s) excluded</p>
                          )}
                        </div>
                      </div>

                      {canDispenseOrder && (
                        <div className="cs-ph-dispense-grid">
                          <label className="cs-checkbox-label cs-checkbox-label--xs cs-col-span-full-sm cs-ph-col-span-full-lg">
                            <input
                              checked={Boolean(draft.include)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setDispenseItems((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, include: checked } : row))
                                );
                              }}
                              type="checkbox"
                            />
                            Include in this dispensing action
                          </label>

                          {draft.include && (
                            <>
                              <label className="cs-filter-label">
                                Inventory Medicine
                                <select
                                  className="form-control cs-mt-1 cs-input-compact-sm"
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const isSub = item.matchedMedicine?._id && val !== item.matchedMedicine._id;
                                    setDispenseItems((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, medicineId: val, isSubstitution: Boolean(isSub) } : row
                                      )
                                    );
                                  }}
                                  required
                                  value={draft.medicineId}
                                >
                                  <option value="">Select medicine</option>
                                  {catalogMedicines.map((m) => (
                                    <option key={m._id} value={m._id}>
                                      {m.brandName} ({m.genericName} {m.strength || ''})
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="cs-filter-label">
                                Batch Selection (FEFO default)
                                <select
                                  className="form-control cs-mt-1 cs-input-compact-sm"
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDispenseItems((prev) =>
                                      prev.map((row, i) => (i === idx ? { ...row, batchId: val } : row))
                                    );
                                  }}
                                  value={draft.batchId}
                                >
                                  <option value="">Auto-select FEFO (Earliest Expiry First)</option>
                                  {validBatches.map((b) => (
                                    <option key={b._id} value={b._id}>
                                      {b.batchNumber} · {b.quantity} avail · Exp {new Date(b.expiryDate).toLocaleDateString()}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="cs-filter-label">
                                Quantity to Dispense (max {item.remainingToDispense})
                                <input
                                  className="form-control cs-mt-1 cs-input-compact-sm"
                                  max={item.remainingToDispense}
                                  min={1}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDispenseItems((prev) =>
                                      prev.map((row, i) => (i === idx ? { ...row, quantity: val } : row))
                                    );
                                  }}
                                  required
                                  type="number"
                                  value={draft.quantity}
                                />
                              </label>

                              <div className="cs-ph-sub-box cs-col-span-full-sm cs-ph-col-span-full-lg">
                                <label className="cs-checkbox-label cs-checkbox-label--xs">
                                  <input
                                    checked={Boolean(draft.isSubstitution)}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setDispenseItems((prev) =>
                                        prev.map((row, i) => (i === idx ? { ...row, isSubstitution: checked } : row))
                                      );
                                    }}
                                    type="checkbox"
                                  />
                                  Medicine substitution (requires explicit prescriber authorization)
                                </label>
                                {draft.isSubstitution && (
                                  <div className="cs-doctor-form-grid-2">
                                    <label className="cs-ph-sub-label">
                                      <input
                                        checked={Boolean(draft.prescriberAuthorized)}
                                        onChange={(e) => {
                                          const checked = e.target.checked;
                                          setDispenseItems((prev) =>
                                            prev.map((row, i) =>
                                              i === idx ? { ...row, prescriberAuthorized: checked } : row
                                            )
                                          );
                                        }}
                                        type="checkbox"
                                      />
                                      Prescriber explicitly authorized substitution
                                    </label>
                                    <input
                                      className="form-control cs-input-compact-sm"
                                      maxLength={300}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setDispenseItems((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, prescriberAuthorizationNote: val } : row
                                          )
                                        );
                                      }}
                                      placeholder="Authorization reference / doctor confirmation note"
                                      required
                                      value={draft.prescriberAuthorizationNote}
                                    />
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {['accepted', 'processing', 'partially_dispensed'].includes(selectedOrder.status) &&
                !selectedOrder.isExpiredPrescription && (
                  <div className="cs-lab-card-section cs-stack-sm">
                    <label className="cs-filter-label">
                      Dispensing Notes (optional)
                      <input
                        className="form-control cs-mt-1"
                        maxLength={500}
                        onChange={(e) => setDispenseNotes(e.target.value)}
                        placeholder="Counseling or handover notes..."
                        value={dispenseNotes}
                      />
                    </label>
                    <div className="cs-modal-footer--plain">
                      <button
                        className="btn-secondary"
                        onClick={() => setSelectedOrder(null)}
                        type="button"
                      >
                        Close
                      </button>
                      <button className="btn-primary" disabled={dispenseSubmitting} type="submit">
                        <PackageCheck aria-hidden="true" size={16} />
                        {dispenseSubmitting ? 'Dispensing…' : 'Confirm & Dispense'}
                      </button>
                    </div>
                  </div>
                )}
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        busy={Boolean(busyId)}
        confirmLabel="Accept Order"
        message="Accept this prescription order and lock it into your fulfillment queue?"
        onCancel={() => setAcceptTarget(null)}
        onConfirm={confirmAccept}
        open={Boolean(acceptTarget)}
        title="Accept Prescription Order"
      />

      <ConfirmDialog
        busy={Boolean(busyId)}
        confirmLabel="Reject Order"
        confirmTone="danger"
        message="Provide a clear reason for rejecting this prescription order. The patient will be notified."
        onCancel={() => setRejectTarget(null)}
        onConfirm={confirmReject}
        open={Boolean(rejectTarget)}
        title="Reject Prescription Order"
      >
        <label className="cs-form-label">
          Rejection reason
          <textarea
            className="form-control cs-form-control-mt cs-textarea-sm"
            maxLength={500}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="e.g. Prescribed strength unavailable..."
            required
            value={rejectionReason}
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
