import { useEffect, useState } from 'react';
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
  if (status === 'dispensed') return 'cs-tone-teal';
  if (status === 'accepted') return 'cs-tone-sky';
  if (status === 'processing' || status === 'partially_dispensed') return 'cs-tone-blue';
  if (status === 'rejected' || status === 'cancelled') return 'cs-tone-rose';
  return 'cs-tone-amber';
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

  const overview = dashboard?.orderStatusOverview || {};
  const orderStatusData = [
    { name: 'Pending', value: overview.pending || 0 },
    {
      name: 'Processing',
      value: (overview.processing || 0) + (overview.partially_dispensed || 0),
    },
    { name: 'Ready for dispensing', value: overview.accepted || 0 },
    { name: 'Dispensed', value: overview.dispensed || 0 },
    { name: 'Rejected', value: overview.rejected || 0 },
  ];

  const totalOrdersCount = orderStatusData.reduce((sum, item) => sum + item.value, 0);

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
      <section className="cs-alert-amber">
        <h1 className="cs-alert-amber-title">No pharmacy is assigned to this account</h1>
        <p className="cs-alert-amber-body">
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
      tone: 'cs-tone-teal',
      to: '/pharmacy/inventory',
    },
    {
      label: 'Available Stock Units',
      value: stats.totalAvailableStock ?? 0,
      description: 'Unreserved units ready to dispense',
      icon: Boxes,
      tone: 'cs-tone-blue',
      to: '/pharmacy/stock',
    },
    {
      label: 'Pending Prescription Orders',
      value: stats.pendingOrders ?? 0,
      description: 'Awaiting pharmacist acceptance',
      icon: Clock3,
      tone: 'cs-tone-amber',
      to: '/pharmacy/orders',
    },
    {
      label: 'Orders Processing',
      value: stats.processingOrders ?? 0,
      description: 'Accepted or partially dispensed',
      icon: PackageCheck,
      tone: 'cs-tone-indigo',
      to: '/pharmacy/orders',
    },
    {
      label: 'Orders Dispensed',
      value: stats.dispensedOrders ?? 0,
      description: 'Completed prescription fulfillments',
      icon: CheckCircle2,
      tone: 'cs-tone-emerald',
      to: '/pharmacy/dispensing',
    },
    {
      label: 'Low Stock Medicines',
      value: stats.lowStockMedicines ?? 0,
      description: 'At or below minimum stock level',
      icon: AlertTriangle,
      tone: 'cs-tone-orange-800',
      to: '/pharmacy/low-stock',
    },
    {
      label: 'Expiring Soon',
      value: stats.expiringSoonMedicines ?? 0,
      description: `Within 30 days · ${stats.expiredBatches || 0} expired batch(es)`,
      icon: CalendarClock,
      tone: 'cs-tone-rose',
      to: '/pharmacy/batches',
    },
  ];

  return (
    <div className="cs-page-stack">
      <div className="cs-flex-between-center">
        <div className="cs-page-actions">
          <span className="cs-pill-chip cs-tone-teal">
            {dashboard.pharmacy.name}
          </span>
          <span className="cs-pill-chip cs-tone-slate">
            {stats.pendingPurchaseRequests || 0} pending purchase request(s)
          </span>
        </div>
        <button
          className="btn-secondary cs-btn-xs-pad"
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
      <section aria-label="Pharmacy statistics" className="cs-stat-grid-4 cs-stat-grid-4--lg3">
        {statCards.map(({ label, value, description, icon: Icon, tone, to }) => (
          <Link
            className="cs-stat-card"
            key={label}
            to={to}
          >
            <div className="cs-stat-card-top">
              <span className={`cs-stat-tile ${tone}`}>
                <Icon aria-hidden="true" size={20} />
              </span>
              <span className="cs-stat-arrow">
                <ArrowRight aria-hidden="true" size={18} />
              </span>
            </div>
            <p className="cs-stat-label">{label}</p>
            <p className="cs-stat-value">{value}</p>
            <p className="cs-stat-desc">{description}</p>
          </Link>
        ))}
      </section>

      {/* Two-Column Analytics Section (Recharts) */}
      <section aria-label="Pharmacy analytics" className="cs-split-2">
        {/* LEFT: Medicine Inventory Trends */}
        <article className="cs-panel-sm cs-min-w-0">
          <div className="cs-flex-between-start">
            <div>
              <h2 className="cs-card-title-navy">Medicine Inventory Trends</h2>
              <p className="cs-subcopy-xs">Available stock units by medicine category</p>
            </div>
            <Link className="quiet-link cs-pie-legend-row" to="/pharmacy/inventory">
              Inventory <ArrowRight aria-hidden="true" size={14} />
            </Link>
          </div>

          <div className="cs-ph-stock-summary">
            <div>
              <p className="cs-ph-stock-label">In Stock</p>
              <p className="cs-ph-stock-val cs-ph-stock-val--teal">{stockSummary.inStock}</p>
            </div>
            <div>
              <p className="cs-ph-stock-label">Low Stock</p>
              <p className="cs-ph-stock-val cs-ph-stock-val--amber">{stockSummary.lowStock}</p>
            </div>
            <div>
              <p className="cs-ph-stock-label">Out of Stock</p>
              <p className="cs-ph-stock-val cs-ph-stock-val--rose">{stockSummary.outOfStock}</p>
            </div>
          </div>

          {categoryData.length === 0 ? (
            <div className="cs-chart-empty cs-chart-empty--sm">
              No category stock data available yet.
            </div>
          ) : (
            <div aria-label="Bar chart of available stock by category" className="cs-chart-wrap-56">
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
        <article className="cs-panel-sm cs-min-w-0">
          <div className="cs-flex-between-start">
            <div>
              <h2 className="cs-card-title-navy">Prescription Order Status</h2>
              <p className="cs-subcopy-xs">Current distribution across fulfillment stages</p>
            </div>
            <Link className="quiet-link cs-pie-legend-row" to="/pharmacy/orders">
              Manage orders <ArrowRight aria-hidden="true" size={14} />
            </Link>
          </div>

          {totalOrdersCount === 0 ? (
            <div className="cs-chart-empty">
              No prescription order status data yet.
            </div>
          ) : (
            <div className="cs-ph-donut-layout">
              <div aria-label="Donut chart of prescription order statuses" className="cs-doctor-donut-chart">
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
              <ul className="cs-ph-donut-legend">
                {orderStatusData.map((item, index) => (
                  <li className="cs-doctor-donut-row" key={item.name}>
                    <span className="cs-doctor-donut-label">
                      <span
                        className="cs-doctor-donut-dot"
                        style={{ background: orderStatusColors[index] }}
                      />
                      {item.name}
                    </span>
                    <strong className="cs-doctor-donut-val">{item.value}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      </section>

      {/* Recent Prescription Orders Table */}
      <article className="cs-panel-sm cs-min-w-0">
        <div className="cs-widget-head">
          <div>
            <h2 className="cs-card-title-navy">Recent Prescription Orders</h2>
            <p className="cs-subcopy-xs">Latest authorized prescription orders assigned to your pharmacy</p>
          </div>
          <Link className="quiet-link cs-lab-report-link" to="/pharmacy/orders">
            View all <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>

        {!dashboard.recentOrders?.length ? (
          <div className="cs-mt-4">
            <EmptyState title="No prescription orders yet" message="Assigned prescription orders will appear here." />
          </div>
        ) : (
          <>
            <div className="cs-ph-table-wrap cs-ph-table-wrap--mt">
              <table className="cs-ph-table cs-ph-table--plain cs-ph-table--orders">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Patient</th>
                    <th>Prescription Date</th>
                    <th>Medicines</th>
                    <th>Status</th>
                    <th className="cs-ph-th-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.recentOrders.map((order) => (
                    <tr key={order._id}>
                      <td className="cs-ph-mono-id">
                        #{String(order._id).slice(-6).toUpperCase()}
                      </td>
                      <td>
                        <p className="cs-card-title-navy">
                          {order.patientId?.firstName} {order.patientId?.lastName}
                        </p>
                        <p className="cs-record-meta">
                          Dr. {order.doctorId?.firstName} {order.doctorId?.lastName}
                        </p>
                      </td>
                      <td className="cs-ph-td-muted">
                        {formatShortDate(order.prescriptionId?.issuedAt || order.createdAt)}
                      </td>
                      <td className="cs-ph-td-muted">
                        <span className="cs-ph-line-clamp-1">
                          {(order.items || []).map((i) => i.prescribedMedicineName).join(', ')}
                        </span>
                      </td>
                      <td>
                        <div className="cs-consent-title-row">
                          <span className={`cs-pill cs-pill--lg ${orderBadgeStyle(order.status)}`}>
                            {orderStatusLabels[order.status] || order.status}
                          </span>
                          {order.priority === 'urgent' && (
                            <span className="cs-pill-urgent-xs">
                              Urgent
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="cs-ph-td-right">
                        <Link
                          className="cs-lab-link-teal"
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

            <div className="cs-ph-mobile-stack">
              {dashboard.recentOrders.map((order) => (
                <article className="cs-ph-mobile-card" key={order._id}>
                  <div className="cs-doctor-mobile-top">
                    <div>
                      <p className="cs-ph-mono-id cs-m-0">
                        #{String(order._id).slice(-6).toUpperCase()}
                      </p>
                      <p className="cs-card-title-navy">
                        {order.patientId?.firstName} {order.patientId?.lastName}
                      </p>
                      <p className="cs-record-meta cs-mt-1">
                        {formatShortDate(order.prescriptionId?.issuedAt || order.createdAt)} · {(order.items || []).length} item(s)
                      </p>
                    </div>
                    <span className={`cs-pill cs-pill--xs ${orderBadgeStyle(order.status)}`}>
                      {orderStatusLabels[order.status] || order.status}
                    </span>
                  </div>
                  <Link
                    className="cs-ph-link-inline"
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
      <section className="cs-split-2">
        <article className="cs-panel-sm cs-min-w-0">
          <div className="cs-widget-head">
            <div>
              <h2 className="cs-card-title-navy">Low Stock Alerts</h2>
              <p className="cs-subcopy-xs">Medicines at or below minimum stock threshold</p>
            </div>
            <Link className="quiet-link cs-pie-legend-row" to="/pharmacy/low-stock">Manage alerts</Link>
          </div>
          {!dashboard.lowStockAlerts?.length ? (
            <div className="cs-mt-4">
              <EmptyState title="Stock levels healthy" message="No medicines are currently below threshold." />
            </div>
          ) : (
            <ul className="cs-divide-list">
              {dashboard.lowStockAlerts.map((item) => (
                <li className="cs-divide-item cs-divide-row-item" key={item._id}>
                  <div className="cs-min-w-0">
                    <p className="cs-doctor-recent-name">{item.medicineId?.brandName}</p>
                    <p className="cs-record-meta">
                      Available: <strong>{item.availableQuantity}</strong> · Min: {item.lowStockThreshold ?? 10}
                    </p>
                  </div>
                  <span
                    className={`cs-pill cs-pill--lg cs-shrink-0 ${
                      item.availableQuantity <= 0 ? 'cs-tone-rose' : 'cs-tone-amber'
                    }`}
                  >
                    {item.availableQuantity <= 0 ? 'Out of stock' : 'Low stock'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="cs-panel-sm cs-min-w-0">
          <div className="cs-widget-head">
            <div>
              <h2 className="cs-card-title-navy">Expiry Alerts</h2>
              <p className="cs-subcopy-xs">Batches expired or approaching expiry within 30 days</p>
            </div>
            <Link className="quiet-link cs-pie-legend-row" to="/pharmacy/batches">Inspect batches</Link>
          </div>
          {!dashboard.expiryAlerts?.length ? (
            <div className="cs-mt-4">
              <EmptyState title="No expiry alerts" message="No batches are expired or expiring within 30 days." />
            </div>
          ) : (
            <ul className="cs-divide-list">
              {dashboard.expiryAlerts.map((batch) => {
                const isExpired = batch.status === 'expired' || new Date(batch.expiryDate).getTime() <= nowMs;
                const daysLeft = Math.ceil((new Date(batch.expiryDate).getTime() - nowMs) / (24 * 60 * 60 * 1000));
                return (
                  <li className="cs-divide-item cs-divide-row-item" key={batch._id}>
                    <div className="cs-min-w-0">
                      <p className="cs-doctor-recent-name">
                        {batch.medicineId?.brandName} · Batch {batch.batchNumber}
                      </p>
                      <p className="cs-record-meta">
                        {batch.quantity} units · Exp: {formatShortDate(batch.expiryDate)}
                      </p>
                    </div>
                    <span
                      className={`cs-pill cs-pill--lg cs-shrink-0 ${
                        isExpired ? 'cs-tone-rose' : 'cs-tone-amber'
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
      <article className="cs-panel-sm">
        <div className="cs-widget-head">
          <div>
            <h2 className="cs-card-title-navy">Recent Pharmacy Activities</h2>
            <p className="cs-subcopy-xs">Recent stock updates, medicine dispensing, and purchase requests</p>
          </div>
          <Link className="quiet-link cs-pie-legend-row" to="/pharmacy/activity">
            Full activity log <ArrowRight aria-hidden="true" size={14} />
          </Link>
        </div>

        {!dashboard.recentActivities?.length && !dashboard.recentDispensing?.length ? (
          <p className="cs-lab-wait-note cs-mt-4">
            Actions you perform across inventory, batches, dispensing, and purchase requests will appear here.
          </p>
        ) : (
          <div className="cs-ph-activity-grid">
            {(dashboard.recentActivities || []).slice(0, 6).map((act) => (
              <div className="cs-ph-activity-tile" key={act._id}>
                <span className="cs-lab-activity-icon">
                  <Activity aria-hidden="true" size={15} />
                </span>
                <div className="cs-min-w-0">
                  <p className="cs-doctor-recent-name cs-caps">
                    {formatActionLabel(act.action)}
                  </p>
                  <p className="cs-record-meta cs-mt-1">
                    {formatDate(act.createdAt)} · {act.resourceType}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>

      {/* Quick Actions Row — Matching Doctor Dashboard */}
      <section aria-label="Quick actions" className="cs-stat-grid-4">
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
            className="cs-quick-action-card"
            key={to}
            to={to}
          >
            <span className="cs-quick-action-icon">
              <Icon aria-hidden="true" size={18} />
            </span>
            <span className="cs-quick-action-body">
              <span className="cs-quick-action-title">{label}</span>
              <span className="cs-quick-action-desc">{description}</span>
            </span>
            <ArrowRight aria-hidden="true" className="cs-quick-action-arrow" size={16} />
          </Link>
        ))}
      </section>
    </div>
  );
}
