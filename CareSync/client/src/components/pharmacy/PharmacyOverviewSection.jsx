import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  PackageCheck,
  Pill,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonCards } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

const orderStatusColors = ['#f59e0b', '#2563eb', '#0ea5e9', '#14b8a6', '#f43f5e'];

const orderStatusLabels = {
  pending: 'Pending',
  accepted: 'Ready for dispensing',
  processing: 'Processing',
  partially_dispensed: 'Processing',
  dispensed: 'Dispensed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

function formatDate(value) {
  if (!value) return 'Not recorded';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function formatShortDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

function orderBadgeStyle(status) {
  if (status === 'dispensed') return 'bg-teal-50 text-teal-800';
  if (status === 'accepted') return 'bg-sky-50 text-sky-800';
  if (status === 'processing' || status === 'partially_dispensed') return 'bg-blue-50 text-blue-800';
  if (status === 'rejected' || status === 'cancelled') return 'bg-rose-50 text-rose-800';
  return 'bg-amber-50 text-amber-800';
}

function formatActionLabel(action = '') {
  return action.replace(/^pharmacy\./, '').replaceAll('.', ' · ').replaceAll('_', ' ');
}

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

  const orderStatusData = useMemo(() => {
    const overview = dashboard?.orderStatusOverview || {};
    return [
      { name: 'Pending', value: overview.pending || 0 },
      {
        name: 'Processing',
        value: (overview.processing || 0) + (overview.partially_dispensed || 0),
      },
      { name: 'Ready for dispensing', value: overview.accepted || 0 },
      { name: 'Dispensed', value: overview.dispensed || 0 },
      { name: 'Rejected', value: overview.rejected || 0 },
    ];
  }, [dashboard]);

  const totalOrdersCount = useMemo(
    () => orderStatusData.reduce((sum, item) => sum + item.value, 0),
    [orderStatusData]
  );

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
  const stockSummary = dashboard.stockStatusSummary || { inStock: 0, lowStock: 0, outOfStock: 0 };
  const categoryData = dashboard.categoryDistribution || [];

  const statCards = [
    {
      label: 'Total Medicines',
      value: stats.totalMedicines ?? 0,
      description: 'Active catalog items in inventory',
      icon: Pill,
      tone: 'bg-teal-50 text-teal-800',
      to: '/pharmacy/inventory',
    },
    {
      label: 'Available Stock Units',
      value: stats.totalAvailableStock ?? 0,
      description: 'Unreserved units ready to dispense',
      icon: Boxes,
      tone: 'bg-blue-50 text-blue-800',
      to: '/pharmacy/stock',
    },
    {
      label: 'Pending Prescription Orders',
      value: stats.pendingOrders ?? 0,
      description: 'Awaiting pharmacist acceptance',
      icon: Clock3,
      tone: 'bg-amber-50 text-amber-800',
      to: '/pharmacy/orders',
    },
    {
      label: 'Orders Processing',
      value: stats.processingOrders ?? 0,
      description: 'Accepted or partially dispensed',
      icon: PackageCheck,
      tone: 'bg-indigo-50 text-indigo-800',
      to: '/pharmacy/orders',
    },
    {
      label: 'Orders Dispensed',
      value: stats.dispensedOrders ?? 0,
      description: 'Completed prescription fulfillments',
      icon: CheckCircle2,
      tone: 'bg-emerald-50 text-emerald-800',
      to: '/pharmacy/dispensing',
    },
    {
      label: 'Low Stock Medicines',
      value: stats.lowStockMedicines ?? 0,
      description: 'At or below minimum stock level',
      icon: AlertTriangle,
      tone: 'bg-orange-50 text-orange-800',
      to: '/pharmacy/low-stock',
    },
    {
      label: 'Expiring Soon',
      value: stats.expiringSoonMedicines ?? 0,
      description: `Within 30 days · ${stats.expiredBatches || 0} expired batch(es)`,
      icon: CalendarClock,
      tone: 'bg-rose-50 text-rose-800',
      to: '/pharmacy/batches',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            {dashboard.pharmacy.name}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {stats.pendingPurchaseRequests || 0} pending purchase request(s)
          </span>
        </div>
        <button
          className="btn-secondary px-4 py-2 text-xs"
          onClick={() => {
            setLoading(true);
            setReloadKey((k) => k + 1);
          }}
          type="button"
        >
          <RefreshCw aria-hidden="true" size={14} /> Refresh data
        </button>
      </div>

      {/* Top Statistic Cards — Doctor Dashboard Style */}
      <section aria-label="Pharmacy statistics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {statCards.map(({ label, value, description, icon: Icon, tone, to }) => (
          <Link
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-lg"
            key={label}
            to={to}
          >
            <div className="flex items-start justify-between">
              <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}>
                <Icon aria-hidden="true" size={20} />
              </span>
              <span className="text-slate-300 transition group-hover:text-teal-700">
                <ArrowRight aria-hidden="true" size={18} />
              </span>
            </div>
            <p className="mt-5 text-sm font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-[#102a43]">{value}</p>
            <p className="mt-2 text-xs leading-5 text-slate-400">{description}</p>
          </Link>
        ))}
      </section>

      {/* Two-Column Analytics Section (Recharts) */}
      <section aria-label="Pharmacy analytics" className="grid min-w-0 gap-4 xl:grid-cols-2">
        {/* LEFT: Medicine Inventory Trends */}
        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Medicine Inventory Trends</h2>
              <p className="mt-1 text-xs text-slate-500">Available stock units by medicine category</p>
            </div>
            <Link className="quiet-link inline-flex items-center gap-1 text-xs" to="/pharmacy/inventory">
              Inventory <ArrowRight aria-hidden="true" size={14} />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
            <div>
              <p className="text-xs text-slate-500">In Stock</p>
              <p className="text-lg font-bold text-teal-800">{stockSummary.inStock}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Low Stock</p>
              <p className="text-lg font-bold text-amber-700">{stockSummary.lowStock}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Out of Stock</p>
              <p className="text-lg font-bold text-rose-700">{stockSummary.outOfStock}</p>
            </div>
          </div>

          {categoryData.length === 0 ? (
            <div className="mt-4 grid h-56 place-items-center rounded-xl bg-slate-50 text-center text-sm text-slate-500">
              No category stock data available yet.
            </div>
          ) : (
            <div aria-label="Bar chart of available stock by category" className="mt-4 h-56">
              <ResponsiveContainer height="100%" width="100%">
                <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#eef2f6" vertical={false} />
                  <XAxis axisLine={false} dataKey="category" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} />
                  <YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#e2e8f0',
                      boxShadow: '0 12px 30px rgba(15,42,67,.1)',
                    }}
                    formatter={(value, name) => [value, name === 'availableStock' ? 'Available Units' : 'Medicines']}
                  />
                  <Bar dataKey="availableStock" fill="#0f766e" name="availableStock" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* RIGHT: Prescription Order Status */}
        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Prescription Order Status</h2>
              <p className="mt-1 text-xs text-slate-500">Current distribution across fulfillment stages</p>
            </div>
            <Link className="quiet-link inline-flex items-center gap-1 text-xs" to="/pharmacy/orders">
              Manage orders <ArrowRight aria-hidden="true" size={14} />
            </Link>
          </div>

          {totalOrdersCount === 0 ? (
            <div className="mt-4 grid h-64 place-items-center rounded-xl bg-slate-50 text-sm text-slate-500">
              No prescription order status data yet.
            </div>
          ) : (
            <div className="mt-4 flex min-h-64 flex-col items-center gap-4 sm:flex-row">
              <div aria-label="Donut chart of prescription order statuses" className="h-56 w-full sm:w-1/2">
                <ResponsiveContainer height="100%" width="100%">
                  <PieChart>
                    <Pie
                      data={orderStatusData}
                      dataKey="value"
                      innerRadius="60%"
                      nameKey="name"
                      outerRadius="82%"
                      paddingAngle={2}
                    >
                      {orderStatusData.map((item, index) => (
                        <Cell fill={orderStatusColors[index]} key={item.name} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="grid w-full grid-cols-1 gap-y-2.5 sm:w-1/2">
                {orderStatusData.map((item, index) => (
                  <li className="flex items-center justify-between gap-2 text-xs sm:text-sm" key={item.name}>
                    <span className="flex items-center gap-2 text-slate-600">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: orderStatusColors[index] }}
                      />
                      {item.name}
                    </span>
                    <strong className="text-[#102a43]">{item.value}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      </section>

      {/* Recent Prescription Orders Table */}
      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-[#102a43]">Recent Prescription Orders</h2>
            <p className="mt-1 text-xs text-slate-500">Latest authorized prescription orders assigned to your pharmacy</p>
          </div>
          <Link className="quiet-link inline-flex items-center gap-1 text-sm" to="/pharmacy/orders">
            View all <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>

        {!dashboard.recentOrders?.length ? (
          <div className="mt-4">
            <EmptyState title="No prescription orders yet" message="Assigned prescription orders will appear here." />
          </div>
        ) : (
          <>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="pb-3 font-semibold">Order ID</th>
                    <th className="pb-3 font-semibold">Patient</th>
                    <th className="pb-3 font-semibold">Prescription Date</th>
                    <th className="pb-3 font-semibold">Medicines</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboard.recentOrders.map((order) => (
                    <tr className="hover:bg-slate-50/70" key={order._id}>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-700">
                        #{String(order._id).slice(-6).toUpperCase()}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[#102a43]">
                          {order.patientId?.firstName} {order.patientId?.lastName}
                        </p>
                        <p className="text-xs text-slate-500">
                          Dr. {order.doctorId?.firstName} {order.doctorId?.lastName}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {formatShortDate(order.prescriptionId?.issuedAt || order.createdAt)}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        <span className="line-clamp-1">
                          {(order.items || []).map((i) => i.prescribedMedicineName).join(', ')}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${orderBadgeStyle(order.status)}`}>
                            {orderStatusLabels[order.status] || order.status}
                          </span>
                          {order.priority === 'urgent' && (
                            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-800">
                              Urgent
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          className="font-semibold text-teal-800 hover:text-teal-950"
                          to={`/pharmacy/orders?orderId=${order._id}`}
                        >
                          Review
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-2 md:hidden">
              {dashboard.recentOrders.map((order) => (
                <article className="rounded-xl border border-slate-100 bg-slate-50/70 p-4" key={order._id}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono font-semibold text-slate-500">
                        #{String(order._id).slice(-6).toUpperCase()}
                      </p>
                      <p className="font-semibold text-[#102a43]">
                        {order.patientId?.firstName} {order.patientId?.lastName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatShortDate(order.prescriptionId?.issuedAt || order.createdAt)} · {(order.items || []).length} item(s)
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${orderBadgeStyle(order.status)}`}>
                      {orderStatusLabels[order.status] || order.status}
                    </span>
                  </div>
                  <Link
                    className="mt-3 inline-block text-xs font-semibold text-teal-800"
                    to={`/pharmacy/orders?orderId=${order._id}`}
                  >
                    Review & dispense
                  </Link>
                </article>
              ))}
            </div>
          </>
        )}
      </article>

      {/* Low Stock Alerts & Expiry Alerts */}
      <section className="grid min-w-0 gap-4 xl:grid-cols-2">
        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Low Stock Alerts</h2>
              <p className="mt-1 text-xs text-slate-500">Medicines at or below minimum stock threshold</p>
            </div>
            <Link className="quiet-link text-xs" to="/pharmacy/low-stock">Manage alerts</Link>
          </div>
          {!dashboard.lowStockAlerts?.length ? (
            <div className="mt-4">
              <EmptyState title="Stock levels healthy" message="No medicines are currently below threshold." />
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard.lowStockAlerts.map((item) => (
                <li className="flex items-center justify-between gap-3 py-3" key={item._id}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#102a43]">{item.medicineId?.brandName}</p>
                    <p className="text-xs text-slate-500">
                      Available: <strong>{item.availableQuantity}</strong> · Min: {item.lowStockThreshold ?? 10}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      item.availableQuantity <= 0 ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {item.availableQuantity <= 0 ? 'Out of stock' : 'Low stock'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#102a43]">Expiry Alerts</h2>
              <p className="mt-1 text-xs text-slate-500">Batches expired or approaching expiry within 30 days</p>
            </div>
            <Link className="quiet-link text-xs" to="/pharmacy/batches">Inspect batches</Link>
          </div>
          {!dashboard.expiryAlerts?.length ? (
            <div className="mt-4">
              <EmptyState title="No expiry alerts" message="No batches are expired or expiring within 30 days." />
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard.expiryAlerts.map((batch) => {
                const isExpired = batch.status === 'expired' || new Date(batch.expiryDate).getTime() <= nowMs;
                const daysLeft = Math.ceil((new Date(batch.expiryDate).getTime() - nowMs) / (24 * 60 * 60 * 1000));
                return (
                  <li className="flex items-center justify-between gap-3 py-3" key={batch._id}>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#102a43]">
                        {batch.medicineId?.brandName} · Batch {batch.batchNumber}
                      </p>
                      <p className="text-xs text-slate-500">
                        {batch.quantity} units · Exp: {formatShortDate(batch.expiryDate)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isExpired ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {isExpired ? 'Expired' : `Expiring in ${Math.max(1, daysLeft)}d`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>

      {/* Recent Pharmacy Activities */}
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-[#102a43]">Recent Pharmacy Activities</h2>
            <p className="mt-1 text-xs text-slate-500">Recent stock updates, medicine dispensing, and purchase requests</p>
          </div>
          <Link className="quiet-link inline-flex items-center gap-1 text-xs" to="/pharmacy/activity">
            Full activity log <ArrowRight aria-hidden="true" size={14} />
          </Link>
        </div>

        {!dashboard.recentActivities?.length && !dashboard.recentDispensing?.length ? (
          <p className="mt-4 text-sm text-slate-500">
            Actions you perform across inventory, batches, dispensing, and purchase requests will appear here.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {(dashboard.recentActivities || []).slice(0, 6).map((act) => (
              <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5" key={act._id}>
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800">
                  <Activity aria-hidden="true" size={15} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold capitalize text-[#102a43]">
                    {formatActionLabel(act.action)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDate(act.createdAt)} · {act.resourceType}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>

      {/* Quick Actions Row — Matching Doctor Dashboard */}
      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Prescription Orders',
            description: 'Accept, reject, or dispense pending orders',
            icon: FileSpreadsheet,
            to: '/pharmacy/orders',
          },
          {
            label: 'Medicine Inventory',
            description: 'Search catalog & register new medicines',
            icon: Pill,
            to: '/pharmacy/inventory',
          },
          {
            label: 'Batch & Expiry',
            description: 'Monitor FEFO batches & expired stock',
            icon: CalendarClock,
            to: '/pharmacy/batches',
          },
          {
            label: 'Purchase Requests',
            description: 'Request stock replenishment for low items',
            icon: ShoppingCart,
            to: '/pharmacy/purchase-requests',
          },
        ].map(({ label, description, icon: Icon, to }) => (
          <Link
            className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-200 hover:bg-teal-50/30 hover:shadow-md"
            key={to}
            to={to}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
              <Icon aria-hidden="true" size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[#102a43]">{label}</span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
            </span>
            <ArrowRight aria-hidden="true" className="shrink-0 text-slate-300 transition group-hover:text-teal-800" size={16} />
          </Link>
        ))}
      </section>
    </div>
  );
}
