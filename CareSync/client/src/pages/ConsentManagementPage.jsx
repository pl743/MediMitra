import { useEffect, useState } from 'react';
import { Download, Eye, FileHeart, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../components/PageStates.jsx';
import { PdfPreviewModal } from '../components/PdfPreviewModal.jsx';
import { useAuth } from '../context/useAuth.js';
import {
  api,
  downloadAuthorizedPdf,
  extractApiErrorMessage,
  getApiErrorMessage,
  withAuthRefresh,
} from '../services/api.js';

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
  const [previewReport, setPreviewReport] = useState(null);
  const [downloadingReportId, setDownloadingReportId] = useState('');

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

  async function downloadReport(report) {
    setDownloadingReportId(report._id);
    setActionError('');
    try {
      await downloadAuthorizedPdf(
        `/reports/${report._id}/download`,
        report.originalFilename || `lab-report-${report._id}.pdf`
      );
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(requestError.response
        ? await extractApiErrorMessage(requestError, 'The report could not be downloaded.')
        : requestError.message || 'The report could not be downloaded.');
    } finally {
      setDownloadingReportId('');
    }
  }

  const loading = !data && !error;
  const selectedRecordId = recordType === 'Appointment' ? appointmentId : reportId;
  const selectedDoctor = data?.doctors?.find((d) => d.userId?._id === doctorId);

  return (
    <div className="cs-page-stack">
      <div>
        <p className="cs-page-kicker">Shared Record Access</p>
        <p className="cs-page-desc">
          Explicit, record-specific consent control. Select one record, one verified doctor, and an expiry date. Revoke access anytime.
        </p>
      </div>

      {actionError && (
        <p className="cs-error-inline" role="alert">
          {actionError}
        </p>
      )}
      {notice && (
        <p className="cs-notice-inline" role="status">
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
            className="cs-panel-card"
            onSubmit={grantConsent}
          >
            <div className="cs-consent-form-head">
              <span className="cs-consent-icon">
                <ShieldCheck aria-hidden="true" size={20} />
              </span>
              <div>
                <h2 className="cs-section-heading-navy">Grant Record-Specific Consent</h2>
                <p className="cs-consent-sub">
                  Consent is never granted automatically. Only published lab reports and your own appointment records can be shared.
                </p>
              </div>
            </div>

            <div className="cs-consent-grid">
              <label className="cs-form-label" htmlFor="consent-record-type">
                1. Record type
                <select
                  className="form-control cs-form-control-mt"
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
                <label className="cs-form-label" htmlFor="consent-appointment">
                  2. Select appointment record
                  <select
                    className="form-control cs-form-control-mt"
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
                <label className="cs-form-label" htmlFor="consent-report">
                  2. Select published lab report
                  <select
                    className="form-control cs-form-control-mt"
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

              <label className="cs-form-label" htmlFor="consent-doctor">
                3. Select recipient doctor
                <select
                  className="form-control cs-form-control-mt"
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

              <label className="cs-form-label" htmlFor="consent-expiry">
                4. Access expiry date &amp; time
                <input
                  className="form-control cs-form-control-mt"
                  id="consent-expiry"
                  onChange={(event) => setExpiresAt(event.target.value)}
                  type="datetime-local"
                  value={expiresAt}
                />
              </label>
            </div>

            {selectedRecordId && doctorId && expiresAt && (
              <div className="cs-consent-review">
                <p className="cs-consent-review-title">Permission Review</p>
                <p className="cs-consent-review-body">
                  You are granting{' '}
                  <span className="cs-fw-semibold">
                    Dr. {selectedDoctor?.userId?.firstName} {selectedDoctor?.userId?.lastName}
                  </span>{' '}
                  read-only access to one <span className="cs-fw-semibold">{recordType}</span> until{' '}
                  <span className="cs-fw-semibold">{new Date(expiresAt).toLocaleString()}</span>.
                </p>
              </div>
            )}

            <button
              className="btn-primary cs-mt-5"
              disabled={busy || !doctorId || !selectedRecordId || !expiresAt}
              type="submit"
            >
              <FileHeart aria-hidden="true" size={16} /> {busy ? 'Granting access...' : 'Grant explicit consent'}
            </button>
          </form>

          <section className="cs-stack-sm">
            <h2 className="cs-section-heading-navy">Consent History &amp; Active Permissions</h2>
            {data.consents.length === 0 ? (
              <EmptyState
                message="Any record-specific consent you grant will appear here."
                title="No shared records yet"
              />
            ) : (
              <div className="cs-stack-sm">
                {data.consents.map((consent) => {
                  const active = !consent.isRevoked && new Date(consent.expiresAt).getTime() > data.loadedAt;
                  const recordId = consent.recordType === 'LabReport'
                    ? consent.recordId?._id || consent.recordId
                    : '';
                  const linkedReport = recordId
                    ? data.reports.find((report) => report._id === String(recordId))
                    : null;
                  let statusLabel = 'Expired';
                  let badgeClass = 'cs-tone-slate';
                  if (consent.isRevoked) {
                    statusLabel = 'Revoked';
                    badgeClass = 'cs-tone-rose-700';
                  } else if (active) {
                    statusLabel = 'Active';
                    badgeClass = 'cs-tone-emerald';
                  }

                  return (
                    <article
                      className="cs-panel-card--soft cs-consent-card"
                      key={consent._id}
                    >
                      <div className="cs-consent-meta">
                        <div className="cs-consent-title-row">
                          <h3 className="cs-card-title-navy">
                            {consent.recordType === 'Appointment'
                              ? 'Appointment Record'
                              : linkedReport?.originalFilename || 'Lab Report'}
                            {' · '}Dr. {consent.recipientId?.firstName} {consent.recipientId?.lastName}
                          </h3>
                          <span className={`cs-pill ${badgeClass}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="cs-consent-dates">
                          Granted: {new Date(consent.createdAt || consent.grantedAt || consent.expiresAt).toLocaleString()}
                          {' · '}Expires: {new Date(consent.expiresAt).toLocaleString()}
                        </p>
                      </div>
                      {(linkedReport || active) && (
                        <div className="cs-page-actions">
                          {linkedReport && (
                            <>
                              <button
                                className="btn-secondary cs-btn-sm-pad"
                                disabled={Boolean(downloadingReportId)}
                                onClick={() => downloadReport(linkedReport)}
                                type="button"
                              >
                                <Download aria-hidden="true" size={14} />
                                {downloadingReportId === linkedReport._id ? 'Downloading…' : 'Download PDF'}
                              </button>
                              <button
                                className="btn-secondary cs-btn-sm-pad"
                                onClick={() => setPreviewReport({
                                  id: linkedReport._id,
                                  filename: linkedReport.originalFilename || 'Lab report',
                                  details: `Your published report · Consent ${statusLabel.toLowerCase()} · Expires ${new Date(consent.expiresAt).toLocaleString()}`,
                                })}
                                type="button"
                              >
                                <Eye aria-hidden="true" size={14} /> Preview your report
                              </button>
                            </>
                          )}
                          {active && (
                            <button
                              className="btn-secondary cs-btn-danger-outline cs-btn-sm-pad"
                              disabled={busy}
                              onClick={() => revokeConsent(consent)}
                              type="button"
                            >
                              <ShieldAlert aria-hidden="true" size={14} /> Revoke access
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
      {previewReport && (
        <PdfPreviewModal
          onClose={() => setPreviewReport(null)}
          onUnauthorized={setUser}
          report={previewReport}
        />
      )}
    </div>
  );
}
