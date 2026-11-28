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
    <div className="cs-page-stack">
      <div className="cs-flex-between-center">
        <div>
          <h1 className="cs-portal-h1">Low Stock Alerts</h1>
          <p className="cs-copy-slate">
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
        <div className="cs-doctor-form-grid-2">
          {alerts.map((item) => (
            <article className="cs-ph-alert-card" key={item._id}>
              <div className="cs-rx-top-left">
                <span className={`cs-stat-tile cs-stat-tile--sm cs-shrink-0 ${
                  item.availableQuantity <= 0 ? 'cs-tone-rose-700' : 'cs-tone-amber'
                }`}>
                  <AlertTriangle aria-hidden="true" size={18} />
                </span>
                <div>
                  <h2 className="cs-card-title-navy">{item.medicineId?.brandName}</h2>
                  <p className="cs-lab-test-meta cs-m-0">
                    {item.medicineId?.genericName} · {item.medicineId?.strength} · {item.medicineId?.form}
                  </p>
                  <p className="cs-record-diag">
                    Available: <strong>{item.availableQuantity}</strong> · Minimum level: {item.lowStockThreshold}
                  </p>
                </div>
              </div>
              <div className="cs-ph-alert-end">
                <span className={`cs-pill cs-pill--lg ${
                  item.availableQuantity <= 0 ? 'cs-tone-rose' : 'cs-tone-amber'
                }`}>
                  {item.availableQuantity <= 0 ? 'Out of stock' : 'Low stock'}
                </span>
                <Link className="quiet-link cs-pie-legend-row" to="/pharmacy/batches">Add batch</Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
