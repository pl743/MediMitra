import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, Plus, Search, X } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

const forms = ['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'];

function badgeForStock(status) {
  if (status === 'out_of_stock') return { label: 'Out of stock', cls: 'bg-rose-50 text-rose-800' };
  if (status === 'low_stock') return { label: 'Low stock', cls: 'bg-amber-50 text-amber-800' };
  return { label: 'In stock', cls: 'bg-emerald-50 text-emerald-800' };
}

export function MedicineInventorySection({ onToast, refreshSignal = 0 }) {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [catalogMedicines, setCatalogMedicines] = useState([]);
  const [showAddMedicine, setShowAddMedicine] = useState(false);
  const [showAddInventory, setShowAddInventory] = useState(false);
  const [detailItem, setDetailItem] = useState(null);
  const [detailBatches, setDetailBatches] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [medDraft, setMedDraft] = useState({
    brandName: '',
    genericName: '',
    strength: '',
    form: 'tablet',
    manufacturer: '',
    category: '',
    description: '',
    requiresPrescription: true,
  });

  const [invDraft, setInvDraft] = useState({
    medicineId: '',
    quantity: '',
    price: '',
    lowStockThreshold: '10',
    batchNumber: '',
    manufacturingDate: '',
    expiryDate: '',
  });

  useEffect(() => {
    let active = true;
    const params = { page, limit: 15 };
    if (search.trim()) params.q = search.trim();
    if (categoryFilter) params.category = categoryFilter;
    if (stockFilter !== 'all') params.stockStatus = stockFilter;

    withAuthRefresh(() => api.get('/pharmacy/inventory', { params }))
      .then(({ data }) => {
        if (!active) return;
        setItems(data.data.items || []);
        setPagination(data.data.pagination || { page: 1, pages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Medicine inventory could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, search, categoryFilter, stockFilter, reloadKey, refreshSignal]);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/medicines/search', { params: { page: 1, limit: 100 } }))
      .then(({ data }) => {
        if (active) setCatalogMedicines(data.data.medicines || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const categories = useMemo(() => {
    const set = new Set();
    catalogMedicines.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return [...set].sort();
  }, [catalogMedicines]);

  async function createMedicine(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await withAuthRefresh(() => api.post('/medicines', medDraft));
      onToast({ type: 'success', message: `${medDraft.brandName} added to pharmacy catalog.` });
      setMedDraft({
        brandName: '',
        genericName: '',
        strength: '',
        form: 'tablet',
        manufacturer: '',
        category: '',
        description: '',
        requiresPrescription: true,
      });
      setShowAddMedicine(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not add medicine.') });
    } finally {
      setSubmitting(false);
    }
  }

  async function addInventoryListing(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await withAuthRefresh(() =>
        api.post('/inventory', {
          medicineId: invDraft.medicineId,
          quantity: Number(invDraft.quantity),
          price: Number(invDraft.price),
          lowStockThreshold: Number(invDraft.lowStockThreshold || 10),
          ...(invDraft.batchNumber.trim() ? { batchNumber: invDraft.batchNumber.trim() } : {}),
          ...(invDraft.manufacturingDate ? { manufacturingDate: invDraft.manufacturingDate } : {}),
          ...(invDraft.expiryDate ? { expiryDate: invDraft.expiryDate } : {}),
        })
      );
      onToast({ type: 'success', message: 'Medicine added to pharmacy inventory.' });
      setInvDraft({
        medicineId: '',
        quantity: '',
        price: '',
        lowStockThreshold: '10',
        batchNumber: '',
        manufacturingDate: '',
        expiryDate: '',
      });
      setShowAddInventory(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not add medicine to inventory.') });
    } finally {
      setSubmitting(false);
    }
  }

  async function openDetail(item) {
    setDetailItem(item);
    setDetailBatches([]);
    if (item.medicineId?._id) {
      try {
        const { data } = await withAuthRefresh(() =>
          api.get('/pharmacy/batches', { params: { medicineId: item.medicineId._id, limit: 50 } })
        );
        setDetailBatches(data.data.batches || []);
      } catch {
        setDetailBatches([]);
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Medicine Inventory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search catalog medicines, inspect batch expiry & availability, and register new pharmacy medicines.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary"
            onClick={() => setShowAddMedicine((v) => !v)}
            type="button"
          >
            <Plus aria-hidden="true" size={16} /> New Catalog Medicine
          </button>
          <button
            className="btn-primary"
            onClick={() => setShowAddInventory((v) => !v)}
            type="button"
          >
            <Plus aria-hidden="true" size={16} /> Add to Inventory
          </button>
        </div>
      </div>

      {showAddMedicine && (
        <form className="grid gap-3 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4" onSubmit={createMedicine}>
          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between">
            <h2 className="font-bold text-[#102a43]">Add New Pharmacy Medicine</h2>
            <button className="text-xs font-semibold text-slate-500" onClick={() => setShowAddMedicine(false)} type="button">Close</button>
          </div>
          <label className="text-xs font-semibold text-slate-700">Medicine / Brand Name
            <input className="form-control mt-1" maxLength={100} onChange={(e) => setMedDraft((d) => ({ ...d, brandName: e.target.value }))} required value={medDraft.brandName} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Generic Name
            <input className="form-control mt-1" maxLength={100} onChange={(e) => setMedDraft((d) => ({ ...d, genericName: e.target.value }))} required value={medDraft.genericName} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Brand / Manufacturer
            <input className="form-control mt-1" maxLength={100} onChange={(e) => setMedDraft((d) => ({ ...d, manufacturer: e.target.value }))} value={medDraft.manufacturer} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Category
            <input className="form-control mt-1" maxLength={80} onChange={(e) => setMedDraft((d) => ({ ...d, category: e.target.value }))} placeholder="e.g. Antibiotic" value={medDraft.category} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Strength
            <input className="form-control mt-1" maxLength={40} onChange={(e) => setMedDraft((d) => ({ ...d, strength: e.target.value }))} placeholder="e.g. 500 mg" value={medDraft.strength} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Dosage Form
            <select className="form-control mt-1" onChange={(e) => setMedDraft((d) => ({ ...d, form: e.target.value }))} value={medDraft.form}>
              {forms.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">Description
            <input className="form-control mt-1" maxLength={500} onChange={(e) => setMedDraft((d) => ({ ...d, description: e.target.value }))} value={medDraft.description} />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input checked={medDraft.requiresPrescription} onChange={(e) => setMedDraft((d) => ({ ...d, requiresPrescription: e.target.checked }))} type="checkbox" />
            Prescription required
          </label>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
            <button className="btn-primary" disabled={submitting} type="submit">{submitting ? 'Saving…' : 'Save Medicine'}</button>
          </div>
        </form>
      )}

      {showAddInventory && (
        <form className="grid gap-3 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4" onSubmit={addInventoryListing}>
          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between">
            <h2 className="font-bold text-[#102a43]">Stock Catalog Medicine into Inventory</h2>
            <button className="text-xs font-semibold text-slate-500" onClick={() => setShowAddInventory(false)} type="button">Close</button>
          </div>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">Select Medicine
            <select className="form-control mt-1" onChange={(e) => setInvDraft((d) => ({ ...d, medicineId: e.target.value }))} required value={invDraft.medicineId}>
              <option value="">Choose medicine</option>
              {catalogMedicines.map((m) => (
                <option key={m._id} value={m._id}>{m.brandName} · {m.genericName} {m.strength || ''}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">Initial Quantity
            <input className="form-control mt-1" min={0} onChange={(e) => setInvDraft((d) => ({ ...d, quantity: e.target.value }))} required type="number" value={invDraft.quantity} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Unit Price
            <input className="form-control mt-1" min={0} onChange={(e) => setInvDraft((d) => ({ ...d, price: e.target.value }))} required step="0.01" type="number" value={invDraft.price} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Minimum Stock Level
            <input className="form-control mt-1" min={0} onChange={(e) => setInvDraft((d) => ({ ...d, lowStockThreshold: e.target.value }))} type="number" value={invDraft.lowStockThreshold} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Batch Number
            <input className="form-control mt-1" maxLength={80} onChange={(e) => setInvDraft((d) => ({ ...d, batchNumber: e.target.value }))} placeholder="e.g. B-2026-01" required value={invDraft.batchNumber} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Manufacturing Date
            <input className="form-control mt-1" onChange={(e) => setInvDraft((d) => ({ ...d, manufacturingDate: e.target.value }))} required type="date" value={invDraft.manufacturingDate} />
          </label>
          <label className="text-xs font-semibold text-slate-700">Expiry Date
            <input className="form-control mt-1" onChange={(e) => setInvDraft((d) => ({ ...d, expiryDate: e.target.value }))} required type="date" value={invDraft.expiryDate} />
          </label>
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button className="btn-primary" disabled={submitting} type="submit">{submitting ? 'Adding…' : 'Add Inventory & Batch'}</button>
          </div>
        </form>
      )}

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3">
        <label className="text-xs font-semibold text-slate-600">
          Search medicines
          <div className="relative mt-1.5">
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              className="form-control pl-9"
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Name, generic, manufacturer..."
              type="search"
              value={search}
            />
          </div>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Category
          <select
            className="form-control mt-1.5"
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
            value={categoryFilter}
          >
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Stock status
          <select
            className="form-control mt-1.5"
            onChange={(e) => {
              setPage(1);
              setStockFilter(e.target.value);
            }}
            value={stockFilter}
          >
            <option value="all">All statuses</option>
            <option value="in_stock">In stock</option>
            <option value="low_stock">Low stock</option>
            <option value="out_of_stock">Out of stock</option>
          </select>
        </label>
      </div>

      {loading && <SkeletonList count={4} />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
      )}
      {!loading && !error && items.length === 0 && (
        <EmptyState title="No medicines match your filters" message="Try clearing filters or add a new medicine to your pharmacy inventory." />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Medicine</th>
                <th className="px-4 py-3">Category & Form</th>
                <th className="px-4 py-3">Available / Min</th>
                <th className="px-4 py-3">Nearest Batch & Expiry</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const badge = badgeForStock(item.stockStatus);
                return (
                  <tr className="hover:bg-slate-50/70" key={item._id}>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#102a43]">{item.medicineId?.brandName}</p>
                      <p className="text-xs capitalize text-slate-500">
                        {item.medicineId?.genericName} · {item.medicineId?.strength || 'Standard'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 capitalize text-slate-600">
                      <p>{item.medicineId?.category || 'Uncategorized'}</p>
                      <p className="text-xs text-slate-500">{item.medicineId?.form} · {item.medicineId?.manufacturer || '—'}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#102a43]">{item.availableQuantity} units</p>
                      <p className="text-xs text-slate-500">Min: {item.lowStockThreshold} · Reserved: {item.reservedQuantity}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <p>{item.batchSummary?.nearestBatchNumber || item.batchNumber || '—'}</p>
                      <p>
                        {item.batchSummary?.nearestExpiryDate || item.expiryDate
                          ? new Date(item.batchSummary?.nearestExpiryDate || item.expiryDate).toLocaleDateString()
                          : 'No expiry recorded'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        className="btn-secondary px-3 py-1.5 text-xs"
                        onClick={() => openDetail(item)}
                        type="button"
                      >
                        <Eye aria-hidden="true" size={13} /> View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Inventory pagination" className="flex items-center justify-between border-t border-slate-200 pt-4">
          <button className="btn-secondary px-4 py-2" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary px-4 py-2" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}

      {detailItem && (
        <div aria-modal="true" className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#102a43]">{detailItem.medicineId?.brandName}</h2>
                <p className="text-sm capitalize text-slate-600">
                  {detailItem.medicineId?.genericName} · {detailItem.medicineId?.strength} · {detailItem.medicineId?.form}
                </p>
              </div>
              <button aria-label="Close medicine details" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setDetailItem(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-500">Manufacturer / Brand</dt><dd className="font-semibold text-slate-800">{detailItem.medicineId?.manufacturer || '—'}</dd></div>
              <div><dt className="text-xs text-slate-500">Category</dt><dd className="font-semibold text-slate-800">{detailItem.medicineId?.category || '—'}</dd></div>
              <div><dt className="text-xs text-slate-500">Available / Total</dt><dd className="font-semibold text-slate-800">{detailItem.availableQuantity} / {detailItem.quantity}</dd></div>
              <div><dt className="text-xs text-slate-500">Minimum Stock Level</dt><dd className="font-semibold text-slate-800">{detailItem.lowStockThreshold}</dd></div>
              <div><dt className="text-xs text-slate-500">Unit Price</dt><dd className="font-semibold text-slate-800">{detailItem.price}</dd></div>
              <div><dt className="text-xs text-slate-500">Prescription Required</dt><dd className="font-semibold text-slate-800">{detailItem.medicineId?.requiresPrescription ? 'Yes' : 'No'}</dd></div>
              {detailItem.medicineId?.description && (
                <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Description</dt><dd className="text-slate-700">{detailItem.medicineId.description}</dd></div>
              )}
            </dl>
            <h3 className="mt-5 font-bold text-[#102a43]">Batches</h3>
            {detailBatches.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No separate batch records linked yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
                {detailBatches.map((b) => (
                  <li className="flex items-center justify-between gap-3 py-2.5 text-xs" key={b._id}>
                    <span><strong>{b.batchNumber}</strong> · {b.quantity} units · Exp {new Date(b.expiryDate).toLocaleDateString()}</span>
                    <span className="capitalize font-semibold text-slate-600">{b.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
