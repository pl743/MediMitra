import { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, History, Search } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../../services/api.js';

export function StockManagementSection({ onToast, refreshSignal = 0 }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [savingId, setSavingId] = useState('');

  const [adjustModal, setAdjustModal] = useState(null);
  const [adjustAction, setAdjustAction] = useState('increase');
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [batchesForItem, setBatchesForItem] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');

  const [historyMap, setHistoryMap] = useState({});
  const [openHistoryId, setOpenHistoryId] = useState('');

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

  async function updateSettings(item, formData) {
    setSavingId(item._id);
    try {
      await withAuthRefresh(() =>
        api.put(`/inventory/${item._id}`, {
          price: Number(formData.get('price')),
          lowStockThreshold: Number(formData.get('lowStockThreshold')),
          isAvailable: formData.get('isAvailable') === 'true',
        })
      );
      onToast({ type: 'success', message: `${item.medicineId?.brandName} settings saved.` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      onToast({ type: 'error', message: getApiErrorMessage(err, 'Could not update inventory settings.') });
    } finally {
      setSavingId('');
    }
  }

  async function toggleHistory(inventoryId) {
    if (openHistoryId === inventoryId) {
      setOpenHistoryId('');
      return;
    }
    setOpenHistoryId(inventoryId);
    try {
      const { data } = await withAuthRefresh(() => api.get(`/inventory/${inventoryId}/history`, { params: { limit: 15 } }));
      setHistoryMap((prev) => ({ ...prev, [inventoryId]: data.data.events || [] }));
    } catch {
      setHistoryMap((prev) => ({ ...prev, [inventoryId]: [] }));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Stock Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Increase or decrease stock safely against reserved quantities, update thresholds, and audit stock movements.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input
            className="form-control pl-9"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search stock..."
            type="search"
            value={search}
          />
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
        <div className="grid gap-4 xl:grid-cols-2">
          {items.map((item) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={item._id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-[#102a43]">{item.medicineId?.brandName}</h2>
                  <p className="text-xs capitalize text-slate-500">
                    {item.medicineId?.genericName} · {item.medicineId?.strength} · {item.medicineId?.form}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn-primary px-3 py-1.5 text-xs"
                    onClick={() => openAdjust(item, 'increase')}
                    type="button"
                  >
                    <ArrowUpCircle aria-hidden="true" size={14} /> Increase
                  </button>
                  <button
                    className="btn-secondary px-3 py-1.5 text-xs"
                    disabled={item.availableQuantity <= 0}
                    onClick={() => openAdjust(item, 'decrease')}
                    type="button"
                  >
                    <ArrowDownCircle aria-hidden="true" size={14} /> Decrease
                  </button>
                </div>
              </div>

              <p className="mt-3 text-sm font-medium text-slate-700">
                Available: <strong>{item.availableQuantity}</strong> / Total: {item.quantity} ({item.reservedQuantity} reserved)
              </p>

              <form
                className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  updateSettings(item, new FormData(e.currentTarget));
                }}
              >
                <label className="text-xs font-semibold text-slate-600">
                  Unit price
                  <input className="form-control mt-1 py-2 text-xs" defaultValue={item.price} min={0} name="price" required step="0.01" type="number" />
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Min threshold
                  <input className="form-control mt-1 py-2 text-xs" defaultValue={item.lowStockThreshold} min={0} name="lowStockThreshold" required type="number" />
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Visibility
                  <select className="form-control mt-1 py-2 text-xs" defaultValue={String(item.isAvailable)} name="isAvailable">
                    <option value="true">Available</option>
                    <option value="false">Unavailable</option>
                  </select>
                </label>
                <button className="btn-secondary self-end py-2 text-xs" disabled={savingId === item._id} type="submit">
                  {savingId === item._id ? 'Saving…' : 'Save'}
                </button>
              </form>

              <div className="mt-3 flex justify-end">
                <button className="quiet-link inline-flex items-center gap-1 text-xs" onClick={() => toggleHistory(item._id)} type="button">
                  <History size={13} /> {openHistoryId === item._id ? 'Hide stock log' : 'View stock log'}
                </button>
              </div>

              {openHistoryId === item._id && (
                <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  {(historyMap[item._id] || []).map((ev) => (
                    <li className="flex justify-between gap-2" key={ev._id}>
                      <span className="capitalize">
                        {ev.type.replaceAll('_', ' ')} ({ev.quantityDelta > 0 ? `+${ev.quantityDelta}` : ev.quantityDelta})
                        {ev.notes ? ` · ${ev.notes}` : ''}
                      </span>
                      <time>{new Date(ev.createdAt).toLocaleString()}</time>
                    </li>
                  ))}
                  {historyMap[item._id]?.length === 0 && <li>No stock events recorded yet.</li>}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}

      {adjustModal && (
        <div aria-modal="true" className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <form className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl" onSubmit={submitAdjustment}>
            <h2 className="text-lg font-bold text-[#102a43]">
              {adjustAction === 'increase' ? 'Increase Stock' : 'Decrease Stock'} · {adjustModal.medicineId?.brandName}
            </h2>
            <label className="block text-sm font-semibold text-slate-700">
              Quantity
              <input className="form-control mt-1.5" max={adjustAction === 'decrease' ? adjustModal.availableQuantity : 100000} min={1} onChange={(e) => setAdjustQty(e.target.value)} required type="number" value={adjustQty} />
            </label>
            {batchesForItem.length > 0 && (
              <label className="block text-sm font-semibold text-slate-700">
                Target Batch (optional — defaults to FEFO/latest active)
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
              Reason / Notes
              <input className="form-control mt-1.5" maxLength={200} onChange={(e) => setAdjustNotes(e.target.value)} placeholder="e.g. Supplier delivery or physical audit" value={adjustNotes} />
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
    </div>
  );
}
