import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, MapPin, Pill, X } from 'lucide-react';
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

function ReservationOffer({ medicine, offer, user, onOpenReserve }) {
  const isStale = offer.isStale || offer.stockStatus === 'confirmation_needed';
  const hasStock = offer.availableQuantity > 0;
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
        <p className="cs-offer-price">₹{offer.price}</p>
      </div>
      {!hasStock ? (
        <p className="cs-offer-stock">
          Currently out of stock
          {offer.confirmedAt && ` · last confirmed ${formattedDate(offer.confirmedAt)}`}
        </p>
      ) : isStale ? (
        <p className="cs-offer-stock cs-offer-stock--stale">
          {offer.availableQuantity} in stock · Stock needs pharmacy confirmation (last confirmed {formattedDate(offer.confirmedAt)}).
        </p>
      ) : (
        <p className="cs-offer-stock cs-offer-stock--ok">
          {offer.availableQuantity} available
          {offer.confirmedAt && ` · confirmed ${formattedDate(offer.confirmedAt)}`}
        </p>
      )}
      {hasStock && (
        user?.role === 'patient' ? (
          <div className="cs-offer-form">
            <button
              className="btn-primary cs-btn-sm"
              onClick={() => onOpenReserve(medicine, offer)}
              type="button"
            >
              Reserve Medicine
            </button>
          </div>
        ) : user ? (
          <p className="cs-offer-note">Reservations are available to patient accounts.</p>
        ) : (
          <p className="cs-offer-signin"><Link className="quiet-link" to="/login">Sign in</Link> with a patient account to reserve medicine.</p>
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
  const [reservationSuccess, setReservationSuccess] = useState(null);
  const [reserveModal, setReserveModal] = useState(null);
  const [reserveQuantity, setReserveQuantity] = useState('1');
  const [reserveNotes, setReserveNotes] = useState('');
  const [modalError, setModalError] = useState('');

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

  function openReserveModal(medicine, offer) {
    setReservationError('');
    setReservationSuccess(null);
    setModalError('');
    setReserveQuantity('1');
    setReserveNotes('');
    setReserveModal({ medicine, offer });
  }

  function closeReserveModal() {
    if (reservingId) return;
    setReserveModal(null);
    setModalError('');
  }

  async function submitReservationModal(event) {
    event.preventDefault();
    if (!reserveModal) return;
    const { medicine, offer } = reserveModal;
    const qty = Number(reserveQuantity);

    if (!Number.isInteger(qty) || qty < 1) {
      setModalError('Please enter a valid quantity of at least 1.');
      return;
    }
    if (qty > offer.availableQuantity) {
      setModalError(`Insufficient stock: only ${offer.availableQuantity} unit(s) currently available at ${offer.pharmacyId?.name || 'this pharmacy'}.`);
      return;
    }

    setModalError('');
    setReservationError('');
    setReservationSuccess(null);
    setReservingId(offer._id);
    try {
      const payload = {
        inventoryId: offer._id,
        quantity: qty,
        ...(reserveNotes.trim() ? { patientNotes: reserveNotes.trim() } : {}),
      };
      const { data } = await withAuthRefresh(() => api.post('/reservations', payload));
      const created = data.data.reservation;
      setReservationSuccess({
        id: created._id,
        status: created.status,
        quantity: created.quantity,
        expiresAt: created.expiresAt,
        medicineName: medicine.brandName,
        pharmacyName: offer.pharmacyId?.name || 'Pharmacy',
      });
      setReserveModal(null);
      setReloadKey((value) => value + 1);
    } catch (error) {
      if (error.response?.status === 401) {
        setUser(null);
        navigate('/login', { state: { from: location }, replace: true });
        return;
      }
      const msg = getApiErrorMessage(error, 'We could not submit this reservation. Refresh stock and try again.');
      setModalError(msg);
      setReservationError(msg);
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
        {reservationSuccess && (
          <div className="cs-alert-success cs-alert-success--flush" role="status">
            <CheckCircle2 aria-hidden="true" size={16} style={{ verticalAlign: 'text-bottom', marginRight: '0.375rem' }} />
            <strong>Reservation submitted!</strong> {reservationSuccess.quantity} unit(s) of{' '}
            <strong>{reservationSuccess.medicineName}</strong> at <strong>{reservationSuccess.pharmacyName}</strong>.{' '}
            Status: <span className="cs-caps cs-fw-semibold">{reservationSuccess.status}</span> (pending pharmacy confirmation, expires {formattedDate(reservationSuccess.expiresAt)}).{' '}
            <Link className="quiet-link cs-inline-link" to="/reservations/my">View my reservations</Link>
          </div>
        )}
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
                            medicine={medicine}
                            offer={offer}
                            user={user}
                            onOpenReserve={openReserveModal}
                          />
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

      {reserveModal && (
        <div
          aria-labelledby="reserve-medicine-title"
          aria-modal="true"
          className="cs-modal-overlay cs-modal-overlay--dark"
          role="dialog"
        >
          <div className="cs-modal-card">
            <div className="cs-modal-head">
              <div>
                <h2 className="cs-section-heading-navy" id="reserve-medicine-title">
                  Reserve Medicine
                </h2>
                <p className="cs-page-desc">
                  Hold stock at the selected pharmacy. Pharmacy confirmation is required before pickup.
                </p>
              </div>
              <button
                aria-label="Close reservation modal"
                className="cs-modal-close"
                disabled={Boolean(reservingId)}
                onClick={closeReserveModal}
                type="button"
              >
                <X size={18} />
              </button>
            </div>

            <dl className="cs-modal-dl">
              <div className="cs-modal-dl-row">
                <dt>Medicine</dt>
                <dd className="cs-modal-dd-strong">
                  {reserveModal.medicine.brandName}
                  {reserveModal.medicine.strength ? ` (${reserveModal.medicine.strength})` : ''}
                </dd>
              </div>
              <div className="cs-modal-dl-row">
                <dt>Selected Pharmacy</dt>
                <dd>{reserveModal.offer.pharmacyId?.name || 'Pharmacy'}</dd>
              </div>
              <div className="cs-modal-dl-row">
                <dt>Available Stock</dt>
                <dd>{reserveModal.offer.availableQuantity} unit(s)</dd>
              </div>
              <div className="cs-modal-dl-row">
                <dt>Unit Price</dt>
                <dd>₹{reserveModal.offer.price}</dd>
              </div>
            </dl>

            {(reserveModal.offer.isStale || reserveModal.offer.stockStatus === 'confirmation_needed') && (
              <p className="cs-alert-warn cs-mt-4" role="status">
                Stock was last confirmed over 24 hours ago. Your reservation will be submitted as pending until the pharmacy confirms availability.
              </p>
            )}

            <form className="cs-stack-sm cs-mt-4" onSubmit={submitReservationModal}>
              {modalError && (
                <p className="cs-alert-error cs-alert-error--flush" role="alert">
                  {modalError}
                </p>
              )}
              <label className="cs-dir-label" htmlFor="reserve-qty-input">
                Quantity to reserve
                <input
                  className="form-control cs-dir-control"
                  disabled={Boolean(reservingId)}
                  id="reserve-qty-input"
                  max={Math.min(reserveModal.offer.availableQuantity, 1000)}
                  min="1"
                  onChange={(event) => {
                    setReserveQuantity(event.target.value);
                    if (modalError) setModalError('');
                  }}
                  required
                  type="number"
                  value={reserveQuantity}
                />
              </label>
              <label className="cs-dir-label" htmlFor="reserve-notes-input">
                Notes for pharmacy (optional)
                <textarea
                  className="form-control cs-dir-control"
                  disabled={Boolean(reservingId)}
                  id="reserve-notes-input"
                  maxLength={300}
                  onChange={(event) => setReserveNotes(event.target.value)}
                  placeholder="Optional pickup time or note (max 300 characters)"
                  rows={2}
                  value={reserveNotes}
                />
              </label>
              <div className="cs-modal-footer">
                <button
                  className="btn-secondary cs-btn-pad"
                  disabled={Boolean(reservingId)}
                  onClick={closeReserveModal}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="btn-primary cs-btn-pad"
                  disabled={Boolean(reservingId)}
                  type="submit"
                >
                  {reservingId ? 'Submitting…' : 'Confirm Reservation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
