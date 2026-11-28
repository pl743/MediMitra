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
    <div className="cs-page-stack">
      <div>
        <h1 className="cs-portal-h1">Dispensing History</h1>
        <p className="cs-copy-slate">
          Immutable log of dispensed medicines, FEFO batch numbers, expiry dates, and authorized substitutions.
        </p>
      </div>

      <div className="cs-filter-card-grid-3">
        <label className="cs-filter-label">
          Search patient, medicine, or batch
          <div className="cs-search-icon-wrap cs-form-control-mt">
            <Search aria-hidden="true" className="cs-search-icon-svg" size={15} />
            <input
              className="form-control cs-input-search-sm"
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
        <label className="cs-filter-label">
          From date
          <input className="form-control cs-form-control-mt" onChange={(e) => { setPage(1); setFrom(e.target.value); }} type="date" value={from} />
        </label>
        <label className="cs-filter-label">
          To date
          <input className="form-control cs-form-control-mt" onChange={(e) => { setPage(1); setTo(e.target.value); }} type="date" value={to} />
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
        <div className="cs-stack-md">
          {records.map((rec) => (
            <article className="cs-panel-sm" key={rec._id}>
              <div className="cs-ph-modal-head cs-ph-modal-head--tight cs-ph-modal-head--start">
                <div className="cs-rx-top-left">
                  <span className="cs-consent-icon">
                    <History aria-hidden="true" size={18} />
                  </span>
                  <div>
                    <h2 className="cs-card-title-navy">
                      Patient: {rec.patientId?.firstName} {rec.patientId?.lastName}
                    </h2>
                    <p className="cs-record-meta">
                      Prescriber: Dr. {rec.doctorId?.firstName} {rec.doctorId?.lastName} · Dispensed by: {rec.dispensedBy?.firstName} {rec.dispensedBy?.lastName}
                    </p>
                  </div>
                </div>
                <time className="cs-portal-pagination-label">{formatDate(rec.dispensedAt)}</time>
              </div>
              <ul className="cs-ph-dispense-log-items">
                {(rec.items || []).map((item, idx) => (
                  <li className="cs-ph-dispense-log-item" key={idx}>
                    <div>
                      <p className="cs-ph-dd-bold">
                        {item.medicineId?.brandName || item.prescribedMedicineName} · {item.dispensedQuantity} unit(s)
                      </p>
                      <p className="cs-record-meta">
                        Batch: <span className="cs-ph-mono-id">{item.batchNumber}</span> · Exp {new Date(item.expiryDate).toLocaleDateString()}
                      </p>
                      {item.isSubstitution && (
                        <p className="cs-ph-sub-warn">
                          Authorized substitution for "{item.prescribedMedicineName}" — Note: {item.prescriberAuthorizationNote}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {rec.notes && <p className="cs-ph-meta-detail cs-mt-3">Notes: {rec.notes}</p>}
            </article>
          ))}
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Dispensing history pagination" className="cs-border-pagination">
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
