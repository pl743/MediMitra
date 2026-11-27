import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function doctorName(prescription) {
  const doctor = prescription.doctorId;
  return doctor ? `Dr. ${doctor.firstName || ''} ${doctor.lastName || ''}`.trim() : 'Your doctor';
}

export function MyPrescriptionsPage() {
  const { setUser } = useAuth();
  const [prescriptions, setPrescriptions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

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
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey, setUser]);

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      <SearchPageHeader
        description="Prescriptions issued to your patient account by a doctor after a completed consultation."
        eyebrow="Your health"
        icon={FileText}
        title="My prescriptions"
      />
      {loading && <LoadingState label="Loading your prescriptions" />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((key) => key + 1); }} />
      )}
      {!loading && !error && prescriptions.length === 0 && (
        <EmptyState title="No prescriptions yet" message="Prescriptions from your completed consultations will appear here." />
      )}
      {!loading && !error && prescriptions.length > 0 && (
        <>
          <p className="mb-4 text-sm text-slate-600">{pagination?.total || prescriptions.length} prescription(s)</p>
          <div className="space-y-4">
            {prescriptions.map((prescription) => (
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" key={prescription._id}>
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <h2 className="font-bold text-ink">{doctorName(prescription)}</h2>
                    <p className="mt-1 text-sm text-slate-600">Issued {new Date(prescription.issuedAt).toLocaleString()}</p>
                  </div>
                  {prescription.appointmentId?.bookingDetails?.slotStartTime && (
                    <p className="text-xs text-slate-500">Consultation {new Date(prescription.appointmentId.bookingDetails.slotStartTime).toLocaleDateString()}</p>
                  )}
                </div>
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Diagnosis</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{prescription.diagnosis}</p>
                  <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Medicines</h3>
                  <ul className="mt-2 space-y-3">
                    {prescription.medicines.map((medicine) => (
                      <li className="rounded-xl bg-slate-50 p-3 text-sm" key={`${medicine.name}-${medicine.dosage}`}>
                        <p className="font-semibold text-slate-800">{medicine.name}</p>
                        <p className="mt-1 text-slate-600">{medicine.dosage} · {medicine.frequency} · {medicine.duration}</p>
                        {medicine.instructions && <p className="mt-1 text-slate-600">{medicine.instructions}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
