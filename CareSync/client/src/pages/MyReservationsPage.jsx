import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Clock3, PackageCheck, Pill } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function formatDate(value) {
  if (!value) return 'Unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function reservationStatusStyle(status) {
  if (status === 'confirmed') return 'cs-tone-blue';
  if (status === 'fulfilled') return 'cs-tone-emerald';
  if (['rejected', 'cancelled', 'expired'].includes(status)) return 'cs-tone-slate-dark';
  return 'cs-tone-amber-deep';
}

export function MyReservationsPage() {
  const { setUser } = useAuth();
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [savingId, setSavingId] = useState('');
  const [actionError, setActionError] = useState('');
  const requestKey = `${page}:${reloadKey}`;
  const loading = result?.key !== requestKey;
  const reservations = loading ? [] : result.reservations;
  const error = loading ? '' : result.error;
  const pagination = loading ? null : result.pagination;
  const totalPages = pagination ? Math.ceil(pagination.total / pagination.limit) : 0;

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/reservations/my', { params: { page, limit: 10 } }))
      .then(({ data }) => {
        if (active) setResult({
          key: requestKey,
          reservations: data.data.reservations,
          pagination: data.data.pagination,
          error: '',
        });
      })
      .catch((error) => {
        if (active) {
          if (error.response?.status === 401) setUser(null);
          setResult({
            key: requestKey,
            reservations: [],
            pagination: null,
            error: getApiErrorMessage(error, 'Your reservations could not be loaded.'),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [page, reloadKey, requestKey, setUser]);

  async function cancelReservation(reservation) {
    if (reservation.status !== 'pending' || savingId) return;
    if (!window.confirm('Cancel this pending reservation? The held quantity will be released.')) return;
    setSavingId(reservation._id);
    setActionError('');
    try {
      await withAuthRefresh(() => api.patch(`/reservations/${reservation._id}/cancel`, {}));
      setReloadKey((value) => value + 1);
    } catch (error) {
      if (error.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(error, 'Reservation cancellation failed. Refresh and check its current status.'));
    } finally {
      setSavingId('');
    }
  }

  return (
    <div className="container-page">
      <SearchPageHeader
        description="Review pharmacy reservation requests and their current status. Reservations do not represent a prescription or medical recommendation."
        eyebrow="Your pharmacy requests"
        icon={PackageCheck}
        title="My reservations"
      />
      <div className="cs-top-action-row">
        <Link className="btn-primary cs-btn-xs-pad" to="/medicines">
          <Pill aria-hidden="true" size={14} /> Search &amp; Reserve Medicines
        </Link>
      </div>
      {actionError && <p className="cs-error-inline cs-mb-4" role="alert">{actionError}</p>}
      {loading && (
        <LoadingState label="Loading your reservations" />
      )}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      )}
      {!loading && !error && reservations.length === 0 && (
        <EmptyState title="No reservations yet" message="A successful stock reservation request will appear here." />
      )}
      {!loading && !error && reservations.length > 0 && (
        <div className="cs-stack-md">
          {reservations.map((reservation) => (
            <article className="cs-timeline-item" key={reservation._id}>
              <div className="cs-list-item-row">
                <div>
                  <h2 className="cs-card-title--wrap">{reservation.medicineId?.brandName || reservation.medicineId?.genericName || 'Medicine'}</h2>
                  <p className="cs-card-text--tight">
                    {reservation.medicineId?.genericName} {reservation.medicineId?.strength} · {reservation.pharmacyId?.name || 'Pharmacy'}
                  </p>
                </div>
                <span className={`cs-pill cs-pill--lg cs-pill--bold ${reservationStatusStyle(reservation.status)}`}>
                  {reservation.status}
                </span>
              </div>
              <dl className="cs-reservation-dl">
                <div><dt>Quantity</dt><dd>{reservation.quantity}</dd></div>
                {typeof reservation.priceAtReservation === 'number' && <div><dt>Price at request</dt><dd>{reservation.priceAtReservation}</dd></div>}
                <div><dt className="cs-dt-inline"><Clock3 aria-hidden="true" size={13} /> Expires</dt><dd>{formatDate(reservation.expiresAt)}</dd></div>
                <div><dt>Requested</dt><dd>{formatDate(reservation.createdAt)}</dd></div>
              </dl>
              {reservation.patientNotes && <p className="cs-card-text">Note: {reservation.patientNotes}</p>}
              {reservation.rejectionReason && <p className="cs-card-provider">Pharmacy response: {reservation.rejectionReason}</p>}
              {reservation.status === 'pending' && (
                <div className="cs-card-footer-line">
                  <button className="btn-secondary cs-btn-danger-outline--soft" disabled={Boolean(savingId)} onClick={() => cancelReservation(reservation)} type="button">
                    {savingId === reservation._id ? 'Cancelling…' : 'Cancel reservation'}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {!loading && !error && pagination?.total > 0 && totalPages > 1 && (
        <nav aria-label="Reservation history pages" className="cs-pagination">
          <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button"><ArrowLeft aria-hidden="true" size={16} /> Previous</button>
          <p aria-live="polite" className="cs-pagination-label">Page {pagination.page} of {totalPages}</p>
          <button className="btn-secondary" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} type="button">Next <ArrowRight aria-hidden="true" size={16} /></button>
        </nav>
      )}
    </div>
  );
}
