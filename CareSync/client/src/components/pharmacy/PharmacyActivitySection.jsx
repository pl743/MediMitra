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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Activity History</h1>
          <p className="mt-1 text-sm text-slate-600">
            Immutable, read-only audit trail of your pharmacy inventory, batch, dispensing, and prescription actions.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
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
        <ol className="space-y-3">
          {activity.map((item) => (
            <li className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" key={item._id}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
                <Activity aria-hidden="true" size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold capitalize text-[#102a43]">
                  {item.action.replaceAll('.', ' · ').replaceAll('_', ' ')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {new Date(item.createdAt).toLocaleString()} · {item.resourceType}
                  {item.resourceId ? ` · ${String(item.resourceId).slice(-8)}` : ''}
                </p>
                {item.metadata && Object.keys(item.metadata).length > 0 && (
                  <p className="mt-1.5 text-xs text-slate-600">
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
        <nav aria-label="Activity pagination" className="flex items-center justify-between border-t border-slate-200 pt-4">
          <button className="btn-secondary px-4 py-2" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary px-4 py-2" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}
    </div>
  );
}
