import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Edit3,
  Eye,
  PackagePlus,
  Pill,
  Plus,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

const forms = ['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'];

function badgeForStock(status) {
  if (status === 'out_of_stock') return { label: 'Out of stock', cls: 'cs-tone-rose' };
  if (status === 'low_stock') return { label: 'Low stock', cls: 'cs-tone-amber' };
  return { label: 'In stock', cls: 'cs-tone-teal' };
}

const emptyMedDraft = {
  brandName: '',
  genericName: '',
  strength: '',
  form: 'tablet',
  manufacturer: '',
  category: '',
  description: '',
  requiresPrescription: true,
};

export function MedicineInventorySection({ onToast, refreshSignal = 0 }) {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ totalItems: 0, inStockCount: 0, lowStockCount: 0, outOfStockCount: 0 });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [catalogMedicines, setCatalogMedicines] = useState([]);
  const [medicineModalOpen, setMedicineModalOpen] = useState(false);
  const [editingMedicineId, setEditingMedicineId] = useState('');
  const [inventoryModalOpen, setInventoryModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState(null);
  const [detailBatches, setDetailBatches] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [medDraft, setMedDraft] = useState(emptyMedDraft);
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
        if (data.data.summary) setSummary(data.data.summary);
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

  const categorySet = new Set();
  catalogMedicines.forEach((m) => {
    if (m.category) categorySet.add(m.category);
  });
  const categories = [...categorySet].sort();

  function openNewMedicineModal() {
    setEditingMedicineId('');
    setMedDraft(emptyMedDraft);
    setMedicineModalOpen(true);
  }

  function openEditMedicineModal(medicine) {
    setEditingMedicineId(medicine._id);
    setMedDraft({
      brandName: medicine.brandName || '',
      genericName: medicine.genericName || '',
      strength: medicine.strength || '',
      form: medicine.form || 'tablet',
      manufacturer: medicine.manufacturer || '',
      category: medicine.category || '',
      description: medicine.description || '',
      requiresPrescription: Boolean(medicine.requiresPrescription),
    });
    setMedicineModalOpen(true);
  }

  async function saveMedicine(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      if (editingMedicineId) {
        await withAuthRefresh(() => api.put(`/medicines/${editingMedicineId}`, medDraft));
        onToast({ type: 'success', message: `${medDraft.brandName} updated in catalog.` });
      } else {
        await withAuthRefresh(() => api.post('/medicines', medDraft));
        onToast({ type: 'success', message: `${medDraft.brandName} added to pharmacy catalog.` });
      }
      setMedicineModalOpen(false);
      setEditingMedicineId('');
      setMedDraft(emptyMedDraft);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not save medicine details.') });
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
      onToast({ type: 'success', message: 'Medicine stocked into pharmacy inventory.' });
      setInvDraft({
        medicineId: '',
        quantity: '',
        price: '',
        lowStockThreshold: '10',
        batchNumber: '',
        manufacturingDate: '',
        expiryDate: '',
      });
      setInventoryModalOpen(false);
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

  const statCards = [
    { label: 'Total Listed Medicines', value: summary.totalItems, icon: Pill, tone: 'cs-tone-teal' },
    { label: 'In Stock', value: summary.inStockCount, icon: CheckCircle2, tone: 'cs-tone-blue' },
    { label: 'Low Stock', value: summary.lowStockCount, icon: AlertTriangle, tone: 'cs-tone-amber' },
    { label: 'Out of Stock', value: summary.outOfStockCount, icon: XCircle, tone: 'cs-tone-rose' },
  ];

  return (
    <div className="cs-page-stack">
      {/* Header + Action Buttons */}
      <div className="cs-flex-between-start">
        <div>
          <h1 className="cs-portal-h1">Medicine Inventory</h1>
          <p className="cs-copy-slate">
            Search catalog medicines, filter by category or stock status, inspect batch expiry, and add medicines via modal dialogs.
          </p>
        </div>
        <div className="cs-page-actions">
          <button className="btn-secondary cs-btn-pad" onClick={() => setInventoryModalOpen(true)} type="button">
            <PackagePlus aria-hidden="true" size={16} /> Stock Existing Medicine
          </button>
          <button className="btn-primary cs-btn-pad" onClick={openNewMedicineModal} type="button">
            <Plus aria-hidden="true" size={16} /> Add Medicine
          </button>
        </div>
      </div>

      {/* Inventory Statistics */}
      <section aria-label="Inventory statistics" className="cs-stat-grid-4">
        {statCards.map(({ label, value, icon: Icon, tone }) => (
          <article className="cs-stat-card" key={label}>
            <div className="cs-stat-card-top">
              <span className={`cs-stat-tile cs-stat-tile--sm ${tone}`}>
                <Icon aria-hidden="true" size={19} />
              </span>
              <Boxes aria-hidden="true" className="cs-ph-tile-muted" size={17} />
            </div>
            <p className="cs-stat-label cs-mt-4">{label}</p>
            <p className="cs-stat-value cs-stat-value--md">{value ?? 0}</p>
          </article>
        ))}
      </section>

      {/* Search & Filters */}
      <div className="cs-filter-card-grid-3">
        <label className="cs-filter-label">
          Search medicines
          <div className="cs-search-icon-wrap cs-form-control-mt">
            <Search aria-hidden="true" className="cs-search-icon-svg" size={15} />
            <input
              className="form-control cs-input-search-sm"
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Medicine name, generic, or brand..."
              type="search"
              value={search}
            />
          </div>
        </label>
        <label className="cs-filter-label">
          Category
          <select
            className="form-control cs-form-control-mt"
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
        <label className="cs-filter-label">
          Stock status
          <select
            className="form-control cs-form-control-mt"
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
        <EmptyState title="No medicines match your filters" message="Adjust your filters or use Add Medicine / Stock Existing Medicine." />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="cs-ph-table-card">
          <div className="cs-ph-table-wrap">
            <table className="cs-ph-table cs-ph-table--inventory">
              <thead>
                <tr>
                  <th>Medicine Name</th>
                  <th>Generic Name</th>
                  <th>Brand</th>
                  <th>Strength</th>
                  <th>Category</th>
                  <th>Available Stock</th>
                  <th>Batch</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th className="cs-ph-th-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const badge = badgeForStock(item.stockStatus);
                  const med = item.medicineId || {};
                  const batchNum = item.batchSummary?.nearestBatchNumber || item.batchNumber || '—';
                  const expDate = item.batchSummary?.nearestExpiryDate || item.expiryDate;
                  return (
                    <tr key={item._id}>
                      <td>
                        <p className="cs-card-title-navy">{med.brandName}</p>
                        <p className="cs-booking-id cs-caps">{med.form}</p>
                      </td>
                      <td className="cs-ph-td-caps">{med.genericName || '—'}</td>
                      <td className="cs-ph-td-muted">{med.manufacturer || '—'}</td>
                      <td className="cs-ph-td-muted">{med.strength || '—'}</td>
                      <td className="cs-ph-td-muted">{med.category || 'General'}</td>
                      <td>
                        <span className="cs-card-title-navy">{item.availableQuantity}</span>
                        <span className="cs-ph-td-sub"> / min {item.lowStockThreshold ?? 10}</span>
                      </td>
                      <td className="cs-ph-mono-id">{batchNum}</td>
                      <td className="cs-ph-td-xs">
                        {expDate ? new Date(expDate).toLocaleDateString() : '—'}
                      </td>
                      <td>
                        <span className={`cs-pill cs-pill--lg ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="cs-ph-td-right">
                        <div className="cs-ph-inline-actions cs-ph-inline-actions--nowrap">
                          <button
                            className="btn-secondary cs-btn-tiny-pad"
                            onClick={() => openDetail(item)}
                            type="button"
                          >
                            <Eye aria-hidden="true" size={13} /> View
                          </button>
                          {med.pharmacyId && (
                            <button
                              className="btn-secondary cs-btn-tiny-pad"
                              onClick={() => openEditMedicineModal(med)}
                              type="button"
                            >
                              <Edit3 aria-hidden="true" size={13} /> Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="cs-ph-mobile-list">
            {items.map((item) => {
              const badge = badgeForStock(item.stockStatus);
              const med = item.medicineId || {};
              const expDate = item.batchSummary?.nearestExpiryDate || item.expiryDate;
              return (
                <article className="cs-ph-mobile-item" key={item._id}>
                  <div className="cs-doctor-mobile-top">
                    <div>
                      <p className="cs-card-title-navy">{med.brandName}</p>
                      <p className="cs-lab-test-meta cs-m-0">
                        {med.genericName} · {med.strength || 'Standard'} · {med.category || 'General'}
                      </p>
                    </div>
                    <span className={`cs-pill cs-pill--lg ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="cs-ph-note-xs cs-m-0">
                    Available: <strong>{item.availableQuantity}</strong> · Batch: {item.batchSummary?.nearestBatchNumber || item.batchNumber || '—'} · Exp: {expDate ? new Date(expDate).toLocaleDateString() : '—'}
                  </p>
                  <div className="cs-page-actions cs-mt-1">
                    <button className="btn-secondary cs-btn-compact-pad" onClick={() => openDetail(item)} type="button">
                      View Details
                    </button>
                    {med.pharmacyId && (
                      <button className="btn-secondary cs-btn-compact-pad" onClick={() => openEditMedicineModal(med)} type="button">
                        Edit
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label="Inventory pagination" className="cs-border-pagination">
          <button className="btn-secondary cs-btn-xs-pad" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">
            <ArrowLeft size={15} /> Previous
          </button>
          <p className="cs-pagination-copy">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary cs-btn-xs-pad" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} type="button">
            Next <ArrowRight size={15} />
          </button>
        </nav>
      )}

      {/* Add / Edit Medicine Modal */}
      {medicineModalOpen && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <form className="cs-modal-card cs-modal-card--2xl" onSubmit={saveMedicine}>
            <div className="cs-ph-modal-head">
              <div>
                <h2 className="cs-section-heading-navy">
                  {editingMedicineId ? 'Edit Medicine' : 'Add New Medicine'}
                </h2>
                <p className="cs-record-meta">Entries added here belong to your assigned pharmacy catalog.</p>
              </div>
              <button aria-label="Close modal" className="cs-modal-close" onClick={() => setMedicineModalOpen(false)} type="button">
                <X size={18} />
              </button>
            </div>
            <div className="cs-doctor-form-grid-2 cs-mt-5">
              <label className="cs-filter-label">Medicine Name
                <input className="form-control cs-mt-1" maxLength={100} onChange={(e) => setMedDraft((d) => ({ ...d, brandName: e.target.value }))} required value={medDraft.brandName} />
              </label>
              <label className="cs-filter-label">Generic Name
                <input className="form-control cs-mt-1" maxLength={100} onChange={(e) => setMedDraft((d) => ({ ...d, genericName: e.target.value }))} required value={medDraft.genericName} />
              </label>
              <label className="cs-filter-label">Brand / Manufacturer
                <input className="form-control cs-mt-1" maxLength={100} onChange={(e) => setMedDraft((d) => ({ ...d, manufacturer: e.target.value }))} value={medDraft.manufacturer} />
              </label>
              <label className="cs-filter-label">Category
                <input className="form-control cs-mt-1" maxLength={80} onChange={(e) => setMedDraft((d) => ({ ...d, category: e.target.value }))} placeholder="e.g. Antibiotic" value={medDraft.category} />
              </label>
              <label className="cs-filter-label">Strength
                <input className="form-control cs-mt-1" maxLength={40} onChange={(e) => setMedDraft((d) => ({ ...d, strength: e.target.value }))} placeholder="e.g. 500 mg" value={medDraft.strength} />
              </label>
              <label className="cs-filter-label">Dosage Form
                <select className="form-control cs-mt-1" onChange={(e) => setMedDraft((d) => ({ ...d, form: e.target.value }))} value={medDraft.form}>
                  {forms.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </label>
              <label className="cs-filter-label cs-col-span-full-sm">Description
                <textarea className="form-control cs-mt-1 cs-textarea-sm" maxLength={500} onChange={(e) => setMedDraft((d) => ({ ...d, description: e.target.value }))} value={medDraft.description} />
              </label>
              <label className="cs-checkbox-label cs-checkbox-label--xs cs-col-span-full-sm">
                <input checked={medDraft.requiresPrescription} onChange={(e) => setMedDraft((d) => ({ ...d, requiresPrescription: e.target.checked }))} type="checkbox" />
                Prescription required
              </label>
            </div>
            <div className="cs-modal-footer">
              <button className="btn-secondary" onClick={() => setMedicineModalOpen(false)} type="button">Cancel</button>
              <button className="btn-primary" disabled={submitting} type="submit">
                {submitting ? 'Saving…' : editingMedicineId ? 'Save Changes' : 'Add Medicine'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Existing Medicine Modal */}
      {inventoryModalOpen && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <form className="cs-modal-card cs-modal-card--2xl" onSubmit={addInventoryListing}>
            <div className="cs-ph-modal-head">
              <div>
                <h2 className="cs-section-heading-navy">Stock Medicine into Inventory</h2>
                <p className="cs-record-meta">Link a catalog medicine with initial batch, expiry, price, and threshold.</p>
              </div>
              <button aria-label="Close modal" className="cs-modal-close" onClick={() => setInventoryModalOpen(false)} type="button">
                <X size={18} />
              </button>
            </div>
            <div className="cs-doctor-form-grid-2 cs-mt-5">
              <label className="cs-filter-label cs-col-span-full-sm">Select Medicine
                <select className="form-control cs-mt-1" onChange={(e) => setInvDraft((d) => ({ ...d, medicineId: e.target.value }))} required value={invDraft.medicineId}>
                  <option value="">Choose medicine</option>
                  {catalogMedicines.map((m) => (
                    <option key={m._id} value={m._id}>{m.brandName} · {m.genericName} {m.strength || ''}</option>
                  ))}
                </select>
              </label>
              <label className="cs-filter-label">Initial Quantity
                <input className="form-control cs-mt-1" min={0} onChange={(e) => setInvDraft((d) => ({ ...d, quantity: e.target.value }))} required type="number" value={invDraft.quantity} />
              </label>
              <label className="cs-filter-label">Unit Price
                <input className="form-control cs-mt-1" min={0} onChange={(e) => setInvDraft((d) => ({ ...d, price: e.target.value }))} required step="0.01" type="number" value={invDraft.price} />
              </label>
              <label className="cs-filter-label">Minimum Stock Level
                <input className="form-control cs-mt-1" min={0} onChange={(e) => setInvDraft((d) => ({ ...d, lowStockThreshold: e.target.value }))} type="number" value={invDraft.lowStockThreshold} />
              </label>
              <label className="cs-filter-label">Batch Number
                <input className="form-control cs-mt-1" maxLength={80} onChange={(e) => setInvDraft((d) => ({ ...d, batchNumber: e.target.value }))} placeholder="e.g. B-2026-01" required value={invDraft.batchNumber} />
              </label>
              <label className="cs-filter-label">Manufacturing Date
                <input className="form-control cs-mt-1" onChange={(e) => setInvDraft((d) => ({ ...d, manufacturingDate: e.target.value }))} required type="date" value={invDraft.manufacturingDate} />
              </label>
              <label className="cs-filter-label">Expiry Date
                <input className="form-control cs-mt-1" onChange={(e) => setInvDraft((d) => ({ ...d, expiryDate: e.target.value }))} required type="date" value={invDraft.expiryDate} />
              </label>
            </div>
            <div className="cs-modal-footer">
              <button className="btn-secondary" onClick={() => setInventoryModalOpen(false)} type="button">Cancel</button>
              <button className="btn-primary" disabled={submitting} type="submit">
                {submitting ? 'Adding…' : 'Add to Inventory'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Medicine Details Modal */}
      {detailItem && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <div className="cs-modal-card cs-modal-card--2xl">
            <div className="cs-ph-modal-head cs-ph-modal-head--start">
              <div>
                <h2 className="cs-section-heading-navy">{detailItem.medicineId?.brandName}</h2>
                <p className="cs-ph-list-meta cs-m-0">
                  {detailItem.medicineId?.genericName} · {detailItem.medicineId?.strength} · {detailItem.medicineId?.form}
                </p>
              </div>
              <button aria-label="Close medicine details" className="cs-modal-close" onClick={() => setDetailItem(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <dl className="cs-shared-record-dl cs-mt-4">
              <div><dt className="cs-ph-dt-xs">Manufacturer / Brand</dt><dd className="cs-ph-dd-bold">{detailItem.medicineId?.manufacturer || '—'}</dd></div>
              <div><dt className="cs-ph-dt-xs">Category</dt><dd className="cs-ph-dd-bold">{detailItem.medicineId?.category || '—'}</dd></div>
              <div><dt className="cs-ph-dt-xs">Available / Total</dt><dd className="cs-ph-dd-bold">{detailItem.availableQuantity} / {detailItem.quantity}</dd></div>
              <div><dt className="cs-ph-dt-xs">Minimum Stock Level</dt><dd className="cs-ph-dd-bold">{detailItem.lowStockThreshold}</dd></div>
              <div><dt className="cs-ph-dt-xs">Unit Price</dt><dd className="cs-ph-dd-bold">{detailItem.price}</dd></div>
              <div><dt className="cs-ph-dt-xs">Prescription Required</dt><dd className="cs-ph-dd-bold">{detailItem.medicineId?.requiresPrescription ? 'Yes' : 'No'}</dd></div>
              {detailItem.medicineId?.description && (
                <div className="cs-col-span-full-sm"><dt className="cs-ph-dt-xs">Description</dt><dd className="cs-ph-dl-desc">{detailItem.medicineId.description}</dd></div>
              )}
            </dl>
            <h3 className="cs-card-title-navy cs-mt-5">Linked Batches</h3>
            {detailBatches.length === 0 ? (
              <p className="cs-lab-wait-note cs-mt-2">No batch records linked yet.</p>
            ) : (
              <ul className="cs-divide-list-bordered cs-mt-2">
                {detailBatches.map((b) => (
                  <li className="cs-divide-item cs-divide-row-item" key={b._id}>
                    <span className="cs-ph-td-xs"><strong>{b.batchNumber}</strong> · {b.quantity} units · Exp {new Date(b.expiryDate).toLocaleDateString()}</span>
                    <span className="cs-portal-pagination-label cs-caps">{b.status}</span>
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
