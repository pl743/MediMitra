import { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, CalendarClock, History, Search, SlidersHorizontal, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

export function StockManagementSection({ onToast, refreshSignal = 0 }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [savingId, setSavingId] = useState('');

  // Adjust Stock Modal
  const [adjustModal, setAdjustModal] = useState(null);
  const [adjustAction, setAdjustAction] = useState('increase');
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [batchesForItem, setBatchesForItem] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');

  // Settings Modal (min threshold, price, availability)
  const [settingsModal, setSettingsModal] = useState(null);
  const [settingsDraft, setSettingsDraft] = useState({ price: '', lowStockThreshold: '10', isAvailable: 'true' });

  // History Modal
  const [historyModal, setHistoryModal] = useState(null);
  const [historyEvents, setHistoryEvents] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/pharmacy/inventory', { params: { q: search.trim() || undefined, page: 1, limit: 50 } }))
      .then(({ data }) => {
        if (active) {
          setItems(data.data.items || []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Stock records could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, reloadKey, refreshSignal]);

  async function openAdjust(item, action) {
    setAdjustModal(item);
    setAdjustAction(action);
    setAdjustQty('5');
    setAdjustNotes('');
    setSelectedBatchId('');
    try {
      const { data } = await withAuthRefresh(() =>
        api.get('/pharmacy/batches', { params: { medicineId: item.medicineId?._id, filter: 'active', limit: 50 } })
      );
      setBatchesForItem(data.data.batches || []);
    } catch {
      setBatchesForItem([]);
    }
  }

  async function submitAdjustment(event) {
    event.preventDefault();
    if (!adjustModal) return;
    setSavingId(adjustModal._id);
    try {
      await withAuthRefresh(() =>
        api.post(`/pharmacy/inventory/${adjustModal._id}/adjust`, {
          action: adjustAction,
          quantity: Number(adjustQty),
          ...(selectedBatchId ? { batchId: selectedBatchId } : {}),
          notes: adjustNotes.trim() || undefined,
        })
      );
      onToast({
        type: 'success',
        message: `Stock ${adjustAction === 'increase' ? 'increased' : 'decreased'} for ${adjustModal.medicineId?.brandName}.`,
      });
      setAdjustModal(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Stock adjustment failed.') });
    } finally {
      setSavingId('');
    }
  }

  function openSettings(item) {
    setSettingsModal(item);
    setSettingsDraft({
      price: String(item.price ?? 0),
      lowStockThreshold: String(item.lowStockThreshold ?? 10),
      isAvailable: String(item.isAvailable ?? true),
    });
  }

  async function submitSettings(event) {
    event.preventDefault();
    if (!settingsModal) return;
    setSavingId(settingsModal._id);
    try {
      await withAuthRefresh(() =>
        api.put(`/inventory/${settingsModal._id}`, {
          price: Number(settingsDraft.price),
          lowStockThreshold: Number(settingsDraft.lowStockThreshold),
          isAvailable: settingsDraft.isAvailable === 'true',
        })
      );
      onToast({ type: 'success', message: `${settingsModal.medicineId?.brandName} stock settings saved.` });
      setSettingsModal(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not update inventory settings.') });
    } finally {
      setSavingId('');
    }
  }

  async function openHistory(item) {
    setHistoryModal(item);
    setHistoryLoading(true);
    try {
      const { data } = await withAuthRefresh(() => api.get(`/inventory/${item._id}/history`, { params: { limit: 25 } }));
      setHistoryEvents(data.data.events || []);
    } catch {
      setHistoryEvents([]);
    } finally {
      setHistoryLoading(false);
    }
  }

  return (
    <div className="cs-page-stack">
      <div className="cs-flex-between-end">
        <div>
          <h1 className="cs-portal-h1">Stock Management</h1>
          <p className="cs-copy-slate">
            Adjust quantities with reasons, manage minimum stock levels, and inspect per-item stock history.
          </p>
        </div>
        <div className="cs-ph-toolbar-right">
          <Link className="btn-secondary cs-btn-pad" to="/pharmacy/batches">
            <CalendarClock aria-hidden="true" size={16} /> Batch Management
          </Link>
          <div className="cs-search-icon-wrap cs-ph-search-md-w">
            <Search aria-hidden="true" className="cs-search-icon-svg" size={15} />
            <input
              className="form-control cs-search-input-padded"
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stock..."
              type="search"
              value={search}
            />
          </div>
        </div>
      </div>

      {loading && <SkeletonList count={4} />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
      )}
      {!loading && !error && items.length === 0 && (
        <EmptyState title="No stock items found" message="Add medicines in Medicine Inventory first to manage their stock." />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="cs-ph-table-card">
          <div className="cs-ph-table-wrap">
            <table className="cs-ph-table cs-ph-table--stock">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Available / Total</th>
                  <th>Reserved</th>
                  <th>Min Level</th>
                  <th>Unit Price</th>
                  <th>Visibility</th>
                  <th className="cs-ph-th-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <p className="cs-card-title-navy">{item.medicineId?.brandName}</p>
                      <p className="cs-lab-test-meta cs-m-0">
                        {item.medicineId?.genericName} · {item.medicineId?.strength || item.medicineId?.form}
                      </p>
                    </td>
                    <td className="cs-ph-td-xs-bold">
                      {item.availableQuantity} <span className="cs-ph-td-sub">/ {item.quantity}</span>
                    </td>
                    <td className="cs-ph-td-muted">{item.reservedQuantity}</td>
                    <td className="cs-ph-td-muted">{item.lowStockThreshold ?? 10}</td>
                    <td className="cs-ph-td-caps">{item.price}</td>
                    <td>
                      <span className={`cs-pill cs-pill--lg ${
                        item.isAvailable ? 'cs-tone-teal' : 'cs-tone-slate'
                      }`}>
                        {item.isAvailable ? 'Available' : 'Hidden'}
                      </span>
                    </td>
                    <td className="cs-ph-td-right">
                      <div className="cs-ph-inline-actions">
                        <button className="btn-primary cs-btn-tiny-pad" onClick={() => openAdjust(item, 'increase')} type="button">
                          <ArrowUpCircle aria-hidden="true" size={13} /> Add
                        </button>
                        <button className="btn-secondary cs-btn-tiny-pad" disabled={item.availableQuantity <= 0} onClick={() => openAdjust(item, 'decrease')} type="button">
                          <ArrowDownCircle aria-hidden="true" size={13} /> Deduct
                        </button>
                        <button className="btn-secondary cs-btn-tiny-pad" onClick={() => openSettings(item)} type="button">
                          <SlidersHorizontal aria-hidden="true" size={13} /> Threshold
                        </button>
                        <button className="btn-secondary cs-btn-tiny-pad" onClick={() => openHistory(item)} type="button">
                          <History aria-hidden="true" size={13} /> History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="cs-ph-mobile-list">
            {items.map((item) => (
              <article className="cs-ph-mobile-item" key={item._id}>
                <div className="cs-doctor-mobile-top">
                  <div>
                    <p className="cs-card-title-navy">{item.medicineId?.brandName}</p>
                    <p className="cs-record-meta">
                      Available: <strong>{item.availableQuantity}</strong> / {item.quantity} · Min: {item.lowStockThreshold ?? 10}
                    </p>
                  </div>
                  <span className="cs-ph-price-label">{item.price}</span>
                </div>
                <div className="cs-page-actions cs-mt-1">
                  <button className="btn-primary cs-btn-compact-pad" onClick={() => openAdjust(item, 'increase')} type="button">Add</button>
                  <button className="btn-secondary cs-btn-compact-pad" disabled={item.availableQuantity <= 0} onClick={() => openAdjust(item, 'decrease')} type="button">Deduct</button>
                  <button className="btn-secondary cs-btn-compact-pad" onClick={() => openSettings(item)} type="button">Settings</button>
                  <button className="btn-secondary cs-btn-compact-pad" onClick={() => openHistory(item)} type="button">History</button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustModal && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <form className="cs-modal-card cs-modal-card--sm" onSubmit={submitAdjustment}>
            <div className="cs-ph-modal-head cs-ph-modal-head--tight">
              <h2 className="cs-section-heading-navy">
                {adjustAction === 'increase' ? 'Add Stock' : 'Decrease Stock'} · {adjustModal.medicineId?.brandName}
              </h2>
              <button aria-label="Close modal" className="cs-modal-close" onClick={() => setAdjustModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <label className="cs-form-label">
              Quantity
              <input className="form-control cs-form-control-mt" max={adjustAction === 'decrease' ? adjustModal.availableQuantity : 100000} min={1} onChange={(e) => setAdjustQty(e.target.value)} required type="number" value={adjustQty} />
            </label>
            {batchesForItem.length > 0 && (
              <label className="cs-form-label">
                Target Batch (optional — defaults to FEFO / latest active)
                <select className="form-control cs-form-control-mt" onChange={(e) => setSelectedBatchId(e.target.value)} value={selectedBatchId}>
                  <option value="">Automatic batch selection</option>
                  {batchesForItem.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.batchNumber} ({b.quantity} units · Exp {new Date(b.expiryDate).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="cs-form-label">
              Adjustment Reason / Notes
              <input className="form-control cs-form-control-mt" maxLength={200} onChange={(e) => setAdjustNotes(e.target.value)} placeholder="e.g. Supplier restock or damaged unit removal" required value={adjustNotes} />
            </label>
            <div className="cs-modal-footer--plain cs-mt-2">
              <button className="btn-secondary" onClick={() => setAdjustModal(null)} type="button">Cancel</button>
              <button className="btn-primary" disabled={Boolean(savingId)} type="submit">
                {savingId ? 'Updating…' : 'Confirm Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Threshold & Settings Modal */}
      {settingsModal && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <form className="cs-modal-card cs-modal-card--sm" onSubmit={submitSettings}>
            <div className="cs-ph-modal-head cs-ph-modal-head--tight">
              <h2 className="cs-section-heading-navy">Stock Settings · {settingsModal.medicineId?.brandName}</h2>
              <button aria-label="Close modal" className="cs-modal-close" onClick={() => setSettingsModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <label className="cs-form-label">
              Minimum Stock Level
              <input className="form-control cs-form-control-mt" min={0} onChange={(e) => setSettingsDraft((d) => ({ ...d, lowStockThreshold: e.target.value }))} required type="number" value={settingsDraft.lowStockThreshold} />
            </label>
            <label className="cs-form-label">
              Unit Price
              <input className="form-control cs-form-control-mt" min={0} onChange={(e) => setSettingsDraft((d) => ({ ...d, price: e.target.value }))} required step="0.01" type="number" value={settingsDraft.price} />
            </label>
            <label className="cs-form-label">
              Catalog Availability
              <select className="form-control cs-form-control-mt" onChange={(e) => setSettingsDraft((d) => ({ ...d, isAvailable: e.target.value }))} value={settingsDraft.isAvailable}>
                <option value="true">Available</option>
                <option value="false">Unavailable</option>
              </select>
            </label>
            <div className="cs-modal-footer--plain cs-mt-2">
              <button className="btn-secondary" onClick={() => setSettingsModal(null)} type="button">Cancel</button>
              <button className="btn-primary" disabled={Boolean(savingId)} type="submit">
                {savingId ? 'Saving…' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock History Modal */}
      {historyModal && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <div className="cs-modal-card cs-modal-card--xl cs-ph-modal-scroll-xl">
            <div className="cs-ph-modal-head cs-ph-modal-head--tight">
              <h2 className="cs-section-heading-navy">Stock History · {historyModal.medicineId?.brandName}</h2>
              <button aria-label="Close modal" className="cs-modal-close" onClick={() => setHistoryModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            {historyLoading ? (
              <div className="cs-mt-4"><SkeletonList count={3} /></div>
            ) : historyEvents.length === 0 ? (
              <p className="cs-lab-wait-note cs-mt-4">No stock movement events recorded yet.</p>
            ) : (
              <ul className="cs-divide-list cs-mt-4">
                {historyEvents.map((ev) => (
                  <li className="cs-divide-item cs-divide-row-item" key={ev._id}>
                    <div>
                      <p className="cs-ph-dd-bold cs-caps">
                        {ev.type.replaceAll('_', ' ')} ({ev.quantityDelta > 0 ? `+${ev.quantityDelta}` : ev.quantityDelta})
                      </p>
                      <p className="cs-ph-stock-row-note">
                        Qty after: {ev.quantityAfter}{ev.notes ? ` · ${ev.notes}` : ''}
                      </p>
                    </div>
                    <time className="cs-lab-booking-id">{new Date(ev.createdAt).toLocaleString()}</time>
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
