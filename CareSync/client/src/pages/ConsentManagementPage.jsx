import { useEffect, useState } from 'react';
import { FileHeart, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function recordLabel(appointment) {
  const doctor = appointment.doctorId;
  const name = doctor ? `Dr. ${doctor.firstName || ''} ${doctor.lastName || ''}`.trim() : 'Doctor';
  const date = appointment.bookingDetails?.slotStartTime
    ? new Date(appointment.bookingDetails.slotStartTime).toLocaleString()
    : 'Date unavailable';
  return `${name} · ${date} · ${appointment.status}`;
}

export function ConsentManagementPage() {
  const { setUser } = useAuth();
  const [searchParams] = useSearchParams();
  const initialRecordType = searchParams.get('recordType') === 'LabReport' ? 'LabReport' : 'Appointment';
  const initialRecordId = searchParams.get('recordId') || '';

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [doctorId, setDoctorId] = useState('');
  const [recordType, setRecordType] = useState(initialRecordType);
  const [appointmentId, setAppointmentId] = useState(initialRecordType === 'Appointment' ? initialRecordId : '');
  const [reportId, setReportId] = useState(initialRecordType === 'LabReport' ? initialRecordId : '');
  const [expiresAt, setExpiresAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      withAuthRefresh(() => api.get('/consents/my')),
      withAuthRefresh(() => api.get('/appointments/my', { params: { page: 1, limit: 100 } })),
      withAuthRefresh(() => api.get('/reports/my')),
      api.get('/doctors', { params: { page: 1, limit: 100 } }),
    ])
      .then(([consentResponse, appointmentResponse, reportResponse, doctorResponse]) => {
        if (active) {
          setData({
            consents: consentResponse.data.data.consents,
            appointments: appointmentResponse.data.data.appointments,
            reports: reportResponse.data.data.reports,
            doctors: doctorResponse.data.data.doctors,
            loadedAt: Date.now(),
          });
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) {
          if (requestError.response?.status === 401) setUser(null);
          setError(getApiErrorMessage(requestError, 'Your consent records could not be loaded.'));
        }
      });
    return () => {
      active = false;
    };
  }, [reloadKey, setUser]);

  async function grantConsent(event) {
    event.preventDefault();
    const recordId = recordType === 'Appointment' ? appointmentId : reportId;
    if (!doctorId || !recordId || !expiresAt || busy) return;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() =>
        api.post('/consents', {
          recipientId: doctorId,
          recordType,
          recordId,
          expiresAt: new Date(expiresAt).toISOString(),
        })
      );
      setNotice('Consent granted. The selected doctor can view this record until expiry or revocation.');
      setDoctorId('');
      setAppointmentId('');
      setReportId('');
      setExpiresAt('');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'Consent could not be created.'));
    } finally {
      setBusy(false);
    }
  }

  async function revokeConsent(consent) {
    if (busy) return;
    if (!window.confirm('Revoke this doctor’s access immediately?')) return;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/consents/${consent._id}/revoke`));
      setNotice('Access revoked. The doctor can no longer view this record.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'Consent could not be revoked.'));
    } finally {
      setBusy(false);
    }
  }

  const loading = !data && !error;
  const selectedRecordId = recordType === 'Appointment' ? appointmentId : reportId;
  const selectedDoctor = data?.doctors?.find((d) => d.userId?._id === doctorId);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-teal-700">Shared Record Access</p>
        <p className="mt-1 text-sm text-slate-500">
          Explicit, record-specific consent control. Select one record, one verified doctor, and an expiry date. Revoke access anytime.
        </p>
      </div>

      {actionError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
          {actionError}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">
          {notice}
        </p>
      )}

      {loading && <SkeletonList count={3} />}
      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={() => {
            setError('');
            setData(null);
            setReloadKey((key) => key + 1);
          }}
        />
      )}

      {!loading && !error && data && (
        <>
          <form
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.04)]"
            onSubmit={grantConsent}
          >
            <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
                <ShieldCheck aria-hidden="true" size={20} />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#102a43]">Grant Record-Specific Consent</h2>
                <p className="mt-0.5 text-xs leading-5 text-slate-500">
                  Consent is never granted automatically. Only published lab reports and your own appointment records can be shared.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700" htmlFor="consent-record-type">
                1. Record type
                <select
                  className="form-control mt-1.5"
                  id="consent-record-type"
                  onChange={(event) => {
                    setRecordType(event.target.value);
                    setAppointmentId('');
                    setReportId('');
                  }}
                  value={recordType}
                >
                  <option value="Appointment">Appointment record</option>
                  <option value="LabReport">Published lab report</option>
                </select>
              </label>

              {recordType === 'Appointment' ? (
                <label className="text-sm font-semibold text-slate-700" htmlFor="consent-appointment">
                  2. Select appointment record
                  <select
                    className="form-control mt-1.5"
                    id="consent-appointment"
                    onChange={(event) => setAppointmentId(event.target.value)}
                    value={appointmentId}
                  >
                    <option value="">Choose an appointment</option>
                    {data.appointments.map((appointment) => (
                      <option key={appointment._id} value={appointment._id}>
                        {recordLabel(appointment)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="text-sm font-semibold text-slate-700" htmlFor="consent-report">
                  2. Select published lab report
                  <select
                    className="form-control mt-1.5"
                    id="consent-report"
                    onChange={(event) => setReportId(event.target.value)}
                    value={reportId}
                  >
                    <option value="">Choose a published report</option>
                    {data.reports.map((report) => (
                      <option key={report._id} value={report._id}>
                        {report.originalFilename || report.summary || 'Lab report'} ·{' '}
                        {new Date(report.uploadedAt).toLocaleDateString()}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="text-sm font-semibold text-slate-700" htmlFor="consent-doctor">
                3. Select recipient doctor
                <select
                  className="form-control mt-1.5"
                  id="consent-doctor"
                  onChange={(event) => setDoctorId(event.target.value)}
                  value={doctorId}
                >
                  <option value="">Choose a verified doctor</option>
                  {data.doctors.map((doctor) => (
                    <option key={doctor.userId?._id} value={doctor.userId?._id}>
                      Dr. {doctor.userId?.firstName} {doctor.userId?.lastName} · {doctor.specialty}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-700" htmlFor="consent-expiry">
                4. Access expiry date &amp; time
                <input
                  className="form-control mt-1.5"
                  id="consent-expiry"
                  onChange={(event) => setExpiresAt(event.target.value)}
                  type="datetime-local"
                  value={expiresAt}
                />
              </label>
            </div>

            {selectedRecordId && doctorId && expiresAt && (
              <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-teal-950">
                <p className="font-bold uppercase tracking-wider text-teal-800">Permission Review</p>
                <p className="mt-1 leading-5">
                  You are granting{' '}
                  <span className="font-semibold">
                    Dr. {selectedDoctor?.userId?.firstName} {selectedDoctor?.userId?.lastName}
                  </span>{' '}
                  read-only access to one <span className="font-semibold">{recordType}</span> until{' '}
                  <span className="font-semibold">{new Date(expiresAt).toLocaleString()}</span>.
                </p>
              </div>
            )}

            <button
              className="btn-primary mt-5"
              disabled={busy || !doctorId || !selectedRecordId || !expiresAt}
              type="submit"
            >
              <FileHeart aria-hidden="true" size={16} /> {busy ? 'Granting access...' : 'Grant explicit consent'}
            </button>
          </form>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#102a43]">Consent History &amp; Active Permissions</h2>
            {data.consents.length === 0 ? (
              <EmptyState
                message="Any record-specific consent you grant will appear here."
                title="No shared records yet"
              />
            ) : (
              <div className="space-y-3">
                {data.consents.map((consent) => {
                  const active = !consent.isRevoked && new Date(consent.expiresAt).getTime() > data.loadedAt;
                  let statusLabel = 'Expired';
                  let badgeClass = 'bg-slate-100 text-slate-600';
                  if (consent.isRevoked) {
                    statusLabel = 'Revoked';
                    badgeClass = 'bg-rose-50 text-rose-700';
                  } else if (active) {
                    statusLabel = 'Active';
                    badgeClass = 'bg-emerald-50 text-emerald-800';
                  }

                  return (
                    <article
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.04)] sm:flex-row sm:items-center"
                      key={consent._id}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-[#102a43]">
                            {consent.recordType === 'Appointment' ? 'Appointment Record' : 'Lab Report'}
                            {' · '}Dr. {consent.recipientId?.firstName} {consent.recipientId?.lastName}
                          </h3>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Granted: {new Date(consent.createdAt || consent.grantedAt || consent.expiresAt).toLocaleString()}
                          {' · '}Expires: {new Date(consent.expiresAt).toLocaleString()}
                        </p>
                      </div>
                      {active && (
                        <button
                          className="btn-secondary border-rose-200 px-3.5 py-2 text-xs text-rose-700 hover:bg-rose-50"
                          disabled={busy}
                          onClick={() => revokeConsent(consent)}
                          type="button"
                        >
                          <ShieldAlert aria-hidden="true" size={14} /> Revoke access
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
