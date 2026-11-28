import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, MapPin, Pill } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader, SearchBox } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const forms = ['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'];

function formattedDate(value) {
  if (!value) return 'Unknown';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function ReservationOffer({ offer, user, onReserve, isSubmitting }) {
  const [quantity, setQuantity] = useState(1);
  const isStale = offer.isStale || offer.stockStatus === 'confirmation_needed';
  const available = !isStale && offer.availableQuantity > 0;
  const pharmacy = offer.pharmacyId;

  return (
    <div className="cs-offer-card">
      <div className="cs-offer-head">
        <div>
          <h4 className="cs-offer-pharmacy">{pharmacy?.name || 'Pharmacy'}</h4>
          {pharmacy?.address && (
            <p className="cs-offer-city">
              <MapPin aria-hidden="true" className="cs-meta-icon" size={13} />
              {[pharmacy.address.city, pharmacy.address.state].filter(Boolean).join(', ')}
            </p>
          )}
        </div>
        <p className="cs-offer-price">{offer.price}</p>
      </div>
      {isStale ? (
        <p className="cs-offer-stock cs-offer-stock--stale">
          Stock needs pharmacy confirmation. Last confirmed {formattedDate(offer.confirmedAt)}.
        </p>
      ) : (
        <p className={`cs-offer-stock${available ? ' cs-offer-stock--ok' : ''}`}>
          {available ? `${offer.availableQuantity} available` : 'Currently out of stock'}
          {offer.confirmedAt && ` · confirmed ${formattedDate(offer.confirmedAt)}`}
        </p>
      )}
      {available && (
        user?.role === 'patient' ? (
          <form
            className="cs-offer-form"
            onSubmit={(event) => {
              event.preventDefault();
              onReserve(offer._id, quantity);
            }}
          >
            <label className="cs-offer-qty-label">
              Quantity
              <input
                className="form-control cs-offer-qty-input"
                disabled={isSubmitting}
                max={Math.min(offer.availableQuantity, 1000)}
                min="1"
                onChange={(event) => setQuantity(Number(event.target.value))}
                required
                type="number"
                value={quantity}
              />
            </label>
            <button className="btn-primary cs-btn-sm" disabled={isSubmitting || !quantity || quantity > offer.availableQuantity} type="submit">
              {isSubmitting ? 'Submitting…' : 'Request reservation'}
            </button>
          </form>
        ) : user ? (
          <p className="cs-offer-note">Reservations are available to patient accounts.</p>
        ) : (
          <p className="cs-offer-signin"><Link className="quiet-link" to="/login">Sign in</Link> with a patient account to request a reservation.</p>
        )
      )}
    </div>
  );
}

export function MedicinesPage() {
  const { user, setUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [medicines, setMedicines] = useState(null);
  const [offersResult, setOffersResult] = useState(null);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [category, setCategory] = useState('');
  const [appliedCategory, setAppliedCategory] = useState('');
  const [strength, setStrength] = useState('');
  const [appliedStrength, setAppliedStrength] = useState('');
  const [form, setForm] = useState('');
  const [appliedForm, setAppliedForm] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [reservationError, setReservationError] = useState('');
  const [reservingId, setReservingId] = useState('');
  const [reservationSuccess, setReservationSuccess] = useState('');

  const catalogKey = `${appliedQuery}:${appliedCategory}:${appliedStrength}:${appliedForm}:${page}:${reloadKey}`;
  const catalogLoading = medicines?.key !== catalogKey;
  const medicineList = catalogLoading ? [] : medicines.items;
  const catalogError = catalogLoading ? '' : medicines.error;
  const medicineIds = medicineList.map((medicine) => medicine._id).join(',');
  const offerKey = catalogLoading ? '' : `${catalogKey}:${medicineIds}`;
  const offersLoading = !offerKey || offersResult?.key !== offerKey;
  const offers = offersLoading ? [] : offersResult.items;
  const offersError = offersLoading ? '' : offersResult.error;

  useEffect(() => {
    let active = true;
    api.get('/medicines/search', {
      params: {
        q: appliedQuery || undefined,
        category: appliedCategory || undefined,
        strength: appliedStrength || undefined,
        form: appliedForm || undefined,
        page,
        limit: 12,
      },
    })
      .then(({ data }) => {
        if (active) setMedicines({
          key: catalogKey,
          items: data.data.medicines,
          pagination: data.data.pagination,
          error: '',
        });
      })
      .catch((error) => {
        if (active) setMedicines({
          key: catalogKey,
          items: [],
          pagination: null,
          error: getApiErrorMessage(error, 'The medicine catalog could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [appliedQuery, appliedCategory, appliedStrength, appliedForm, page, reloadKey, catalogKey]);

  useEffect(() => {
    if (!offerKey || !medicineIds) return undefined;
    let active = true;
    api.get('/inventory/search', {
      params: { medicineIds, sort: 'price_asc', page: 1, limit: 100 },
    })
      .then(({ data }) => {
        if (active) setOffersResult({ key: offerKey, items: data.data.items, error: '' });
      })
      .catch((error) => {
        if (active) setOffersResult({
          key: offerKey,
          items: [],
          error: getApiErrorMessage(error, 'Pharmacy stock information could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [offerKey, medicineIds]);

  function submitSearch(event) {
    event.preventDefault();
    setPage(1);
    setAppliedQuery(query.trim());
    setAppliedCategory(category.trim());
    setAppliedStrength(strength.trim());
    setAppliedForm(form);
  }

  async function reserveStock(inventoryId, quantity) {
    setReservationError('');
    setReservationSuccess('');
    setReservingId(inventoryId);
    try {
      const { data } = await withAuthRefresh(() => api.post('/reservations', { inventoryId, quantity }));
      setReservationSuccess(`Reservation request submitted. Status: ${data.data.reservation.status}. Pharmacy confirmation is required.`);
      setReloadKey((value) => value + 1);
    } catch (error) {
      if (error.response?.status === 401) {
        setUser(null);
        navigate('/login', { state: { from: location }, replace: true });
        return;
      }
      setReservationError(getApiErrorMessage(error, 'We could not submit this reservation. Refresh stock and try again.'));
      setReloadKey((value) => value + 1);
    } finally {
      setReservingId('');
    }
  }

  return (
    <div className="container-page">
      <SearchPageHeader
        description="Compare catalog medicines with pharmacy-reported stock. Stale stock must be reconfirmed before it can be reserved."
        eyebrow="Medicine catalog"
        icon={Pill}
        title="Search medicines"
      />
      {user?.role === 'patient' && (
        <Link className="btn-secondary cs-mb-btn" to="/reservations/my">My reservations <ArrowRight aria-hidden="true" size={15} /></Link>
      )}
      <section aria-label="Search medicines" className="card-shadow cs-filter-panel">
        <div className="cs-filter-grid-4">
          <div className="cs-filter-span-full">
            <SearchBox
              buttonLabel="Search medicines"
              label="Search by brand, generic name, or manufacturer"
              onChange={(event) => setQuery(event.target.value)}
              onSubmit={submitSearch}
              placeholder="Brand, generic name, or manufacturer"
              value={query}
            />
          </div>
          <label className="cs-dir-label" htmlFor="medicine-category">
            Category
            <input className="form-control cs-dir-control" id="medicine-category" onChange={(event) => setCategory(event.target.value)} value={category} />
          </label>
          <label className="cs-dir-label" htmlFor="medicine-strength">
            Strength
            <input className="form-control cs-dir-control" id="medicine-strength" onChange={(event) => setStrength(event.target.value)} placeholder="e.g. 500 mg" value={strength} />
          </label>
          <label className="cs-dir-label" htmlFor="medicine-form">
            Dosage form
            <select className="form-control cs-dir-control cs-dir-select" id="medicine-form" onChange={(event) => setForm(event.target.value)} value={form}>
              <option value="">All forms</option>
              {forms.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <div className="cs-filter-btn-end">
            <button className="btn-secondary cs-btn-lg-neutral" onClick={() => {
              setQuery('');
              setCategory('');
              setStrength('');
              setForm('');
              setAppliedQuery('');
              setAppliedCategory('');
              setAppliedStrength('');
              setAppliedForm('');
              setPage(1);
            }} type="button">Clear filters</button>
          </div>
        </div>
      </section>

      <div className="cs-results-stack">
        {reservationError && <p className="cs-alert-error cs-alert-error--flush" role="alert">{reservationError}</p>}
        {reservationSuccess && <p className="cs-alert-success cs-alert-success--flush" role="status">{reservationSuccess} <Link className="quiet-link cs-inline-link" to="/reservations/my">View reservations</Link></p>}
        {catalogLoading ? (
          <LoadingState label="Searching medicine catalog" />
        ) : catalogError ? (
          <ErrorState message={catalogError} onRetry={() => setReloadKey((value) => value + 1)} />
        ) : medicineList.length === 0 ? (
          <EmptyState title="No medicines found" message="Try another name, category, strength, or dosage form." />
        ) : (
          <>
            <p aria-live="polite" className="cs-results-count--plain">
              Showing {(page - 1) * medicines.pagination.limit + 1}–{Math.min(page * medicines.pagination.limit, medicines.pagination.total)} of {medicines.pagination.total} catalog medicines
            </p>
            {offersError && <p className="cs-alert-warn" role="status">{offersError} Availability requires confirmation.</p>}
            <div className="cs-cards-grid-2">
              {medicineList.map((medicine) => {
                const medicineOffers = offers.filter((offer) => offer.medicineId?._id === medicine._id);
                return (
                  <article className="cs-dir-card" key={medicine._id}>
                    <div className="cs-card-head--between">
                      <div>
                        <h2 className="cs-card-title--wrap">{medicine.brandName}</h2>
                        <p className="cs-card-subtitle--caps">{medicine.genericName}</p>
                      </div>
                      {medicine.requiresPrescription && <span className="cs-badge-amber">Prescription required</span>}
                    </div>
                    <div className="cs-pill-row">
                      {medicine.strength && <span className="cs-badge-slate">{medicine.strength}</span>}
                      {medicine.form && <span className="cs-badge-slate cs-badge-slate--caps">{medicine.form}</span>}
                      {medicine.manufacturer && <span className="cs-badge-slate">{medicine.manufacturer}</span>}
                    </div>
                    <p className="cs-med-disclaimer">Catalog details do not indicate medical suitability. Follow a qualified clinician’s advice.</p>
                    <div className="cs-med-listings">
                      <h3 className="cs-med-listings-title">Pharmacy listings</h3>
                      {offersLoading ? (
                        <p className="cs-results-count--plain">Loading stock information…</p>
                      ) : offersError ? (
                        <p className="cs-offer-stock--stale cs-results-count--plain">Stock status needs pharmacy confirmation.</p>
                      ) : medicineOffers.length === 0 ? (
                        <p className="cs-results-count--plain">No active pharmacy listing found; availability needs confirmation.</p>
                      ) : medicineOffers.map((offer) => (
                        <div className="cs-med-offer-wrap" key={offer._id}>
                          <ReservationOffer
                            offer={offer}
                            user={user}
                            onReserve={reserveStock}
                            isSubmitting={Boolean(reservingId)}
                          />
                          {reservingId === offer._id && <span className="cs-med-offer-overlay" role="status">Submitting reservation…</span>}
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
            {medicines.pagination.pages > 1 && (
              <nav aria-label="Medicine catalog pages" className="cs-pagination cs-pagination--flush">
                <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button"><ArrowLeft aria-hidden="true" size={16} /> Previous</button>
                <p aria-live="polite" className="cs-pagination-label">Page {page} of {medicines.pagination.pages}</p>
                <button className="btn-secondary" disabled={page >= medicines.pagination.pages} onClick={() => setPage((value) => value + 1)} type="button">Next <ArrowRight aria-hidden="true" size={16} /></button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
