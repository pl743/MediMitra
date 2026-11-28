import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, History, Search } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

function formatDate(value) {
  if (!value) return 'Not recorded';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function DispensingHistorySection({ refreshSignal = 0 }) {
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const params = { page, limit: 15 };
    if (search.trim()) params.q = search.trim();
    if (from) params.from = from;
    if (to) params.to = to;

    withAuthRefresh(() => api.get('/pharmacy/dispensing-history', { params }))
      .then(({ data }) => {
        if (!active) return;
        setRecords(data.data.records || []);
        setPagination(data.data.pagination || { page: 1, pages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Dispensing history could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, search, from, to, reloadKey, refreshSignal]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102a43]">Dispensing History</h1>
        <p className="mt-1 text-sm text-slate-600">
          Immutable log of dispensed medicines, FEFO batch numbers, expiry dates, and authorized substitutions.
        </p>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3">
        <label className="text-xs font-semibold text-slate-600">
          Search patient, medicine, or batch
          <div className="relative mt-1.5">
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              className="form-control pl-9"
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search dispensing logs..."
              type="search"
              value={search}
            />
          </div>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          From date
          <input className="form-control mt-1.5" onChange={(e) => { setPage(1); setFrom(e.target.value); }} type="date" value={from} />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          To date
          <input className="form-control mt-1.5" onChange={(e) => { setPage(1); setTo(e.target.value); }} type="date" value={to} />
        </label>
      </div>

      {loading && <SkeletonList count={4} />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
      )}
      {!loading && !error && records.length === 0 && (
        <EmptyState title="No dispensing records found" message="Dispensed prescription orders will be permanently recorded here." />
      )}

      {!loading && !error && records.length > 0 && (
        <div className="space-y-4">
          {records.map((rec) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={rec._id}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
                    <History aria-hidden="true" size={18} />
                  </span>
                  <div>
                    <h2 className="font-bold text-[#102a43]">
                      Patient: {rec.patientId?.firstName} {rec.patientId?.lastName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Prescriber: Dr. {rec.doctorId?.firstName} {rec.doctorId?.lastName} · Dispensed by: {rec.dispensedBy?.firstName} {rec.dispensedBy?.lastName}
                    </p>
                  </div>
                </div>
                <time className="text-xs font-medium text-slate-500">{formatDate(rec.dispensedAt)}</time>
              </div>
              <ul className="mt-3 space-y-2">
                {(rec.items || []).map((item, idx) => (
                  <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs" key={idx}>
                    <div>
                      <p className="font-semibold text-slate-800">
                        {item.medicineId?.brandName || item.prescribedMedicineName} · {item.dispensedQuantity} unit(s)
                      </p>
                      <p className="text-slate-500">
                        Batch: <span className="font-mono font-semibold">{item.batchNumber}</span> · Exp {new Date(item.expiryDate).toLocaleDateString()}
                      </p>
                      {item.isSubstitution && (
                        <p className="mt-1 font-medium text-amber-900">
                          Authorized substitution for "{item.prescribedMedicineName}" — Note: {item.prescriberAuthorizationNote}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {rec.notes && <p className="mt-3 text-xs text-slate-600">Notes: {rec.notes}</p>}
            </article>
          ))}
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Dispensing history pagination" className="flex items-center justify-between border-t border-slate-200 pt-4">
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
