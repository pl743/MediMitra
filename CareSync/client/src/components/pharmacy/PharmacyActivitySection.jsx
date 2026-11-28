import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

export function PharmacyActivitySection({ refreshSignal = 0 }) {
  const [activity, setActivity] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/pharmacy/activity', { params: { page, limit: 20 } }))
      .then(({ data }) => {
        if (!active) return;
        setActivity(data.data.activity || []);
        setPagination(data.data.pagination || { page: 1, pages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Pharmacy activity logs could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, reloadKey, refreshSignal]);

  return (
    <div className="cs-page-stack">
      <div className="cs-flex-between-center">
        <div>
          <h1 className="cs-portal-h1">Activity History</h1>
          <p className="cs-copy-slate">
            Immutable, read-only audit trail of your pharmacy inventory, batch, dispensing, and prescription actions.
          </p>
        </div>
        <span className="cs-pill-chip cs-tone-slate">
          <Lock aria-hidden="true" size={13} /> Read-only audit log
        </span>
      </div>

      {loading && <SkeletonList count={5} />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
      )}
      {!loading && !error && activity.length === 0 && (
        <EmptyState title="No activity recorded yet" message="Actions performed in the pharmacy portal will appear here automatically." />
      )}

      {!loading && !error && activity.length > 0 && (
        <ol className="cs-lab-history-list">
          {activity.map((item) => (
            <li className="cs-ph-activity-row" key={item._id}>
              <span className="cs-consent-icon">
                <Activity aria-hidden="true" size={18} />
              </span>
              <div className="cs-min-w-0 cs-flex-1">
                <p className="cs-ph-text-sm-bold-caps">
                  {item.action.replaceAll('.', ' · ').replaceAll('_', ' ')}
                </p>
                <p className="cs-record-meta cs-mt-1">
                  {new Date(item.createdAt).toLocaleString()} · {item.resourceType}
                  {item.resourceId ? ` · ${String(item.resourceId).slice(-8)}` : ''}
                </p>
                {item.metadata && Object.keys(item.metadata).length > 0 && (
                  <p className="cs-ph-meta-detail">
                    {Object.entries(item.metadata)
                      .filter(([, val]) => val !== undefined && val !== null)
                      .map(([k, val]) => `${k}: ${val}`)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Activity pagination" className="cs-border-pagination">
          <button className="btn-secondary cs-btn-xs-pad" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="cs-pagination-copy">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary cs-btn-xs-pad" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}
    </div>
  );
}
