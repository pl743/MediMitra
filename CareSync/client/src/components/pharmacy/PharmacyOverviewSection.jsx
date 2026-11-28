import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  History,
  PackageCheck,
  Pill,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonCards } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

function formatDate(value) {
  if (!value) return 'Not recorded';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function orderBadgeStyle(status) {
  if (status === 'dispensed') return 'bg-emerald-50 text-emerald-800';
  if (status === 'rejected' || status === 'cancelled') return 'bg-slate-100 text-slate-700';
  if (status === 'pending') return 'bg-amber-50 text-amber-800';
  return 'bg-blue-50 text-blue-800';
}

const orderStatusLabels = {
  pending: 'Pending',
  accepted: 'Accepted',
  processing: 'Processing',
  partially_dispensed: 'Partially dispensed',
  dispensed: 'Dispensed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export function PharmacyOverviewSection({ refreshSignal = 0 }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [nowMs] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/pharmacy/dashboard'))
      .then(({ data }) => {
        if (!active) return;
        setDashboard(data.data);
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Pharmacy dashboard could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey, refreshSignal]);

  if (loading && !dashboard) return <SkeletonCards count={7} />;
  if (error && !dashboard) {
    return (
      <ErrorState
        message={error}
        onRetry={() => {
          setLoading(true);
          setReloadKey((k) => k + 1);
        }}
      />
    );
  }

  if (!dashboard?.pharmacy) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <h1 className="text-lg font-bold text-amber-950">No pharmacy is assigned to this account</h1>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          Ask an administrator to assign your Pharmacy Staff account to a verified pharmacy before managing inventory and prescription orders.
        </p>
      </section>
    );
  }

  const stats = dashboard.statistics;
  const statCards = [
    ['Total Medicines', stats.totalMedicines, Pill, 'Active inventory catalog items'],
    ['Total Available Stock', stats.totalAvailableStock, Boxes, 'Unreserved units ready to dispense'],
    ['Pending Prescription Orders', stats.pendingOrders, Clock3, 'Awaiting pharmacist review'],
    ['Orders Processing', stats.processingOrders, PackageCheck, 'Accepted or partially dispensed'],
    ['Orders Dispensed', stats.dispensedOrders, CheckCircle2, 'Completed fulfillments'],
    ['Low Stock Medicines', stats.lowStockMedicines, AlertTriangle, 'At or below minimum threshold'],
    ['Expiring Soon Medicines', stats.expiringSoonMedicines, CalendarClock, `Expiring within 30 days · ${stats.expiredBatches || 0} expired batch(es)`],
  ];

  const maxStatusCount = Math.max(1, ...Object.values(dashboard.orderStatusOverview || {}));

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-800">Assigned pharmacy workspace</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#102a43] sm:text-3xl">
            Welcome back, {dashboard.pharmacy.name}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Live prescription orders, FEFO batch inventory, expiry monitoring, and dispensing activity.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary"
            onClick={() => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
            type="button"
          >
            <RefreshCw aria-hidden="true" size={15} /> Refresh
          </button>
          <Link className="btn-primary" to="/pharmacy/orders">
            <FileSpreadsheet aria-hidden="true" size={16} /> View orders
          </Link>
        </div>
      </div>

      <section aria-label="Pharmacy statistics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {statCards.map(([label, value, Icon, caption]) => (
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={label}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-600">{label}</p>
              <Icon aria-hidden="true" className="text-teal-800" size={18} />
            </div>
            <p className="mt-3 text-3xl font-bold text-[#102a43]">{value ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500">{caption}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Recent Prescription Orders</h2>
              <p className="mt-1 text-xs text-slate-500">Latest authorized orders assigned to your pharmacy</p>
            </div>
            <Link className="text-sm font-semibold text-teal-800" to="/pharmacy/orders">View all</Link>
          </div>
          {dashboard.recentOrders?.length ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard.recentOrders.map((order) => (
                <li className="flex items-center justify-between gap-3 py-3" key={order._id}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {order.patientId?.firstName} {order.patientId?.lastName}
                      </p>
                      {order.priority === 'urgent' && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-800">
                          Urgent
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      Dr. {order.doctorId?.firstName} {order.doctorId?.lastName} · {order.items?.length || 0} item(s) · {formatDate(order.createdAt)}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${orderBadgeStyle(order.status)}`}>
                    {orderStatusLabels[order.status] || order.status}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4"><EmptyState title="No prescription orders yet" message="Assigned prescription orders will appear here." /></div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Medicine Inventory Overview</h2>
              <p className="mt-1 text-xs text-slate-500">Recently updated stock items</p>
            </div>
            <Link className="text-sm font-semibold text-teal-800" to="/pharmacy/inventory">View inventory</Link>
          </div>
          {dashboard.inventoryOverview?.length ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard.inventoryOverview.map((item) => (
                <li className="flex items-center justify-between gap-3 py-3" key={item._id}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{item.medicineId?.brandName}</p>
                    <p className="truncate text-xs capitalize text-slate-500">
                      {item.medicineId?.genericName} {item.medicineId?.strength || ''} · {item.medicineId?.form}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {item.availableQuantity} avail
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4"><EmptyState title="No inventory items" message="Add medicines and batches to start tracking stock." /></div>
          )}
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Low Stock Alerts</h2>
              <p className="mt-1 text-xs text-slate-500">Items at or below minimum stock level</p>
            </div>
            <Link className="text-sm font-semibold text-teal-800" to="/pharmacy/low-stock">Manage alerts</Link>
          </div>
          {dashboard.lowStockAlerts?.length ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard.lowStockAlerts.map((item) => (
                <li className="flex items-center justify-between gap-3 py-3" key={item._id}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{item.medicineId?.brandName}</p>
                    <p className="text-xs text-slate-500">Min threshold: {item.lowStockThreshold}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    item.availableQuantity <= 0 ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800'
                  }`}>
                    {item.availableQuantity <= 0 ? 'Out of stock' : `${item.availableQuantity} left`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4"><EmptyState title="Stock levels healthy" message="No medicines are currently below threshold." /></div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Expiry Alerts</h2>
              <p className="mt-1 text-xs text-slate-500">Expired and near-expiry batches (30 days)</p>
            </div>
            <Link className="text-sm font-semibold text-teal-800" to="/pharmacy/batches">Inspect batches</Link>
          </div>
          {dashboard.expiryAlerts?.length ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard.expiryAlerts.map((batch) => {
                const isExpired = batch.status === 'expired' || new Date(batch.expiryDate).getTime() <= nowMs;
                return (
                  <li className="flex items-center justify-between gap-3 py-3" key={batch._id}>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {batch.medicineId?.brandName} · Batch {batch.batchNumber}
                      </p>
                      <p className="text-xs text-slate-500">
                        {batch.quantity} units · Exp: {new Date(batch.expiryDate).toLocaleDateString()}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      isExpired ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800'
                    }`}>
                      {isExpired ? 'Expired' : 'Expiring soon'}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4"><EmptyState title="No expiry alerts" message="No batches are expired or expiring within 30 days." /></div>
          )}
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Recent Dispensing Activities</h2>
              <p className="mt-1 text-xs text-slate-500">Latest medicine fulfillments</p>
            </div>
            <Link className="text-sm font-semibold text-teal-800" to="/pharmacy/dispensing">View history</Link>
          </div>
          {dashboard.recentDispensing?.length ? (
            <ul className="mt-4 space-y-3">
              {dashboard.recentDispensing.map((rec) => (
                <li className="flex gap-3" key={rec._id}>
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800">
                    <History aria-hidden="true" size={15} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {rec.patientId?.firstName} {rec.patientId?.lastName} · {rec.items?.length || 0} medicine(s)
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(rec.dispensedAt)} · Batches: {rec.items?.map((i) => i.batchNumber).join(', ')}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Dispensed prescription records will appear here.</p>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-[#102a43]">Order Status Overview</h2>
          <p className="mt-1 text-xs text-slate-500">Distribution across prescription order statuses</p>
          <ul className="mt-4 space-y-3">
            {Object.entries(dashboard.orderStatusOverview || {}).map(([status, count]) => (
              <li className="grid grid-cols-[150px_1fr_32px] items-center gap-3 text-sm" key={status}>
                <span className="truncate text-slate-600">{orderStatusLabels[status] || status.replaceAll('_', ' ')}</span>
                <span className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className="block h-full rounded-full bg-teal-600"
                    style={{ width: `${Math.max(4, (count / maxStatusCount) * 100)}%` }}
                  />
                </span>
                <strong className="text-right text-slate-800">{count}</strong>
              </li>
            ))}
            {!Object.keys(dashboard.orderStatusOverview || {}).length && (
              <li className="text-sm text-slate-500">No prescription order metrics yet.</li>
            )}
          </ul>
        </article>
      </section>
    </div>
  );
}
