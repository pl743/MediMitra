import { useEffect, useState } from 'react';
import { AlertTriangle, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

export function LowStockAlertsSection({ refreshSignal = 0 }) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/pharmacy/alerts/low-stock', { params: { page: 1, limit: 50 } }))
      .then(({ data }) => {
        if (active) {
          setAlerts(data.data.alerts || []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Low stock alerts could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey, refreshSignal]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Low Stock Alerts</h1>
          <p className="mt-1 text-sm text-slate-600">
            Medicines currently at or below their configured minimum stock level.
          </p>
        </div>
        <Link className="btn-primary" to="/pharmacy/purchase-requests">
          <ShoppingCart aria-hidden="true" size={16} /> Create Purchase Request
        </Link>
      </div>

      {loading && <SkeletonList count={4} />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
      )}
      {!loading && !error && alerts.length === 0 && (
        <EmptyState title="All stock levels healthy" message="No medicines are currently below their minimum stock level." />
      )}

      {!loading && !error && alerts.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {alerts.map((item) => (
            <article className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={item._id}>
              <div className="flex items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                  item.availableQuantity <= 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                }`}>
                  <AlertTriangle aria-hidden="true" size={18} />
                </span>
                <div>
                  <h2 className="font-bold text-[#102a43]">{item.medicineId?.brandName}</h2>
                  <p className="text-xs capitalize text-slate-500">
                    {item.medicineId?.genericName} · {item.medicineId?.strength} · {item.medicineId?.form}
                  </p>
                  <p className="mt-2 text-sm text-slate-700">
                    Available: <strong>{item.availableQuantity}</strong> · Minimum level: {item.lowStockThreshold}
                  </p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  item.availableQuantity <= 0 ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800'
                }`}>
                  {item.availableQuantity <= 0 ? 'Out of stock' : 'Low stock'}
                </span>
                <Link className="quiet-link text-xs" to="/pharmacy/batches">Add batch</Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
