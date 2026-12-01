import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Download,
  Eye,
  FileCheck2,
  FileHeart,
  FileText,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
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

export function MedicalRecordsPage() {
  const { setUser } = useAuth();
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [recordsResult, setRecordsResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [previewReport, setPreviewReport] = useState(null);
  const [downloadingReport, setDownloadingReport] = useState('');
  const [downloadError, setDownloadError] = useState('');

  const loading = recordsResult?.requestKey !== reloadKey;
  const records = loading ? { reports: [], prescriptions: [], consultations: [] } : recordsResult.records;
  const error = loading ? '' : recordsResult.error;

  useEffect(() => {
    let active = true;
    Promise.all([
      withAuthRefresh(() => api.get('/reports/my')),
      withAuthRefresh(() => api.get('/prescriptions/my', { params: { page: 1, limit: 50 } })),
      withAuthRefresh(() => api.get('/appointments/my', { params: { status: 'completed', page: 1, limit: 50 } })),
    ])
      .then(([reportsRes, prescriptionsRes, consultationsRes]) => {
        if (!active) return;
        setRecordsResult({
          requestKey: reloadKey,
          records: {
            reports: reportsRes.data.data.reports || [],
            prescriptions: prescriptionsRes.data.data.prescriptions || [],
            consultations: consultationsRes.data.data.appointments || [],
          },
          error: '',
        });
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) setUser(null);
        setRecordsResult({
          requestKey: reloadKey,
          records: { reports: [], prescriptions: [], consultations: [] },
          error: getApiErrorMessage(requestError, 'Your medical records could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [reloadKey, setUser]);

  function openReportPreview(report, revision) {
    const selectedVersion = revision
      ? report.revisionHistory?.find((item) => item.revision === revision)
      : report;
    setPreviewReport({
      id: report._id,
      revision,
      filename: selectedVersion?.originalFilename
        || `lab-report-${report._id}${revision ? `-v${revision}` : ''}.pdf`,
      details: `${revision ? `Previous version ${revision}` : `Published version ${report.revision || 1}`} · Published ${new Date(selectedVersion?.publishedAt || selectedVersion?.uploadedAt || report.publishedAt || report.uploadedAt).toLocaleString()}${selectedVersion?.revisionReason ? ` · ${selectedVersion.revisionReason}` : ''}`,
    });
  }

  async function downloadReport(report, revision) {
    const downloadKey = `${report._id}:${revision || 'current'}`;
    setDownloadingReport(downloadKey);
    setDownloadError('');
    try {
      const version = revision
        ? report.revisionHistory?.find((item) => item.revision === revision)
        : report;
      await downloadAuthorizedPdf(
        `/reports/${report._id}/download`,
        version?.originalFilename || `lab-report-${report._id}.pdf`,
        { params: revision ? { revision } : undefined }
      );
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setDownloadError(requestError.response
        ? await extractApiErrorMessage(requestError, 'The report could not be downloaded.')
        : requestError.message || 'The report could not be downloaded.');
    } finally {
      setDownloadingReport('');
    }
  }

  const query = search.trim().toLowerCase();

  const filteredReports = !query
    ? records.reports
    : records.reports.filter(
        (r) =>
          r.originalFilename?.toLowerCase().includes(query) ||
          r.summary?.toLowerCase().includes(query)
      );

  const filteredPrescriptions = !query
    ? records.prescriptions
    : records.prescriptions.filter(
        (p) =>
          p.diagnosis?.toLowerCase().includes(query) ||
          p.doctorId?.firstName?.toLowerCase().includes(query) ||
          p.doctorId?.lastName?.toLowerCase().includes(query) ||
          p.medicines?.some((m) => m.name?.toLowerCase().includes(query))
      );

  const filteredConsultations = !query
    ? records.consultations
    : records.consultations.filter(
        (c) =>
          c.bookingDetails?.doctorName?.toLowerCase().includes(query) ||
          c.providerId?.name?.toLowerCase().includes(query) ||
          c.reasonForVisit?.toLowerCase().includes(query)
      );

  const showReports = tab === 'all' || tab === 'reports';
  const showPrescriptions = tab === 'all' || tab === 'prescriptions';
  const showConsultations = tab === 'all' || tab === 'consultations';

  const totalVisible =
    (showReports ? filteredReports.length : 0) +
    (showPrescriptions ? filteredPrescriptions.length : 0) +
    (showConsultations ? filteredConsultations.length : 0);

  return (
    <div className="cs-page-stack">
      <div className="cs-page-top">
        <div>
          <p className="cs-page-kicker">Medical Records</p>
          <p className="cs-page-desc">
            View your published lab reports, prescriptions, and completed consultations. Your reports remain private unless you explicitly share them.
          </p>
        </div>
        <Link className="btn-secondary cs-btn-pad" to="/consents">
          <ShieldCheck aria-hidden="true" size={16} /> Manage Shared Access
        </Link>
      </div>

      {/* Tabs & Search */}
      <div className="cs-records-toolbar">
        <div className="cs-records-tabs">
          {[
            ['all', `All Records (${records.reports.length + records.prescriptions.length + records.consultations.length})`],
            ['reports', `Published Lab Reports (${records.reports.length})`],
            ['prescriptions', `Prescriptions (${records.prescriptions.length})`],
            ['consultations', `Consultations (${records.consultations.length})`],
          ].map(([id, label]) => (
            <button
              className={`cs-tab-btn${tab === id ? ' cs-tab-btn--active' : ''}`}
              key={id}
              onClick={() => setTab(id)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="cs-search-icon-wrap cs-records-search">
          <Search aria-hidden="true" className="cs-search-icon-svg" size={16} />
          <input
            aria-label="Search medical records"
            className="form-control cs-search-input-compact"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reports, doctors, medicines..."
            type="search"
            value={search}
          />
        </div>
      </div>

      {loading && <SkeletonList count={4} />}
      {!loading && error && <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />}

      {!loading && !error && totalVisible === 0 && (
        <EmptyState
          message="Published lab reports, issued prescriptions, and completed consultations will appear here."
          title="No matching medical records"
        />
      )}

      {!loading && !error && totalVisible > 0 && (
        <div className="cs-page-stack">
          {/* Published Lab Reports */}
          {showReports && filteredReports.length > 0 && (
            <section className="cs-stack-sm">
              <h2 className="cs-records-section-title">
                <FileCheck2 aria-hidden="true" className="cs-icon-teal" size={18} />
                Published Lab Reports
              </h2>
              {filteredReports.map((report) => (
                <article
                  className="cs-panel-card--soft"
                  key={report._id}
                >
                  <div className="cs-record-row">
                    <div className="cs-record-info">
                      <div className="cs-consent-title-row">
                        <h3 className="cs-card-title-navy">{report.originalFilename || 'Lab Report PDF'}</h3>
                        <span className="cs-pill cs-tone-emerald">
                          Published · v{report.revision || 1}
                        </span>
                      </div>
                      <p className="cs-record-meta">
                        Uploaded {new Date(report.uploadedAt).toLocaleString()} · {(report.fileSize / 1024).toFixed(1)} KB
                      </p>
                      {report.summary && <p className="cs-record-summary">{report.summary}</p>}
                      {report.revisionReason && <p className="cs-record-summary">Correction note: {report.revisionReason}</p>}
                      {report.revisionHistory?.map((version) => (
                        <p className="cs-record-meta" key={version.revision}>
                          Previous version {version.revision} · {version.revisionReason || 'Published report'}
                          {' '}
                          <button
                            className="quiet-link"
                            disabled={downloadingReport === `${report._id}:${version.revision}`}
                            onClick={() => downloadReport(report, version.revision)}
                            type="button"
                          >
                            {downloadingReport === `${report._id}:${version.revision}` ? 'Downloading…' : 'Download PDF'}
                          </button>
                          {' · '}
                          <button
                            className="quiet-link"
                            onClick={() => openReportPreview(report, version.revision)}
                            type="button"
                          >
                            Preview
                          </button>
                        </p>
                      ))}
                    </div>
                    <div className="cs-page-actions">
                      <button
                        className="btn-secondary cs-btn-sm-pad"
                        disabled={Boolean(downloadingReport)}
                        onClick={() => downloadReport(report)}
                        type="button"
                      >
                        <Download aria-hidden="true" size={14} />
                        {downloadingReport === `${report._id}:current` ? 'Downloading…' : 'Download PDF'}
                      </button>
                      <button
                        className="btn-primary cs-btn-sm-pad"
                        onClick={() => openReportPreview(report)}
                        type="button"
                      >
                        <Eye aria-hidden="true" size={14} />
                        Preview report
                      </button>
                      <Link
                        className="btn-secondary cs-btn-sm-pad"
                        to={`/consents?recordType=LabReport&recordId=${report._id}`}
                      >
                        <Share2 aria-hidden="true" size={14} /> Share with Doctor
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          )}

          {/* Prescriptions */}
          {showPrescriptions && filteredPrescriptions.length > 0 && (
            <section className="cs-stack-sm">
              <h2 className="cs-records-section-title">
                <FileText aria-hidden="true" className="cs-icon-blue" size={18} />
                Prescriptions
              </h2>
              {filteredPrescriptions.map((prescription) => (
                <article
                  className="cs-panel-card--soft"
                  key={prescription._id}
                >
                  <div className="cs-record-row cs-record-row--tight">
                    <div>
                      <div className="cs-consent-title-row">
                        <h3 className="cs-card-title-navy">
                          {prescription.doctorId
                            ? `Dr. ${prescription.doctorId.firstName || ''} ${prescription.doctorId.lastName || ''}`.trim()
                            : 'Doctor'}
                        </h3>
                        <span className="cs-pill cs-tone-blue">
                          Read-only
                        </span>
                      </div>
                      <p className="cs-record-meta cs-record-meta--mt">
                        Issued {new Date(prescription.issuedAt).toLocaleString()}
                      </p>
                      <p className="cs-record-diag">
                        <span className="cs-fw-semibold">Diagnosis:</span> {prescription.diagnosis}
                      </p>
                      <p className="cs-record-meta cs-record-meta--mt">
                        Medicines: {prescription.medicines?.map((m) => m.name).join(', ')}
                      </p>
                    </div>
                    <Link className="btn-secondary cs-btn-sm-pad" to="/prescriptions">
                      <FileHeart aria-hidden="true" size={14} /> View Full Prescription
                    </Link>
                  </div>
                </article>
              ))}
            </section>
          )}

          {/* Completed Consultations */}
          {showConsultations && filteredConsultations.length > 0 && (
            <section className="cs-stack-sm">
              <h2 className="cs-records-section-title">
                <CalendarDays aria-hidden="true" className="cs-icon-indigo" size={18} />
                Completed Consultation Records
              </h2>
              {filteredConsultations.map((consultation) => (
                <article
                  className="cs-panel-card--soft"
                  key={consultation._id}
                >
                  <div className="cs-record-row">
                    <div>
                      <div className="cs-consent-title-row">
                        <h3 className="cs-card-title-navy">
                          {consultation.doctorId
                            ? `Dr. ${consultation.doctorId.firstName || ''} ${consultation.doctorId.lastName || ''}`.trim()
                            : consultation.bookingDetails?.doctorName || 'Doctor'}
                        </h3>
                        <span className="cs-pill cs-tone-teal">
                          Completed
                        </span>
                      </div>
                      <p className="cs-record-meta cs-record-meta--mt">
                        {consultation.bookingDetails?.slotStartTime
                          ? new Date(consultation.bookingDetails.slotStartTime).toLocaleString()
                          : 'Date unavailable'}
                        {consultation.providerId?.name ? ` · ${consultation.providerId.name}` : ''}
                      </p>
                      {consultation.reasonForVisit && (
                        <p className="cs-record-summary">Reason: {consultation.reasonForVisit}</p>
                      )}
                    </div>
                    <Link
                      className="btn-secondary cs-btn-sm-pad"
                      to={`/consents?recordType=Appointment&recordId=${consultation._id}`}
                    >
                      <Share2 aria-hidden="true" size={14} /> Share with Doctor
                    </Link>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
      )}
      {downloadError && <p className="cs-error-inline" role="alert">{downloadError}</p>}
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
