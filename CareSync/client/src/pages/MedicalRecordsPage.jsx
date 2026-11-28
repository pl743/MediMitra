import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  FileCheck2,
  FileDown,
  FileHeart,
  FileText,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, downloadAuthorizedPdf, extractApiErrorMessage, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

export function MedicalRecordsPage() {
  const { setUser } = useAuth();
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [recordsResult, setRecordsResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [downloadingId, setDownloadingId] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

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

  async function downloadReport(report) {
    if (downloadingId) return;
    setDownloadingId(report._id);
    setActionError('');
    setActionNotice('');
    try {
      await downloadAuthorizedPdf(
        `/reports/${report._id}/download`,
        report.originalFilename || `lab-report-${report._id}.pdf`
      );
      setActionNotice('Lab report PDF downloaded.');
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(await extractApiErrorMessage(requestError, 'The lab report could not be downloaded.'));
    } finally {
      setDownloadingId('');
    }
  }

  const query = search.trim().toLowerCase();

  const filteredReports = useMemo(() => {
    if (!query) return records.reports;
    return records.reports.filter(
      (r) =>
        r.originalFilename?.toLowerCase().includes(query) ||
        r.summary?.toLowerCase().includes(query)
    );
  }, [records.reports, query]);

  const filteredPrescriptions = useMemo(() => {
    if (!query) return records.prescriptions;
    return records.prescriptions.filter(
      (p) =>
        p.diagnosis?.toLowerCase().includes(query) ||
        p.doctorId?.firstName?.toLowerCase().includes(query) ||
        p.doctorId?.lastName?.toLowerCase().includes(query) ||
        p.medicines?.some((m) => m.name?.toLowerCase().includes(query))
    );
  }, [records.prescriptions, query]);

  const filteredConsultations = useMemo(() => {
    if (!query) return records.consultations;
    return records.consultations.filter(
      (c) =>
        c.bookingDetails?.doctorName?.toLowerCase().includes(query) ||
        c.providerId?.name?.toLowerCase().includes(query) ||
        c.reasonForVisit?.toLowerCase().includes(query)
    );
  }, [records.consultations, query]);

  const showReports = tab === 'all' || tab === 'reports';
  const showPrescriptions = tab === 'all' || tab === 'prescriptions';
  const showConsultations = tab === 'all' || tab === 'consultations';

  const totalVisible =
    (showReports ? filteredReports.length : 0) +
    (showPrescriptions ? filteredPrescriptions.length : 0) +
    (showConsultations ? filteredConsultations.length : 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-teal-700">Medical Records</p>
          <p className="mt-1 text-sm text-slate-500">
            View your published lab reports, prescriptions, and completed consultations. Records are read-only and protected by consent.
          </p>
        </div>
        <Link className="btn-secondary px-4 py-2.5 text-sm" to="/consents">
          <ShieldCheck aria-hidden="true" size={16} /> Manage Shared Access
        </Link>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['all', `All Records (${records.reports.length + records.prescriptions.length + records.consultations.length})`],
            ['reports', `Published Lab Reports (${records.reports.length})`],
            ['prescriptions', `Prescriptions (${records.prescriptions.length})`],
            ['consultations', `Consultations (${records.consultations.length})`],
          ].map(([id, label]) => (
            <button
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === id ? 'bg-teal-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
              key={id}
              onClick={() => setTab(id)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            aria-label="Search medical records"
            className="form-control py-2 pl-10 text-sm"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reports, doctors, medicines..."
            type="search"
            value={search}
          />
        </div>
      </div>

      {actionError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
          {actionError}
        </p>
      )}
      {actionNotice && (
        <p className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">
          {actionNotice}
        </p>
      )}

      {loading && <SkeletonList count={4} />}
      {!loading && error && <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />}

      {!loading && !error && totalVisible === 0 && (
        <EmptyState
          message="Published lab reports, issued prescriptions, and completed consultations will appear here."
          title="No matching medical records"
        />
      )}

      {!loading && !error && totalVisible > 0 && (
        <div className="space-y-6">
          {/* Published Lab Reports */}
          {showReports && filteredReports.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#102a43]">
                <FileCheck2 aria-hidden="true" className="text-teal-700" size={18} />
                Published Lab Reports
              </h2>
              {filteredReports.map((report) => (
                <article
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.04)]"
                  key={report._id}
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-[#102a43]">{report.originalFilename || 'Lab Report PDF'}</h3>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          Published
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Uploaded {new Date(report.uploadedAt).toLocaleString()} · {(report.fileSize / 1024).toFixed(1)} KB
                      </p>
                      {report.summary && <p className="mt-2 text-sm text-slate-600">{report.summary}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="btn-primary px-3.5 py-2 text-xs"
                        disabled={downloadingId === report._id}
                        onClick={() => downloadReport(report)}
                        type="button"
                      >
                        <FileDown aria-hidden="true" size={14} />
                        {downloadingId === report._id ? 'Downloading...' : 'Download PDF'}
                      </button>
                      <Link
                        className="btn-secondary px-3.5 py-2 text-xs"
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
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#102a43]">
                <FileText aria-hidden="true" className="text-blue-700" size={18} />
                Prescriptions
              </h2>
              {filteredPrescriptions.map((prescription) => (
                <article
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.04)]"
                  key={prescription._id}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-[#102a43]">
                          {prescription.doctorId
                            ? `Dr. ${prescription.doctorId.firstName || ''} ${prescription.doctorId.lastName || ''}`.trim()
                            : 'Doctor'}
                        </h3>
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                          Read-only
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Issued {new Date(prescription.issuedAt).toLocaleString()}
                      </p>
                      <p className="mt-2 text-sm text-slate-700">
                        <span className="font-semibold">Diagnosis:</span> {prescription.diagnosis}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Medicines: {prescription.medicines?.map((m) => m.name).join(', ')}
                      </p>
                    </div>
                    <Link className="btn-secondary px-3.5 py-2 text-xs" to="/prescriptions">
                      <FileHeart aria-hidden="true" size={14} /> View Full Prescription
                    </Link>
                  </div>
                </article>
              ))}
            </section>
          )}

          {/* Completed Consultations */}
          {showConsultations && filteredConsultations.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#102a43]">
                <CalendarDays aria-hidden="true" className="text-indigo-700" size={18} />
                Completed Consultation Records
              </h2>
              {filteredConsultations.map((consultation) => (
                <article
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.04)]"
                  key={consultation._id}
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-[#102a43]">
                          {consultation.doctorId
                            ? `Dr. ${consultation.doctorId.firstName || ''} ${consultation.doctorId.lastName || ''}`.trim()
                            : consultation.bookingDetails?.doctorName || 'Doctor'}
                        </h3>
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                          Completed
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {consultation.bookingDetails?.slotStartTime
                          ? new Date(consultation.bookingDetails.slotStartTime).toLocaleString()
                          : 'Date unavailable'}
                        {consultation.providerId?.name ? ` · ${consultation.providerId.name}` : ''}
                      </p>
                      {consultation.reasonForVisit && (
                        <p className="mt-2 text-sm text-slate-600">Reason: {consultation.reasonForVisit}</p>
                      )}
                    </div>
                    <Link
                      className="btn-secondary px-3.5 py-2 text-xs"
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
    </div>
  );
}
