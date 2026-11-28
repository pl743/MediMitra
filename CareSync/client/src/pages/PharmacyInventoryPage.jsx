import { useEffect, useState } from 'react';
import { AlertTriangle, History, PackageCheck, Plus, RefreshCw } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function stockStatus(item) {
  if (item.isStale) return { text: 'Needs confirmation', style: 'bg-amber-50 text-amber-900' };
  if (item.availableQuantity <= 0) return { text: 'Out of stock', style: 'bg-slate-100 text-slate-700' };
  if (Number.isFinite(item.lowStockThreshold) && item.availableQuantity <= item.lowStockThreshold) {
    return { text: 'Low stock', style: 'bg-orange-50 text-orange-900' };
  }
  return { text: 'In stock', style: 'bg-emerald-50 text-emerald-900' };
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
    <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
      <SearchPageHeader
        description={description}
        eyebrow={eyebrow}
        icon={PackageCheck}
        title="Pharmacy inventory"
      />
      {error && <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {success && <p className="mb-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">{success}</p>}
      {isAdmin && (
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="block text-sm font-semibold text-slate-700" htmlFor="admin-pharmacy">
            Pharmacy
            <select className="form-control mt-1.5 min-h-12" id="admin-pharmacy" onChange={(event) => setSelectedPharmacyId(event.target.value)} value={selectedPharmacyId}>
              <option value="">Select a pharmacy</option>
              {pharmacies.map((pharmacy) => <option key={pharmacy._id} value={pharmacy._id}>{pharmacy.name} · {[pharmacy.address?.city, pharmacy.address?.state].filter(Boolean).join(', ')}{pharmacy.isActive ? '' : ' · inactive'}</option>)}
            </select>
          </label>
          {pharmacyError && <p className="mt-2 text-sm text-rose-800" role="alert">{pharmacyError}</p>}
          {!pharmacyError && pharmacies.length === 0 && <p className="mt-2 text-sm text-slate-600">No registered pharmacies are available.</p>}
        </section>
      )}

      {isAdmin && (
        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-ink">Medicine catalog</h2>
          {medicineError && <p className="mt-3 text-sm text-rose-800" role="alert">{medicineError}</p>}
          {!medicineError && medicines.length === 0 ? <p className="mt-3 text-sm text-slate-600">No active catalog medicines found.</p> : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {medicines.map((medicine) => (
                <li className="rounded-xl border border-slate-200 p-4" key={medicine._id}>
                  <p className="font-semibold text-ink">{medicine.brandName}</p>
                  <p className="mt-1 text-sm capitalize text-slate-600">{medicine.genericName} · {medicine.strength || 'No strength'} · {medicine.form}</p>
                  <p className="mt-1 text-xs text-slate-500">{medicine.pharmacyId?.name || 'Shared catalog entry'}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!isAdmin && (
        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-ink">Medicine catalog management</h2>
          <p className="mt-1 text-sm text-slate-600">New catalog entries and edits are scoped to your assigned pharmacy. Shared catalog entries can be stocked but not edited.</p>
          <form className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={saveMedicine}>
            <label className="text-sm font-semibold text-slate-700">Brand name<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, brandName: event.target.value }))} required value={medicineDraft.brandName} /></label>
            <label className="text-sm font-semibold text-slate-700">Generic name<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, genericName: event.target.value }))} required value={medicineDraft.genericName} /></label>
            <label className="text-sm font-semibold text-slate-700">Strength<input className="form-control mt-1.5" maxLength={40} onChange={(event) => setMedicineDraft((current) => ({ ...current, strength: event.target.value }))} value={medicineDraft.strength} /></label>
            <label className="text-sm font-semibold text-slate-700">Form<select className="form-control mt-1.5" onChange={(event) => setMedicineDraft((current) => ({ ...current, form: event.target.value }))} value={medicineDraft.form}>{['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'].map((form) => <option key={form} value={form}>{form}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Manufacturer<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, manufacturer: event.target.value }))} value={medicineDraft.manufacturer} /></label>
            <label className="text-sm font-semibold text-slate-700">Category<input className="form-control mt-1.5" maxLength={80} onChange={(event) => setMedicineDraft((current) => ({ ...current, category: event.target.value }))} value={medicineDraft.category} /></label>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input checked={medicineDraft.requiresPrescription} onChange={(event) => setMedicineDraft((current) => ({ ...current, requiresPrescription: event.target.checked }))} type="checkbox" /> Prescription required</label>
            <div className="flex items-end gap-2">
              <button className="btn-primary" disabled={submitting} type="submit">{submitting ? 'Saving…' : editingMedicineId ? 'Save medicine' : 'Add medicine'}</button>
              {editingMedicineId && <button className="btn-secondary" onClick={() => { setEditingMedicineId(''); setMedicineDraft({ brandName: '', genericName: '', strength: '', form: 'tablet', manufacturer: '', category: '', requiresPrescription: false }); }} type="button">Cancel</button>}
            </div>
          </form>
          {medicineError && <p className="mt-3 text-sm text-rose-800" role="alert">{medicineError}</p>}
          <h3 className="mt-6 font-semibold text-ink">Your pharmacy-managed medicines</h3>
          {medicines.filter((medicine) => medicine.pharmacyId).length === 0 ? <p className="mt-2 text-sm text-slate-600">No pharmacy-managed catalog entries yet.</p> : (
            <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200 px-4">
              {medicines.filter((medicine) => medicine.pharmacyId).map((medicine) => (
                <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" key={medicine._id}>
                  <div><p className="font-semibold text-ink">{medicine.brandName} · {medicine.genericName}</p><p className="text-xs capitalize text-slate-500">{medicine.strength} · {medicine.form}</p></div>
                  <div className="flex gap-2">
                    <button className="btn-secondary px-3 py-2 text-xs" onClick={() => { setEditingMedicineId(medicine._id); setMedicineDraft({ brandName: medicine.brandName, genericName: medicine.genericName, strength: medicine.strength || '', form: medicine.form, manufacturer: medicine.manufacturer || '', category: medicine.category || '', requiresPrescription: medicine.requiresPrescription }); }} type="button">Edit</button>
                    <button className="btn-secondary border-rose-200 px-3 py-2 text-xs text-rose-800" disabled={savingId === medicine._id} onClick={() => deactivateMedicine(medicine)} type="button">{savingId === medicine._id ? 'Deactivating…' : 'Deactivate'}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!isAdmin && (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-ink">Add medicine stock</h2>
        {medicineError && <p className="mt-3 text-sm text-rose-800" role="alert">{medicineError}</p>}
        <form className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={addItem}>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Medicine
            <select className="form-control mt-1.5 min-h-12" onChange={(event) => setNewItem((value) => ({ ...value, medicineId: event.target.value }))} required value={newItem.medicineId}>
              <option value="">Select catalog medicine</option>
              {medicines.map((medicine) => <option key={medicine._id} value={medicine._id}>{medicine.brandName} · {medicine.genericName} {medicine.strength || ''}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Total stock
            <input className="form-control mt-1.5 min-h-12" min="0" onChange={(event) => setNewItem((value) => ({ ...value, quantity: event.target.value }))} required type="number" value={newItem.quantity} />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Unit price
            <input className="form-control mt-1.5 min-h-12" min="0" onChange={(event) => setNewItem((value) => ({ ...value, price: event.target.value }))} required step="0.01" type="number" value={newItem.price} />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Low-stock threshold
            <input className="form-control mt-1.5 min-h-12" min="0" onChange={(event) => setNewItem((value) => ({ ...value, lowStockThreshold: event.target.value }))} type="number" value={newItem.lowStockThreshold} />
          </label>
          <div className="flex items-end sm:col-span-2">
            <button className="btn-primary min-h-12" disabled={submitting || medicines.length === 0 || (isAdmin && !selectedPharmacyId)} type="submit">
              <Plus aria-hidden="true" size={17} /> {submitting ? 'Adding…' : 'Add stock'}
            </button>
          </div>
        </form>
      </section>
      )}

      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-ink">{isAdmin ? 'Pharmacy inventory records' : 'Your inventory'}</h2>
          <button className="btn-secondary" onClick={() => setReloadKey((value) => value + 1)} type="button"><RefreshCw aria-hidden="true" size={15} /> Refresh</button>
        </div>
        <form
          className="mb-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedInventoryQuery(inventoryQuery.trim());
          }}
          role="search"
        >
          <label className="sr-only" htmlFor="inventory-search">{isAdmin ? 'Search pharmacy inventory' : 'Search your inventory'}</label>
          <input
            className="form-control min-h-11 flex-1"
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
          <div className="grid gap-4 xl:grid-cols-2">
            {inventory.map((item) => {
              const status = stockStatus(item);
              const history = historyByInventoryId[item._id];
              return (
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={item._id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-ink">{item.medicineId?.brandName}</h3>
                      <p className="mt-1 text-sm capitalize text-slate-600">{item.medicineId?.genericName} · {item.medicineId?.strength} · {item.medicineId?.form}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.style}`}>{status.text}</span>
                  </div>
                  {status.text === 'Low stock' && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-orange-900"><AlertTriangle aria-hidden="true" size={14} /> At or below configured threshold of {item.lowStockThreshold}</p>
                  )}
                  {(item.batchNumber || item.expiryDate) && (
                    <p className="mt-2 text-xs text-slate-600">
                      {item.batchNumber ? `Batch ${item.batchNumber}` : ''}
                      {item.batchNumber && item.expiryDate ? ' · ' : ''}
                      {item.expiryDate ? `Expires ${new Date(item.expiryDate).toLocaleDateString()}` : ''}
                    </p>
                  )}
                  {item.isStale && <p className="mt-2 text-sm text-amber-900">Last confirmed: {item.confirmedAt ? new Date(item.confirmedAt).toLocaleString() : 'Not recorded'}</p>}
                  {!isAdmin && <form
                    className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_1fr_auto]"
                    onSubmit={(event) => {
                      event.preventDefault();
                      updateItem(item, new FormData(event.currentTarget));
                    }}
                  >
                    <label className="text-xs font-semibold text-slate-600">
                      Total quantity
                      <input className="form-control mt-1 min-h-10" defaultValue={item.quantity} min="0" name="quantity" required type="number" />
                    </label>
                    <label className="text-xs font-semibold text-slate-600">
                      Unit price
                      <input className="form-control mt-1 min-h-10" defaultValue={item.price} min="0" name="price" required step="0.01" type="number" />
                    </label>
                    <button className="btn-secondary self-end" disabled={savingId === item._id} type="submit">{savingId === item._id ? 'Saving…' : 'Save and confirm stock'}</button>
                  </form>}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span className="text-slate-600">{item.availableQuantity} available of {item.quantity} ({item.reservedQuantity} reserved)</span>
                    <button
                      className="quiet-link inline-flex items-center gap-1.5 text-sm"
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
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      {history?.loading && (
                        <LoadingState label="Loading inventory history" />
                      )}
                      {!history?.loading && history?.error && (
                        <div>
                          <p className="text-sm text-rose-800" role="alert">{history.error}</p>
                          <button className="quiet-link mt-2 text-sm" onClick={() => loadHistory(item._id)} type="button">Retry</button>
                        </div>
                      )}
                      {!history?.loading && !history?.error && (
                        <ul className="space-y-2 text-sm">
                          {(history?.events || []).map((entry) => (
                            <li className="flex flex-wrap justify-between gap-2 text-slate-600" key={entry._id}>
                              <span className="capitalize">{entry.type.replace(/_/g, ' ')} · {entry.quantityDelta > 0 ? '+' : ''}{entry.quantityDelta}</span>
                              <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
                            </li>
                          ))}
                          {history?.events.length === 0 && (
                            <li className="text-sm text-slate-500">No inventory changes recorded yet.</li>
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

      {!isAdmin && <section className="mt-10">
        <h2 className="mb-4 text-xl font-bold text-ink">Pending reservation requests</h2>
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
          <div className="space-y-3">
            {pendingReservations.map((reservation) => (
              <article className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between" key={reservation._id}>
                <div>
                  <h3 className="font-semibold text-ink">{reservation.medicineId?.brandName} · {reservation.quantity} units</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Patient: {reservation.patientId?.firstName} {reservation.patientId?.lastName}
                    {' · '}expires {new Date(reservation.expiresAt).toLocaleString()}
                  </p>
                  {reservation.patientNotes && <p className="mt-1 text-sm text-slate-600">Note: {reservation.patientNotes}</p>}
                </div>
                {!isAdmin && <div className="flex flex-wrap gap-2">
                  <button className="btn-primary" disabled={savingId === reservation._id} onClick={() => respondToReservation(reservation._id, 'confirmed')} type="button">Confirm</button>
                  <button className="btn-secondary border-rose-200 text-rose-800" disabled={savingId === reservation._id} onClick={() => respondToReservation(reservation._id, 'rejected')} type="button">Reject</button>
                </div>}
              </article>
            ))}
          </div>
        )}
      </section>}
      {!isAdmin && confirmedReservations.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-bold text-ink">Confirmed reservations</h2>
          <div className="space-y-3">
            {confirmedReservations.map((reservation) => (
              <article className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between" key={reservation._id}>
                <div>
                  <h3 className="font-semibold text-ink">{reservation.medicineId?.brandName} · {reservation.quantity} units</h3>
                  <p className="mt-1 text-sm text-slate-600">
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
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-bold text-ink">Recent reservations</h2>
          {reservationsLoading && <LoadingState label="Loading reservation requests" />}
          {!reservationsLoading && reservationsError && <ErrorState message={reservationsError} onRetry={() => setReloadKey((value) => value + 1)} />}
          {noAdminPharmacySelected && <EmptyState title="Select a pharmacy" message="Choose a registered pharmacy above to view reservation activity." />}
          {!noAdminPharmacySelected && !reservationsLoading && !reservationsError && reservations.length === 0 && <EmptyState title="No reservations found" message="Reservation activity for this pharmacy will appear here." />}
          {!reservationsLoading && !reservationsError && reservations.length > 0 && (
            <div className="space-y-3">
              {reservations.map((reservation) => (
                <article className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between" key={reservation._id}>
                  <div>
                    <h3 className="font-semibold text-ink">{reservation.medicineId?.brandName} · {reservation.quantity} units</h3>
                    <p className="mt-1 text-sm text-slate-600">Patient: {reservation.patientId?.firstName} {reservation.patientId?.lastName}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">{reservation.status}</span>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
