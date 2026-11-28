import { useCallback, useEffect, useState } from 'react';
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
  if (status === 'dispensed') return 'bg-emerald-50 text-emerald-800';
  if (status === 'rejected' || status === 'cancelled') return 'bg-slate-100 text-slate-700';
  if (status === 'pending') return 'bg-amber-50 text-amber-800';
  return 'bg-blue-50 text-blue-800';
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

  const hydrateOrderModal = useCallback((order) => {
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
  }, []);

  const openOrderDetail = useCallback(async (orderId) => {
    setDetailLoading(true);
    try {
      const { data } = await withAuthRefresh(() => api.get(`/pharmacy/orders/${orderId}`));
      hydrateOrderModal(data.data.order);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not load prescription order details.') });
    } finally {
      setDetailLoading(false);
    }
  }, [hydrateOrderModal, onToast]);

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
  }, [orderIdParam, hydrateOrderModal, onToast, setSearchParams]);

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
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Prescription Orders</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review authorized prescription orders, check real-time FEFO batch availability, and dispense safely. Original doctor prescriptions are strictly read-only.
          </p>
        </div>
        <span className="text-sm font-medium text-slate-500">
          {pagination.total} order{pagination.total === 1 ? '' : 's'}
        </span>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3">
        <label className="text-xs font-semibold text-slate-600">
          Search patient, doctor, or medicine
          <div className="relative mt-1.5">
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              className="form-control pl-9"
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
        <label className="text-xs font-semibold text-slate-600">
          Order status
          <select
            className="form-control mt-1.5"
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
        <label className="text-xs font-semibold text-slate-600">
          Priority
          <select
            className="form-control mt-1.5"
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
        <div className="space-y-4">
          {orders.map((order) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={order._id}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-[#102a43]">
                      {order.patientId?.firstName} {order.patientId?.lastName}
                    </h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge(order.status)}`}>
                      {statusLabels[order.status] || order.status}
                    </span>
                    {order.priority === 'urgent' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                        <AlertTriangle aria-hidden="true" size={12} /> Urgent
                      </span>
                    )}
                    {order.isExpiredPrescription && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900">
                        <ShieldAlert aria-hidden="true" size={12} /> Prescription Expired
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600">
                    Prescriber: Dr. {order.doctorId?.firstName} {order.doctorId?.lastName}
                    {' · '}Ordered {formatDate(order.createdAt)}
                    {' · '}Valid until {new Date(order.validUntil).toLocaleDateString()}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(order.items || []).map((item) => (
                      <span
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
                        key={item._id || item.prescribedMedicineName}
                      >
                        <strong>{item.prescribedMedicineName}</strong> · {item.dosage} · {item.duration} (Dispensed {item.dispensedQuantity}/{item.prescribedQuantity})
                      </span>
                    ))}
                  </div>
                  {order.rejectionReason && (
                    <p className="text-xs text-rose-700">Rejection reason: {order.rejectionReason}</p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    className="btn-secondary px-3.5 py-2 text-xs"
                    disabled={detailLoading}
                    onClick={() => openOrderDetail(order._id)}
                    type="button"
                  >
                    <Eye aria-hidden="true" size={14} /> Inspect & Dispense
                  </button>
                  {order.status === 'pending' && (
                    <>
                      <button
                        className="btn-primary px-3.5 py-2 text-xs"
                        disabled={busyId === order._id}
                        onClick={() => setAcceptTarget(order)}
                        type="button"
                      >
                        <CheckCircle2 aria-hidden="true" size={14} /> Accept
                      </button>
                      <button
                        className="btn-secondary border-rose-200 px-3.5 py-2 text-xs text-rose-800"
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
        <nav aria-label="Orders pagination" className="flex items-center justify-between border-t border-slate-200 pt-4">
          <button
            className="btn-secondary px-4 py-2"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            type="button"
          >
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</p>
          <button
            className="btn-secondary px-4 py-2"
            disabled={page >= pagination.pages}
            onClick={() => setPage((p) => p + 1)}
            type="button"
          >
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}

      {/* Patient Stock Reservations queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-[#102a43]">Patient Stock Reservations</h2>
        <p className="mt-1 text-xs text-slate-500">
          Direct patient inventory hold requests assigned to your pharmacy.
        </p>
        {reservationsLoading ? (
          <div className="mt-4"><SkeletonList count={2} /></div>
        ) : activeReservations.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No pending or confirmed patient reservations right now.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {activeReservations.map((res) => (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between" key={res._id}>
                <div>
                  <p className="font-semibold text-[#102a43]">
                    {res.medicineId?.brandName} · {res.quantity} unit(s)
                  </p>
                  <p className="text-xs text-slate-600">
                    Patient: {res.patientId?.firstName} {res.patientId?.lastName} · Status: <span className="capitalize font-semibold">{res.status}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {res.status === 'pending' && (
                    <>
                      <button className="btn-primary px-3 py-1.5 text-xs" disabled={busyId === res._id} onClick={() => respondReservation(res._id, 'confirmed')} type="button">Confirm</button>
                      <button className="btn-secondary border-rose-200 px-3 py-1.5 text-xs text-rose-800" disabled={busyId === res._id} onClick={() => respondReservation(res._id, 'rejected')} type="button">Reject</button>
                    </>
                  )}
                  {res.status === 'confirmed' && (
                    <button className="btn-primary px-3 py-1.5 text-xs" disabled={busyId === res._id} onClick={() => respondReservation(res._id, 'fulfilled')} type="button">Mark Fulfilled</button>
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
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
          role="dialog"
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#102a43]">Prescription Order Fulfillment</h2>
                <p className="text-xs text-slate-500">
                  Patient: {selectedOrder.patientId?.firstName} {selectedOrder.patientId?.lastName}
                  {selectedOrder.patientId?.age ? ` (${selectedOrder.patientId.age}y)` : ''}
                  {' · '}Prescriber: Dr. {selectedOrder.doctorId?.firstName} {selectedOrder.doctorId?.lastName}
                </p>
              </div>
              <button
                aria-label="Close order modal"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                onClick={() => setSelectedOrder(null)}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <form className="flex-1 space-y-5 overflow-y-auto p-6" onSubmit={submitDispense}>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <span><strong>Status:</strong> {statusLabels[selectedOrder.status] || selectedOrder.status}</span>
                <span>·</span>
                <span><strong>Prescription issued:</strong> {formatDate(selectedOrder.prescriptionId?.issuedAt)}</span>
                <span>·</span>
                <span className={selectedOrder.isExpiredPrescription ? 'font-bold text-rose-700' : ''}>
                  <strong>Valid until:</strong> {new Date(selectedOrder.validUntil).toLocaleDateString()}
                </span>
              </div>

              {selectedOrder.isExpiredPrescription && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
                  This prescription has passed its validity date and cannot be dispensed.
                </p>
              )}

              <div className="space-y-4">
                {(selectedOrder.items || []).map((item, idx) => {
                  const draft = dispenseItems[idx] || {};
                  const validBatches = item.availability?.validBatches || [];
                  const canDispenseOrder =
                    ['accepted', 'processing', 'partially_dispensed'].includes(selectedOrder.status) &&
                    !selectedOrder.isExpiredPrescription &&
                    item.remainingToDispense > 0;

                  return (
                    <div className="rounded-xl border border-slate-200 p-4" key={item._id || idx}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#102a43]">{item.prescribedMedicineName}</p>
                          <p className="text-xs text-slate-600">
                            Dosage: {item.dosage} · Frequency: {item.frequency} · Duration: {item.duration}
                          </p>
                          {item.instructions && <p className="mt-1 text-xs text-slate-500">Instructions: {item.instructions}</p>}
                        </div>
                        <div className="text-right text-xs">
                          <p className="font-semibold text-slate-700">
                            Dispensed {item.dispensedQuantity} / {item.prescribedQuantity}
                          </p>
                          <p className={item.availability?.isAvailable ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                            {item.availability?.isAvailable
                              ? `${item.availability.availableQuantity} unreserved in stock`
                              : 'Out of stock / Unavailable'}
                          </p>
                          {item.availability?.expiredStockQty > 0 && (
                            <p className="text-amber-800">{item.availability.expiredStockQty} expired unit(s) excluded</p>
                          )}
                        </div>
                      </div>

                      {canDispenseOrder && (
                        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-3">
                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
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
                              <label className="text-xs font-semibold text-slate-700">
                                Inventory Medicine
                                <select
                                  className="form-control mt-1 py-2 text-xs"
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

                              <label className="text-xs font-semibold text-slate-700">
                                Batch Selection (FEFO default)
                                <select
                                  className="form-control mt-1 py-2 text-xs"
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

                              <label className="text-xs font-semibold text-slate-700">
                                Quantity to Dispense (max {item.remainingToDispense})
                                <input
                                  className="form-control mt-1 py-2 text-xs"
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

                              <div className="sm:col-span-2 lg:col-span-3 space-y-2 rounded-xl bg-slate-50 p-3">
                                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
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
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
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
                                      className="form-control py-2 text-xs"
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
                  <div className="space-y-3 border-t border-slate-200 pt-4">
                    <label className="block text-xs font-semibold text-slate-700">
                      Dispensing Notes (optional)
                      <input
                        className="form-control mt-1"
                        maxLength={500}
                        onChange={(e) => setDispenseNotes(e.target.value)}
                        placeholder="Counseling or handover notes..."
                        value={dispenseNotes}
                      />
                    </label>
                    <div className="flex justify-end gap-2">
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
        <label className="block text-sm font-semibold text-slate-700">
          Rejection reason
          <textarea
            className="form-control mt-1.5 min-h-20"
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
