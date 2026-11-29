import { useEffect, useState } from 'react';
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
    'MediMitra ΓÇö Prescription Summary (Read-Only Patient Copy)',
    `Prescribing Doctor: ${doctorName(prescription)}`,
    `Issued At: ${new Date(prescription.issuedAt).toLocaleString()}`,
    `Diagnosis: ${prescription.diagnosis}`,
    '',
    'Prescribed Medicines:',
    ...(prescription.medicines || []).map(
      (m, index) =>
        `${index + 1}. ${m.name} ΓÇö ${m.dosage} | ${m.frequency} | ${m.duration}${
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

  const q = search.trim().toLowerCase();
  const filtered = !q
    ? prescriptions
    : prescriptions.filter(
        (p) =>
          doctorName(p).toLowerCase().includes(q) ||
          p.diagnosis?.toLowerCase().includes(q) ||
          p.medicines?.some((m) => m.name?.toLowerCase().includes(q))
      );

  return (
    <div className="cs-page-stack">
      <div className="cs-page-top">
        <div>
          <p className="cs-page-kicker">Prescriptions</p>
          <p className="cs-page-desc">
            Read-only prescriptions issued to your account by your doctor after a consultation.
          </p>
        </div>
        <div className="cs-search-icon-wrap cs-search-sm-w">
          <Search aria-hidden="true" className="cs-search-icon-svg" size={16} />
          <input
            aria-label="Search prescriptions"
            className="form-control cs-search-input-padded"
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
          <p className="cs-rx-subhead">
            Showing {filtered.length} of {pagination?.total || prescriptions.length} prescription(s)
          </p>
          <div className="cs-stack-md">
            {filtered.map((prescription) => (
              <article
                className="cs-rx-card"
                key={prescription._id}
              >
                <div className="cs-rx-head">
                  <div className="cs-rx-top-left">
                    <span className="cs-rx-icon">
                      <FileText aria-hidden="true" size={19} />
                    </span>
                    <div>
                      <div className="cs-consent-title-row">
                        <h2 className="cs-card-title-navy">{doctorName(prescription)}</h2>
                        <span className="cs-pill cs-pill--xs cs-tone-slate">
                          Read-only
                        </span>
                      </div>
                      <p className="cs-record-meta cs-record-meta--mt">
                        Issued {new Date(prescription.issuedAt).toLocaleString()}
                        {prescription.appointmentId?.bookingDetails?.slotStartTime
                          ? ` ┬╖ Consultation ${new Date(
                              prescription.appointmentId.bookingDetails.slotStartTime
                            ).toLocaleDateString()}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="cs-page-actions">
                    <button
                      className="btn-primary cs-btn-sm-pad"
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
                      className="btn-secondary cs-btn-sm-pad"
                      onClick={() => downloadPrescriptionSummary(prescription)}
                      type="button"
                    >
                      <Printer aria-hidden="true" size={14} /> Download Summary
                    </button>
                  </div>
                </div>

                <div className="cs-rx-body">
                  <h3 className="cs-rx-subhead">Diagnosis</h3>
                  <p className="cs-rx-diag-text">{prescription.diagnosis}</p>
                  <h3 className="cs-rx-subhead cs-rx-subhead--mt">Medicines</h3>
                  <div className="cs-rx-med-grid">
                    {prescription.medicines.map((medicine) => (
                      <div
                        className="cs-rx-med-item"
                        key={`${medicine.name}-${medicine.dosage}`}
                      >
                        <p className="cs-rx-med-name">{medicine.name}</p>
                        <p className="cs-rx-med-dose">
                          {medicine.dosage} ┬╖ {medicine.frequency} ┬╖ {medicine.duration}
                        </p>
                        {medicine.instructions && (
                          <p className="cs-rx-med-note">{medicine.instructions}</p>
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
        <p className="cs-notice-inline" role="status">
          {orderNotice}
        </p>
      )}
      {orderModal && (
        <div aria-modal="true" className="cs-modal-overlay cs-modal-overlay--dark" role="dialog">
          <form
            className="cs-modal-card cs-modal-card--sm"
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
            <div className="cs-modal-head--plain">
              <h2 className="cs-section-heading-navy">Send Prescription to Pharmacy</h2>
              <button aria-label="Close" className="cs-modal-close" onClick={() => setOrderModal(null)} type="button">
                <X size={18} />
              </button>
            </div>
            <label className="cs-form-label">
              Select verified pharmacy
              <select className="form-control cs-form-control-mt" onChange={(e) => setSelectedPharmacyId(e.target.value)} required value={selectedPharmacyId}>
                <option value="">Choose pharmacy</option>
                {pharmacies.map((p) => (
                  <option key={p._id} value={p._id}>{p.name} ┬╖ {p.address?.city}</option>
                ))}
              </select>
            </label>
            <label className="cs-form-label">
              Priority
              <select className="form-control cs-form-control-mt" onChange={(e) => setOrderPriority(e.target.value)} value={orderPriority}>
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>
            <label className="cs-form-label">
              Notes for pharmacy (optional)
              <input className="form-control cs-form-control-mt" maxLength={300} onChange={(e) => setOrderNotes(e.target.value)} value={orderNotes} />
            </label>
            {orderError && <p className="cs-modal-err-text" role="alert">{orderError}</p>}
            <div className="cs-modal-footer--plain">
              <button className="btn-secondary" onClick={() => setOrderModal(null)} type="button">Cancel</button>
              <button className="btn-primary" disabled={ordering} type="submit">{ordering ? 'SubmittingΓÇª' : 'Submit Order'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
