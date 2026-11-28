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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102a43]">Stock Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Adjust quantities with reasons, manage minimum stock levels, and inspect per-item stock history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link className="btn-secondary px-4 py-2.5 text-sm" to="/pharmacy/batches">
            <CalendarClock aria-hidden="true" size={16} /> Batch Management
          </Link>
          <div className="relative w-full sm:w-64">
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              className="form-control py-2.5 pl-9 text-sm"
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
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Medicine</th>
                  <th className="px-4 py-3.5 font-semibold">Available / Total</th>
                  <th className="px-4 py-3.5 font-semibold">Reserved</th>
                  <th className="px-4 py-3.5 font-semibold">Min Level</th>
                  <th className="px-4 py-3.5 font-semibold">Unit Price</th>
                  <th className="px-4 py-3.5 font-semibold">Visibility</th>
                  <th className="px-4 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr className="hover:bg-slate-50/70" key={item._id}>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#102a43]">{item.medicineId?.brandName}</p>
                      <p className="text-xs capitalize text-slate-500">
                        {item.medicineId?.genericName} · {item.medicineId?.strength || item.medicineId?.form}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#102a43]">
                      {item.availableQuantity} <span className="text-xs font-normal text-slate-400">/ {item.quantity}</span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{item.reservedQuantity}</td>
                    <td className="px-4 py-3.5 text-slate-600">{item.lowStockThreshold ?? 10}</td>
                    <td className="px-4 py-3.5 text-slate-700">{item.price}</td>
                    <td className="px-4 py-3.5">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        item.isAvailable ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {item.isAvailable ? 'Available' : 'Hidden'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button className="btn-primary px-2.5 py-1.5 text-xs" onClick={() => openAdjust(item, 'increase')} type="button">
                          <ArrowUpCircle aria-hidden="true" size={13} /> Add
                        </button>
                        <button className="btn-secondary px-2.5 py-1.5 text-xs" disabled={item.availableQuantity <= 0} onClick={() => openAdjust(item, 'decrease')} type="button">
                          <ArrowDownCircle aria-hidden="true" size={13} /> Deduct
                        </button>
                        <button className="btn-secondary px-2.5 py-1.5 text-xs" onClick={() => openSettings(item)} type="button">
                          <SlidersHorizontal aria-hidden="true" size={13} /> Threshold
                        </button>
                        <button className="btn-secondary px-2.5 py-1.5 text-xs" onClick={() => openHistory(item)} type="button">
                          <History aria-hidden="true" size={13} /> History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-slate-100 md:hidden">
            {items.map((item) => (
              <article className="space-y-2 p-4" key={item._id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#102a43]">{item.medicineId?.brandName}</p>
                    <p className="text-xs text-slate-500">
                      Available: <strong>{item.availableQuantity}</strong> / {item.quantity} · Min: {item.lowStockThreshold ?? 10}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-700">{item.price}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => openAdjust(item, 'increase')} type="button">Add</button>
                  <button className="btn-secondary px-3 py-1.5 text-xs" disabled={item.availableQuantity <= 0} onClick={() => openAdjust(item, 'decrease')} type="button">Deduct</button>
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => openSettings(item)} type="button">Settings</button>
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => openHistory(item)} type="button">History</button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustModal && (
        <div aria-modal="true" className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <form className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl" onSubmit={submitAdjustment}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#102a43]">
                {adjustAction === 'increase' ? 'Add Stock' : 'Decrease Stock'} · {adjustModal.medicineId?.brandName}
              </h2>
              <button aria-label="Close modal" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" onClick={() => setAdjustModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              Quantity
              <input className="form-control mt-1.5" max={adjustAction === 'decrease' ? adjustModal.availableQuantity : 100000} min={1} onChange={(e) => setAdjustQty(e.target.value)} required type="number" value={adjustQty} />
            </label>
            {batchesForItem.length > 0 && (
              <label className="block text-sm font-semibold text-slate-700">
                Target Batch (optional — defaults to FEFO / latest active)
                <select className="form-control mt-1.5" onChange={(e) => setSelectedBatchId(e.target.value)} value={selectedBatchId}>
                  <option value="">Automatic batch selection</option>
                  {batchesForItem.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.batchNumber} ({b.quantity} units · Exp {new Date(b.expiryDate).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block text-sm font-semibold text-slate-700">
              Adjustment Reason / Notes
              <input className="form-control mt-1.5" maxLength={200} onChange={(e) => setAdjustNotes(e.target.value)} placeholder="e.g. Supplier restock or damaged unit removal" required value={adjustNotes} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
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
        <div aria-modal="true" className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <form className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl" onSubmit={submitSettings}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#102a43]">Stock Settings · {settingsModal.medicineId?.brandName}</h2>
              <button aria-label="Close modal" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" onClick={() => setSettingsModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              Minimum Stock Level
              <input className="form-control mt-1.5" min={0} onChange={(e) => setSettingsDraft((d) => ({ ...d, lowStockThreshold: e.target.value }))} required type="number" value={settingsDraft.lowStockThreshold} />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Unit Price
              <input className="form-control mt-1.5" min={0} onChange={(e) => setSettingsDraft((d) => ({ ...d, price: e.target.value }))} required step="0.01" type="number" value={settingsDraft.price} />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Catalog Availability
              <select className="form-control mt-1.5" onChange={(e) => setSettingsDraft((d) => ({ ...d, isAvailable: e.target.value }))} value={settingsDraft.isAvailable}>
                <option value="true">Available</option>
                <option value="false">Unavailable</option>
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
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
        <div aria-modal="true" className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#102a43]">Stock History · {historyModal.medicineId?.brandName}</h2>
              <button aria-label="Close modal" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" onClick={() => setHistoryModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            {historyLoading ? (
              <div className="mt-4"><SkeletonList count={3} /></div>
            ) : historyEvents.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No stock movement events recorded yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 text-xs">
                {historyEvents.map((ev) => (
                  <li className="flex items-start justify-between gap-3 py-3" key={ev._id}>
                    <div>
                      <p className="font-semibold capitalize text-[#102a43]">
                        {ev.type.replaceAll('_', ' ')} ({ev.quantityDelta > 0 ? `+${ev.quantityDelta}` : ev.quantityDelta})
                      </p>
                      <p className="mt-0.5 text-slate-500">
                        Qty after: {ev.quantityAfter}{ev.notes ? ` · ${ev.notes}` : ''}
                      </p>
                    </div>
                    <time className="shrink-0 text-slate-400">{new Date(ev.createdAt).toLocaleString()}</time>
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
