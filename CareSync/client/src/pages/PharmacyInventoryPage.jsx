import { useEffect, useState } from 'react';
import { AlertTriangle, History, PackageCheck, Plus, RefreshCw } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function stockStatus(item) {
  if (item.isStale) return { text: 'Needs confirmation', style: 'cs-tone-amber-900' };
  if (item.availableQuantity <= 0) return { text: 'Out of stock', style: 'cs-tone-slate-700' };
  if (Number.isFinite(item.lowStockThreshold) && item.availableQuantity <= item.lowStockThreshold) {
    return { text: 'Low stock', style: 'cs-tone-orange' };
  }
  return { text: 'In stock', style: 'cs-tone-emerald' };
}

export function PharmacyInventoryPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [pharmacies, setPharmacies] = useState([]);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState('');
  const [pharmacyError, setPharmacyError] = useState('');
  const [inventoryResult, setInventoryResult] = useState(null);
  const [medicineResult, setMedicineResult] = useState(null);
  const [reservationResult, setReservationResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [inventoryQuery, setInventoryQuery] = useState('');
  const [appliedInventoryQuery, setAppliedInventoryQuery] = useState('');
  const [savingId, setSavingId] = useState('');
  const [historyInventoryId, setHistoryInventoryId] = useState('');
  const [historyByInventoryId, setHistoryByInventoryId] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [newItem, setNewItem] = useState({ medicineId: '', quantity: '', price: '', lowStockThreshold: '10' });
  const [medicineDraft, setMedicineDraft] = useState({
    brandName: '',
    genericName: '',
    strength: '',
    form: 'tablet',
    manufacturer: '',
    category: '',
    requiresPrescription: false,
  });
  const [editingMedicineId, setEditingMedicineId] = useState('');
  const inventoryRequestKey = `${reloadKey}:${appliedInventoryQuery}:${selectedPharmacyId}`;
  const reservationRequestKey = `${reloadKey}:${selectedPharmacyId}`;
  const noAdminPharmacySelected = isAdmin && !selectedPharmacyId;
  const inventoryLoading = !noAdminPharmacySelected && inventoryResult?.attempt !== inventoryRequestKey;
  let inventory = [];
  let inventoryError = '';
  if (!noAdminPharmacySelected && !inventoryLoading && inventoryResult) {
    inventory = inventoryResult.items;
    inventoryError = inventoryResult.error;
  }

  let medicines = [];
  let medicineError = '';
  if (medicineResult) {
    medicines = medicineResult.items;
    medicineError = medicineResult.error;
  }

  const reservationsLoading = !noAdminPharmacySelected && reservationResult?.attempt !== reservationRequestKey;
  let reservations = [];
  let reservationsError = '';
  if (!noAdminPharmacySelected && !reservationsLoading && reservationResult) {
    reservations = reservationResult.items;
    reservationsError = reservationResult.error;
  }

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    withAuthRefresh(() => api.get('/admin/providers', {
      params: { type: 'pharmacy', page: 1, limit: 100 },
    }))
      .then(async ({ data }) => {
        const providerData = data.data;
        const remainingPages = await Promise.all(
          Array.from({ length: Math.max(0, providerData.pagination.pages - 1) }, (_, index) =>
            withAuthRefresh(() => api.get('/admin/providers', {
              params: { type: 'pharmacy', page: index + 2, limit: 100 },
            }))
          )
        );
        if (active) {
          setPharmacies([
            ...providerData.providers,
            ...remainingPages.flatMap((response) => response.data.data.providers),
          ]);
          setPharmacyError('');
        }
      })
      .catch((requestError) => {
        if (active) setPharmacyError(getApiErrorMessage(requestError, 'Registered pharmacies could not be loaded.'));
      });
    return () => { active = false; };
  }, [isAdmin]);

  useEffect(() => {
    let active = true;
    if (noAdminPharmacySelected) return undefined;
    const params = {
      page: 1,
      limit: 100,
    };
    if (appliedInventoryQuery) params.q = appliedInventoryQuery;
    if (isAdmin) params.pharmacyId = selectedPharmacyId;

    withAuthRefresh(() => api.get('/inventory/pharmacy', {
      params,
    }))
      .then(async ({ data }) => {
        const inventoryData = data.data;
        const remainingPages = await Promise.all(
          Array.from({ length: Math.max(0, inventoryData.pagination.pages - 1) }, (_, index) =>
            withAuthRefresh(() => api.get('/inventory/pharmacy', {
              params: { ...params, page: index + 2 },
            }))
          )
        );
        if (active) setInventoryResult({
          attempt: inventoryRequestKey,
          items: [
            ...inventoryData.items,
            ...remainingPages.flatMap((response) => response.data.data.items),
          ],
          error: '',
        });
      })
      .catch((requestError) => {
        if (active) setInventoryResult({
          attempt: inventoryRequestKey,
          items: [],
          error: getApiErrorMessage(requestError, 'Your pharmacy inventory could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [reloadKey, appliedInventoryQuery, inventoryRequestKey, isAdmin, noAdminPharmacySelected, selectedPharmacyId]);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/medicines/search', { params: { page: 1, limit: 100 } }))
      .then(async ({ data }) => {
        const medicineData = data.data;
        const remainingPages = await Promise.all(
          Array.from({ length: Math.max(0, medicineData.pagination.pages - 1) }, (_, index) =>
            withAuthRefresh(() => api.get('/medicines/search', { params: { page: index + 2, limit: 100 } }))
          )
        );
        if (active) setMedicineResult({
          items: [
            ...medicineData.medicines,
            ...remainingPages.flatMap((response) => response.data.data.medicines),
          ],
          error: '',
        });
      })
      .catch((requestError) => {
        if (active) setMedicineResult({
          items: [],
          error: getApiErrorMessage(requestError, 'Medicine catalog could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    if (noAdminPharmacySelected) return undefined;
    const params = { page: 1, limit: 100 };
    if (isAdmin) params.pharmacyId = selectedPharmacyId;

    withAuthRefresh(() => api.get('/reservations/pharmacy', {
      params,
    }))
      .then(async ({ data }) => {
        const reservationData = data.data;
        const remainingPages = await Promise.all(
          Array.from({ length: Math.max(0, reservationData.pagination.pages - 1) }, (_, index) =>
            withAuthRefresh(() => api.get('/reservations/pharmacy', {
              params: { ...params, page: index + 2 },
            }))
          )
        );
        if (active) setReservationResult({
          attempt: reservationRequestKey,
          items: [
            ...reservationData.reservations,
            ...remainingPages.flatMap((response) => response.data.data.reservations),
          ],
          error: '',
        });
      })
      .catch((requestError) => {
        if (active) setReservationResult({
          attempt: reservationRequestKey,
          items: [],
          error: getApiErrorMessage(requestError, 'Reservation requests could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [isAdmin, noAdminPharmacySelected, reloadKey, reservationRequestKey, selectedPharmacyId]);

  async function addItem(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');
    const inventoryItem = {
      medicineId: newItem.medicineId,
      quantity: Number(newItem.quantity),
      price: Number(newItem.price),
      lowStockThreshold: Number(newItem.lowStockThreshold),
    };
    try {
      await withAuthRefresh(() => api.post('/inventory', inventoryItem));
      setSuccess('Inventory item added.');
      setNewItem({ medicineId: '', quantity: '', price: '', lowStockThreshold: '10' });
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Inventory item could not be added.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function saveMedicine(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      if (editingMedicineId) {
        await withAuthRefresh(() => api.put(`/medicines/${editingMedicineId}`, medicineDraft));
        setSuccess('Medicine details updated.');
      } else {
        await withAuthRefresh(() => api.post('/medicines', medicineDraft));
        setSuccess('Medicine added to your pharmacy catalog.');
      }
      setMedicineDraft({
        brandName: '',
        genericName: '',
        strength: '',
        form: 'tablet',
        manufacturer: '',
        category: '',
        requiresPrescription: false,
      });
      setEditingMedicineId('');
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Medicine details could not be saved.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function deactivateMedicine(medicine) {
    setSavingId(medicine._id);
    setError('');
    setSuccess('');
    try {
      await withAuthRefresh(() => api.put(`/medicines/${medicine._id}`, { isActive: false }));
      setSuccess(`${medicine.brandName} deactivated.`);
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Medicine could not be deactivated.'));
    } finally {
      setSavingId('');
    }
  }

  async function updateItem(item, formData) {
    setSavingId(item._id);
    setError('');
    setSuccess('');
    const inventoryChanges = {
      quantity: Number(formData.get('quantity')),
      price: Number(formData.get('price')),
    };
    try {
      await withAuthRefresh(() => api.put(`/inventory/${item._id}`, inventoryChanges));
      setSuccess(`${item.medicineId?.brandName || 'Inventory item'} updated and stock confirmed.`);
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Inventory item could not be updated.'));
    } finally {
      setSavingId('');
    }
  }

  async function respondToReservation(reservationId, status) {
    setSavingId(reservationId);
    setError('');
    setSuccess('');
    try {
      await withAuthRefresh(() => api.patch(`/reservations/${reservationId}/respond`, { status }));
      setSuccess(`Reservation ${status}.`);
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Reservation could not be updated.'));
      setReloadKey((value) => value + 1);
    } finally {
      setSavingId('');
    }
  }

  async function loadHistory(inventoryId) {
    setHistoryInventoryId(inventoryId);
    setHistoryByInventoryId((history) => ({
      ...history,
      [inventoryId]: { loading: true, events: [], error: '' },
    }));
    const params = { page: 1, limit: 20 };
    if (isAdmin) params.pharmacyId = selectedPharmacyId;

    try {
      const { data } = await withAuthRefresh(() => api.get(`/inventory/${inventoryId}/history`, {
        params,
      }));
      setHistoryByInventoryId((history) => ({
        ...history,
        [inventoryId]: { loading: false, events: data.data.events, error: '' },
      }));
    } catch (requestError) {
      setHistoryByInventoryId((history) => ({
        ...history,
        [inventoryId]: {
          loading: false,
          events: [],
          error: getApiErrorMessage(requestError, 'Inventory history could not be loaded.'),
        },
      }));
    }
  }

  const pendingReservations = reservations.filter((reservation) => reservation.status === 'pending');
  const confirmedReservations = reservations.filter((reservation) => reservation.status === 'confirmed');

  let description = 'Manage your pharmacy medicine catalog, stock, and patient reservation requests. Stock changes are checked against active reservations and recorded in inventory history.';
  let eyebrow = 'Pharmacy workspace';
  if (isAdmin) {
    description = 'Review medicine availability, stock levels, reservation activity, and inventory history across registered pharmacies. This workspace is read-only for administrators.';
    eyebrow = 'Administration';
  }

  return (
    <div className="cs-ph-inv-container">
      <SearchPageHeader
        description={description}
        eyebrow={eyebrow}
        icon={PackageCheck}
        title="Pharmacy inventory"
      />
      {error && <p className="cs-error-inline cs-mb-4" role="alert">{error}</p>}
      {success && <p className="cs-notice-inline cs-mb-4" role="status">{success}</p>}
      {isAdmin && (
        <section className="cs-panel-sm cs-mb-5">
          <label className="cs-form-label" htmlFor="admin-pharmacy">
            Pharmacy
            <select className="form-control cs-form-control-mt cs-ph-min-h-12" id="admin-pharmacy" onChange={(event) => setSelectedPharmacyId(event.target.value)} value={selectedPharmacyId}>
              <option value="">Select a pharmacy</option>
              {pharmacies.map((pharmacy) => <option key={pharmacy._id} value={pharmacy._id}>{pharmacy.name} · {[pharmacy.address?.city, pharmacy.address?.state].filter(Boolean).join(', ')}{pharmacy.isActive ? '' : ' · inactive'}</option>)}
            </select>
          </label>
          {pharmacyError && <p className="cs-ph-err-mt2" role="alert">{pharmacyError}</p>}
          {!pharmacyError && pharmacies.length === 0 && <p className="cs-ph-note-mt2">No registered pharmacies are available.</p>}
        </section>
      )}

      {isAdmin && (
        <section className="cs-panel-sm cs-mb-8">
          <h2 className="cs-heading-lg-ink">Medicine catalog</h2>
          {medicineError && <p className="cs-ph-err-inline-sm" role="alert">{medicineError}</p>}
          {!medicineError && medicines.length === 0 ? <p className="cs-ph-note-mt2">No active catalog medicines found.</p> : (
            <ul className="cs-ph-catalog-grid">
              {medicines.map((medicine) => (
                <li className="cs-ph-dispense-item" key={medicine._id}>
                  <p className="cs-title-semibold-ink">{medicine.brandName}</p>
                  <p className="cs-ph-list-meta">{medicine.genericName} · {medicine.strength || 'No strength'} · {medicine.form}</p>
                  <p className="cs-record-meta cs-mt-1">{medicine.pharmacyId?.name || 'Shared catalog entry'}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!isAdmin && (
        <section className="cs-panel-sm cs-mb-8">
          <h2 className="cs-heading-lg-ink">Medicine catalog management</h2>
          <p className="cs-copy-slate">New catalog entries and edits are scoped to your assigned pharmacy. Shared catalog entries can be stocked but not edited.</p>
          <form className="cs-ph-inline-form cs-ph-inline-form--4" onSubmit={saveMedicine}>
            <label className="cs-form-label">Brand name<input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, brandName: event.target.value }))} required value={medicineDraft.brandName} /></label>
            <label className="cs-form-label">Generic name<input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, genericName: event.target.value }))} required value={medicineDraft.genericName} /></label>
            <label className="cs-form-label">Strength<input className="form-control cs-form-control-mt" maxLength={40} onChange={(event) => setMedicineDraft((current) => ({ ...current, strength: event.target.value }))} value={medicineDraft.strength} /></label>
            <label className="cs-form-label">Form<select className="form-control cs-form-control-mt" onChange={(event) => setMedicineDraft((current) => ({ ...current, form: event.target.value }))} value={medicineDraft.form}>{['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'].map((form) => <option key={form} value={form}>{form}</option>)}</select></label>
            <label className="cs-form-label">Manufacturer<input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, manufacturer: event.target.value }))} value={medicineDraft.manufacturer} /></label>
            <label className="cs-form-label">Category<input className="form-control cs-form-control-mt" maxLength={80} onChange={(event) => setMedicineDraft((current) => ({ ...current, category: event.target.value }))} value={medicineDraft.category} /></label>
            <label className="cs-checkbox-label"><input checked={medicineDraft.requiresPrescription} onChange={(event) => setMedicineDraft((current) => ({ ...current, requiresPrescription: event.target.checked }))} type="checkbox" /> Prescription required</label>
            <div className="cs-lab-catalog-actions">
              <button className="btn-primary" disabled={submitting} type="submit">{submitting ? 'Saving…' : editingMedicineId ? 'Save medicine' : 'Add medicine'}</button>
              {editingMedicineId && <button className="btn-secondary" onClick={() => { setEditingMedicineId(''); setMedicineDraft({ brandName: '', genericName: '', strength: '', form: 'tablet', manufacturer: '', category: '', requiresPrescription: false }); }} type="button">Cancel</button>}
            </div>
          </form>
          {medicineError && <p className="cs-ph-err-inline-sm" role="alert">{medicineError}</p>}
          <h3 className="cs-title-semibold-ink cs-mt-6">Your pharmacy-managed medicines</h3>
          {medicines.filter((medicine) => medicine.pharmacyId).length === 0 ? <p className="cs-ph-note-mt2">No pharmacy-managed catalog entries yet.</p> : (
            <ul className="cs-divide-list-bordered cs-mt-2">
              {medicines.filter((medicine) => medicine.pharmacyId).map((medicine) => (
                <li className="cs-ph-row-pad" key={medicine._id}>
                  <div><p className="cs-title-semibold-ink">{medicine.brandName} · {medicine.genericName}</p><p className="cs-record-meta cs-caps">{medicine.strength} · {medicine.form}</p></div>
                  <div className="cs-page-actions">
                    <button className="btn-secondary cs-btn-md-pad cs-btn-flush" onClick={() => { setEditingMedicineId(medicine._id); setMedicineDraft({ brandName: medicine.brandName, genericName: medicine.genericName, strength: medicine.strength || '', form: medicine.form, manufacturer: medicine.manufacturer || '', category: medicine.category || '', requiresPrescription: medicine.requiresPrescription }); }} type="button">Edit</button>
                    <button className="btn-secondary cs-btn-md-pad cs-btn-flush cs-btn-danger-outline--soft" disabled={savingId === medicine._id} onClick={() => deactivateMedicine(medicine)} type="button">{savingId === medicine._id ? 'Deactivating…' : 'Deactivate'}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!isAdmin && (
      <section className="cs-panel-sm">
        <h2 className="cs-heading-lg-ink">Add medicine stock</h2>
        {medicineError && <p className="cs-ph-err-inline-sm" role="alert">{medicineError}</p>}
        <form className="cs-ph-inline-form cs-ph-inline-form--4" onSubmit={addItem}>
          <label className="cs-form-label cs-col-span-full-sm">
            Medicine
            <select className="form-control cs-form-control-mt cs-ph-min-h-12" onChange={(event) => setNewItem((value) => ({ ...value, medicineId: event.target.value }))} required value={newItem.medicineId}>
              <option value="">Select catalog medicine</option>
              {medicines.map((medicine) => <option key={medicine._id} value={medicine._id}>{medicine.brandName} · {medicine.genericName} {medicine.strength || ''}</option>)}
            </select>
          </label>
          <label className="cs-form-label">
            Total stock
            <input className="form-control cs-form-control-mt cs-ph-min-h-12" min="0" onChange={(event) => setNewItem((value) => ({ ...value, quantity: event.target.value }))} required type="number" value={newItem.quantity} />
          </label>
          <label className="cs-form-label">
            Unit price
            <input className="form-control cs-form-control-mt cs-ph-min-h-12" min="0" onChange={(event) => setNewItem((value) => ({ ...value, price: event.target.value }))} required step="0.01" type="number" value={newItem.price} />
          </label>
          <label className="cs-form-label">
            Low-stock threshold
            <input className="form-control cs-form-control-mt cs-ph-min-h-12" min="0" onChange={(event) => setNewItem((value) => ({ ...value, lowStockThreshold: event.target.value }))} type="number" value={newItem.lowStockThreshold} />
          </label>
          <div className="cs-lab-catalog-actions cs-col-span-full-sm">
            <button className="btn-primary cs-ph-min-h-12" disabled={submitting || medicines.length === 0 || (isAdmin && !selectedPharmacyId)} type="submit">
              <Plus aria-hidden="true" size={17} /> {submitting ? 'Adding…' : 'Add stock'}
            </button>
          </div>
        </form>
      </section>
      )}

      <section className="cs-mt-8">
        <div className="cs-widget-head cs-mb-4">
          <h2 className="cs-heading-xl-ink cs-m-0">{isAdmin ? 'Pharmacy inventory records' : 'Your inventory'}</h2>
          <button className="btn-secondary" onClick={() => setReloadKey((value) => value + 1)} type="button"><RefreshCw aria-hidden="true" size={15} /> Refresh</button>
        </div>
        <form
          className="cs-ph-search-bar"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedInventoryQuery(inventoryQuery.trim());
          }}
          role="search"
        >
          <label className="sr-only" htmlFor="inventory-search">{isAdmin ? 'Search pharmacy inventory' : 'Search your inventory'}</label>
          <input
            className="form-control cs-ph-search-input"
            id="inventory-search"
            onChange={(event) => setInventoryQuery(event.target.value)}
            placeholder={isAdmin ? 'Search pharmacy inventory' : 'Search medicine name or generic name'}
            type="search"
            value={inventoryQuery}
          />
          <button className="btn-secondary" type="submit">Search inventory</button>
        </form>
        {noAdminPharmacySelected && (
          <EmptyState title="Select a pharmacy" message="Choose a registered pharmacy above to view its stock." />
        )}
        {!noAdminPharmacySelected && inventoryLoading && (
          <LoadingState label="Loading pharmacy inventory" />
        )}
        {!noAdminPharmacySelected && !inventoryLoading && inventoryError && (
          <ErrorState message={inventoryError} onRetry={() => setReloadKey((value) => value + 1)} />
        )}
        {!noAdminPharmacySelected && !inventoryLoading && !inventoryError && inventory.length === 0 && (
          <EmptyState title="No inventory items yet" message={isAdmin ? 'This pharmacy has no inventory records.' : 'Add an active medicine from the catalog to begin managing stock.'} />
        )}
        {!noAdminPharmacySelected && !inventoryLoading && !inventoryError && inventory.length > 0 && (
          <div className="cs-split-2">
            {inventory.map((item) => {
              const status = stockStatus(item);
              const history = historyByInventoryId[item._id];
              return (
                <article className="cs-panel-sm" key={item._id}>
                  <div className="cs-ph-card-head">
                    <div>
                      <h3 className="cs-title-bold-ink">{item.medicineId?.brandName}</h3>
                      <p className="cs-ph-list-meta">{item.medicineId?.genericName} · {item.medicineId?.strength} · {item.medicineId?.form}</p>
                    </div>
                    <span className={`cs-pill cs-pill--lg ${status.style}`}>{status.text}</span>
                  </div>
                  {status.text === 'Low stock' && (
                    <p className="cs-ph-low-warn"><AlertTriangle aria-hidden="true" size={14} /> At or below configured threshold of {item.lowStockThreshold}</p>
                  )}
                  {(item.batchNumber || item.expiryDate) && (
                    <p className="cs-record-meta cs-mt-2">
                      {item.batchNumber ? `Batch ${item.batchNumber}` : ''}
                      {item.batchNumber && item.expiryDate ? ' · ' : ''}
                      {item.expiryDate ? `Expires ${new Date(item.expiryDate).toLocaleDateString()}` : ''}
                    </p>
                  )}
                  {item.isStale && <p className="cs-ph-stale-note">Last confirmed: {item.confirmedAt ? new Date(item.confirmedAt).toLocaleString() : 'Not recorded'}</p>}
                  {!isAdmin && <form
                    className="cs-ph-stock-adjust-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      updateItem(item, new FormData(event.currentTarget));
                    }}
                  >
                    <label className="cs-filter-label">
                      Total quantity
                      <input className="form-control cs-mt-1 cs-ph-min-h-10" defaultValue={item.quantity} min="0" name="quantity" required type="number" />
                    </label>
                    <label className="cs-filter-label">
                      Unit price
                      <input className="form-control cs-mt-1 cs-ph-min-h-10" defaultValue={item.price} min="0" name="price" required step="0.01" type="number" />
                    </label>
                    <button className="btn-secondary cs-ph-self-end" disabled={savingId === item._id} type="submit">{savingId === item._id ? 'Saving…' : 'Save and confirm stock'}</button>
                  </form>}
                  <div className="cs-ph-reserved-row">
                    <span>{item.availableQuantity} available of {item.quantity} ({item.reservedQuantity} reserved)</span>
                    <button
                      className="quiet-link cs-lab-report-link"
                      onClick={() => {
                        if (historyInventoryId === item._id) setHistoryInventoryId('');
                        else if (historyByInventoryId[item._id]) setHistoryInventoryId(item._id);
                        else loadHistory(item._id);
                      }}
                      type="button"
                    >
                      <History aria-hidden="true" size={14} /> {historyInventoryId === item._id ? 'Hide history' : 'View history'}
                    </button>
                  </div>
                  {historyInventoryId === item._id && (
                    <div className="cs-ph-history-box">
                      {history?.loading && (
                        <LoadingState label="Loading inventory history" />
                      )}
                      {!history?.loading && history?.error && (
                        <div>
                          <p className="cs-ph-err-inline-sm cs-m-0" role="alert">{history.error}</p>
                          <button className="quiet-link cs-mt-2" onClick={() => loadHistory(item._id)} type="button">Retry</button>
                        </div>
                      )}
                      {!history?.loading && !history?.error && (
                        <ul className="cs-ph-history-list">
                          {(history?.events || []).map((entry) => (
                            <li className="cs-ph-history-row" key={entry._id}>
                              <span className="cs-caps">{entry.type.replace(/_/g, ' ')} · {entry.quantityDelta > 0 ? '+' : ''}{entry.quantityDelta}</span>
                              <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
                            </li>
                          ))}
                          {history?.events.length === 0 && (
                            <li className="cs-lab-wait-note">No inventory changes recorded yet.</li>
                          )}
                        </ul>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {!isAdmin && <section className="cs-mt-10">
        <h2 className="cs-heading-xl-ink cs-mb-4">Pending reservation requests</h2>
        {reservationsLoading && (
          <LoadingState label="Loading reservation requests" />
        )}
        {!reservationsLoading && reservationsError && (
          <ErrorState message={reservationsError} onRetry={() => setReloadKey((value) => value + 1)} />
        )}
        {!reservationsLoading && !reservationsError && pendingReservations.length === 0 && (
          <EmptyState title="No pending requests" message="New patient reservation requests will appear here." />
        )}
        {!reservationsLoading && !reservationsError && pendingReservations.length > 0 && (
          <div className="cs-stack-sm">
            {pendingReservations.map((reservation) => (
              <article className="cs-panel-sm cs-slot-row" key={reservation._id}>
                <div>
                  <h3 className="cs-title-semibold-ink">{reservation.medicineId?.brandName} · {reservation.quantity} units</h3>
                  <p className="cs-copy-slate">
                    Patient: {reservation.patientId?.firstName} {reservation.patientId?.lastName}
                    {' · '}expires {new Date(reservation.expiresAt).toLocaleString()}
                  </p>
                  {reservation.patientNotes && <p className="cs-copy-slate">Note: {reservation.patientNotes}</p>}
                </div>
                {!isAdmin && <div className="cs-page-actions">
                  <button className="btn-primary" disabled={savingId === reservation._id} onClick={() => respondToReservation(reservation._id, 'confirmed')} type="button">Confirm</button>
                  <button className="btn-secondary cs-btn-danger-outline--soft" disabled={savingId === reservation._id} onClick={() => respondToReservation(reservation._id, 'rejected')} type="button">Reject</button>
                </div>}
              </article>
            ))}
          </div>
        )}
      </section>}
      {!isAdmin && confirmedReservations.length > 0 && (
        <section className="cs-mt-10">
          <h2 className="cs-heading-xl-ink cs-mb-4">Confirmed reservations</h2>
          <div className="cs-stack-sm">
            {confirmedReservations.map((reservation) => (
              <article className="cs-panel-sm cs-slot-row" key={reservation._id}>
                <div>
                  <h3 className="cs-title-semibold-ink">{reservation.medicineId?.brandName} · {reservation.quantity} units</h3>
                  <p className="cs-copy-slate">
                    Patient: {reservation.patientId?.firstName} {reservation.patientId?.lastName}
                  </p>
                </div>
                {!isAdmin && <button className="btn-primary" disabled={savingId === reservation._id} onClick={() => respondToReservation(reservation._id, 'fulfilled')} type="button">
                  {savingId === reservation._id ? 'Updating…' : 'Mark fulfilled'}
                </button>}
              </article>
            ))}
          </div>
        </section>
      )}
      {isAdmin && (
        <section className="cs-mt-10">
          <h2 className="cs-heading-xl-ink cs-mb-4">Recent reservations</h2>
          {reservationsLoading && <LoadingState label="Loading reservation requests" />}
          {!reservationsLoading && reservationsError && <ErrorState message={reservationsError} onRetry={() => setReloadKey((value) => value + 1)} />}
          {noAdminPharmacySelected && <EmptyState title="Select a pharmacy" message="Choose a registered pharmacy above to view reservation activity." />}
          {!noAdminPharmacySelected && !reservationsLoading && !reservationsError && reservations.length === 0 && <EmptyState title="No reservations found" message="Reservation activity for this pharmacy will appear here." />}
          {!reservationsLoading && !reservationsError && reservations.length > 0 && (
            <div className="cs-stack-sm">
              {reservations.map((reservation) => (
                <article className="cs-panel-sm cs-slot-row" key={reservation._id}>
                  <div>
                    <h3 className="cs-title-semibold-ink">{reservation.medicineId?.brandName} · {reservation.quantity} units</h3>
                    <p className="cs-copy-slate">Patient: {reservation.patientId?.firstName} {reservation.patientId?.lastName}</p>
                  </div>
                  <span className="cs-pill cs-pill--lg cs-tone-slate-700">{reservation.status}</span>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
