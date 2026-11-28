import { useEffect, useMemo, useState } from 'react';
import { FileText, Printer, Search, Send, X } from 'lucide-react';
import { EmptyState, ErrorState, SkeletonList } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function doctorName(prescription) {
  const doctor = prescription.doctorId;
  return doctor ? `Dr. ${doctor.firstName || ''} ${doctor.lastName || ''}`.trim() : 'Your doctor';
}

function downloadPrescriptionSummary(prescription) {
  const lines = [
    'CareSync — Prescription Summary (Read-Only Patient Copy)',
    `Prescribing Doctor: ${doctorName(prescription)}`,
    `Issued At: ${new Date(prescription.issuedAt).toLocaleString()}`,
    `Diagnosis: ${prescription.diagnosis}`,
    '',
    'Prescribed Medicines:',
    ...(prescription.medicines || []).map(
      (m, index) =>
        `${index + 1}. ${m.name} — ${m.dosage} | ${m.frequency} | ${m.duration}${
          m.instructions ? ` (${m.instructions})` : ''
        }`
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `prescription-${prescription._id}.txt`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MyPrescriptionsPage() {
  const { setUser } = useAuth();
  const [prescriptions, setPrescriptions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [pharmacies, setPharmacies] = useState([]);
  const [orderModal, setOrderModal] = useState(null);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState('');
  const [orderPriority, setOrderPriority] = useState('normal');
  const [orderNotes, setOrderNotes] = useState('');
  const [ordering, setOrdering] = useState(false);
  const [orderNotice, setOrderNotice] = useState('');
  const [orderError, setOrderError] = useState('');

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/pharmacy/directory'))
      .then(({ data }) => {
        if (active) setPharmacies(data.data.pharmacies || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/prescriptions/my', { params: { page: 1, limit: 50 } }))
      .then(({ data }) => {
        if (active) {
          setPrescriptions(data.data.prescriptions || []);
          setPagination(data.data.pagination);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) {
          if (requestError.response?.status === 401) setUser(null);
          setError(getApiErrorMessage(requestError, 'Your prescriptions could not be loaded.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey, setUser]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return prescriptions;
    return prescriptions.filter(
      (p) =>
        doctorName(p).toLowerCase().includes(q) ||
        p.diagnosis?.toLowerCase().includes(q) ||
        p.medicines?.some((m) => m.name?.toLowerCase().includes(q))
    );
  }, [prescriptions, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-teal-700">Prescriptions</p>
          <p className="mt-1 text-sm text-slate-500">
            Read-only prescriptions issued to your account by your doctor after a consultation.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            aria-label="Search prescriptions"
            className="form-control py-2.5 pl-10 text-sm"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search doctor, diagnosis, medicine..."
            type="search"
            value={search}
          />
        </div>
      </div>

      {loading && <SkeletonList count={3} />}
      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setReloadKey((key) => key + 1);
          }}
        />
      )}
      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          message="Prescriptions issued after your completed consultations will appear here."
          title="No prescriptions found"
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Showing {filtered.length} of {pagination?.total || prescriptions.length} prescription(s)
          </p>
          <div className="space-y-4">
            {filtered.map((prescription) => (
              <article
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.04)]"
                key={prescription._id}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
                      <FileText aria-hidden="true" size={19} />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-[#102a43]">{doctorName(prescription)}</h2>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                          Read-only
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Issued {new Date(prescription.issuedAt).toLocaleString()}
                        {prescription.appointmentId?.bookingDetails?.slotStartTime
                          ? ` · Consultation ${new Date(
                              prescription.appointmentId.bookingDetails.slotStartTime
                            ).toLocaleDateString()}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      className="btn-primary px-3.5 py-2 text-xs"
                      onClick={() => {
                        setOrderModal(prescription);
                        setOrderError('');
                        setOrderNotes('');
                        setOrderPriority('normal');
                      }}
                      type="button"
                    >
                      <Send aria-hidden="true" size={14} /> Send to Pharmacy
                    </button>
                    <button
                      className="btn-secondary px-3.5 py-2 text-xs"
                      onClick={() => downloadPrescriptionSummary(prescription)}
                      type="button"
                    >
                      <Printer aria-hidden="true" size={14} /> Download Summary
                    </button>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Diagnosis</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{prescription.diagnosis}</p>
                  <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-500">Medicines</h3>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {prescription.medicines.map((medicine) => (
                      <div
                        className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-sm"
                        key={`${medicine.name}-${medicine.dosage}`}
                      >
                        <p className="font-semibold text-[#102a43]">{medicine.name}</p>
                        <p className="mt-1 text-xs font-medium text-teal-800">
                          {medicine.dosage} · {medicine.frequency} · {medicine.duration}
                        </p>
                        {medicine.instructions && (
                          <p className="mt-1.5 text-xs text-slate-600">{medicine.instructions}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {orderNotice && (
        <p className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900" role="status">
          {orderNotice}
        </p>
      )}
      {orderModal && (
        <div aria-modal="true" className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4" role="dialog">
          <form
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
            onSubmit={async (event) => {
              event.preventDefault();
              setOrdering(true);
              setOrderError('');
              setOrderNotice('');
              try {
                await withAuthRefresh(() =>
                  api.post(`/prescriptions/${orderModal._id}/order`, {
                    pharmacyId: selectedPharmacyId,
                    priority: orderPriority,
                    patientNotes: orderNotes.trim() || undefined,
                  })
                );
                setOrderNotice('Prescription order submitted to the selected pharmacy.');
                setOrderModal(null);
              } catch (err) {
                setOrderError(getApiErrorMessage(err, 'Could not submit prescription order.'));
              } finally {
                setOrdering(false);
              }
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#102a43]">Send Prescription to Pharmacy</h2>
              <button aria-label="Close" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" onClick={() => setOrderModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              Select verified pharmacy
              <select className="form-control mt-1.5" onChange={(e) => setSelectedPharmacyId(e.target.value)} required value={selectedPharmacyId}>
                <option value="">Choose pharmacy</option>
                {pharmacies.map((p) => (
                  <option key={p._id} value={p._id}>{p.name} · {p.address?.city}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Priority
              <select className="form-control mt-1.5" onChange={(e) => setOrderPriority(e.target.value)} value={orderPriority}>
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Notes for pharmacy (optional)
              <input className="form-control mt-1.5" maxLength={300} onChange={(e) => setOrderNotes(e.target.value)} value={orderNotes} />
            </label>
            {orderError && <p className="text-sm text-rose-800" role="alert">{orderError}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setOrderModal(null)} type="button">Cancel</button>
              <button className="btn-primary" disabled={ordering} type="submit">{ordering ? 'Submitting…' : 'Submit Order'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
