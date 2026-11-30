import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FlaskConical,
  Microscope,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState, SkeletonCards } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const pageConfig = {
  requests: {
    title: 'Test requests',
    description: 'Review and respond to test bookings assigned to your laboratory.',
    statuses: 'requested,confirmed,rejected',
  },
  'sample-collection': {
    title: 'Sample collection',
    description: 'Record sample collection details and collection exceptions.',
    statuses: 'confirmed',
  },
  processing: {
    title: 'Processing queue',
    description: 'Start and complete processing for samples collected at your laboratory.',
    statuses: 'sample_collected,processing,completed',
  },
  results: {
    title: 'Test results',
    description: 'Enter validated test results, save drafts, and prepare completed reports.',
    statuses: 'completed,awaiting_verification',
  },
  reports: {
    title: 'Medical reports',
    description: 'Upload, review, publish, and revise reports for bookings assigned to your laboratory.',
    statuses: 'completed,awaiting_verification,report_ready',
  },
};

const statusLabels = {
  requested: 'Pending request',
  confirmed: 'Accepted',
  rejected: 'Rejected',
  sample_collected: 'Sample collected',
  processing: 'In progress',
  completed: 'Completed',
  awaiting_verification: 'Report draft',
  report_ready: 'Published',
  cancelled: 'Cancelled',
};

function formatDate(value) {
  if (!value) return 'Not recorded';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function statusStyle(status) {
  if (status === 'report_ready' || status === 'completed') return 'cs-tone-emerald';
  if (status === 'rejected' || status === 'cancelled') return 'cs-tone-slate-700';
  if (status === 'awaiting_verification') return 'cs-tone-violet';
  if (status === 'requested') return 'cs-tone-amber';
  return 'cs-tone-blue';
}

function BookingCard({ booking, section, busy, onAction, onUpload, onPreview }) {
  const [rejectionReason, setRejectionReason] = useState('');
  const [revisionReason, setRevisionReason] = useState('');
  const [collectionType, setCollectionType] = useState(booking.testId?.sampleType || '');
  const [collectionNotes, setCollectionNotes] = useState('');
  const [notCollectedReason, setNotCollectedReason] = useState('');
  const [processingNotes, setProcessingNotes] = useState(booking.processing?.notes || '');
  const [resultValue, setResultValue] = useState(booking.testResult?.value ?? '');
  const [unit, setUnit] = useState(booking.testResult?.unit || booking.testId?.resultUnit || '');
  const [referenceRange, setReferenceRange] = useState(booking.testResult?.referenceRange || booking.testId?.referenceRange || '');
  const [observations, setObservations] = useState(booking.testResult?.observations || '');
  const testName = booking.testId?.name || booking.bookingDetails?.testName || 'Diagnostic test';
  const patientName = [booking.patientId?.firstName, booking.patientId?.lastName].filter(Boolean).join(' ') || 'Patient';
  const report = booking.reportId && typeof booking.reportId === 'object' ? booking.reportId : null;
  const numericResult = booking.testId?.resultType === 'numeric';
  const resultSubmitted = booking.testResult?.status === 'submitted';
  const reportStatus = report?.status
    || (report?.verificationStatus === 'approved' ? 'published'
      : report?.verificationStatus === 'pending_verification' ? 'draft'
        : report?.verificationStatus || 'draft');
  const pendingRevision = report?.pendingRevision;

  async function saveResult(submit) {
    if (submit && !window.confirm('Submit this completed test result? It will be locked before report publication.')) return;
    let value = resultValue;
    if (numericResult) {
      value = Number(resultValue);
      if (resultValue === '' || !Number.isFinite(value)) return;
    } else if (!String(resultValue).trim()) {
      return;
    }
    await onAction(`/lab-bookings/${booking._id}/result`, 'put', {
      value,
      unit,
      referenceRange,
      observations,
      submit,
    }, submit ? 'Completed test result saved.' : 'Result draft saved.');
  }

  async function publishReport() {
    if (!report?._id || !window.confirm('Publish this report directly to the patient?')) return;
    await onAction(`/reports/${report._id}/publish`, 'post', {}, 'Report published and made available to the patient.');
  }

  return (
    <article className="cs-panel-sm">
      <div className="cs-lab-booking-head">
        <div className="cs-min-w-0">
          <div className="cs-consent-title-row">
            <h2 className="cs-card-title-navy">{testName}</h2>
            <span className={`cs-pill cs-pill--lg ${statusStyle(booking.status)}`}>
              {statusLabels[booking.status] || booking.status}
            </span>
            {booking.priority === 'urgent' && (
              <span className="cs-pill cs-pill--lg cs-pill-flex cs-tone-rose">
                <AlertTriangle aria-hidden="true" size={13} /> Urgent
              </span>
            )}
            {booking.isDelayed && (
              <span className="cs-pill cs-pill--lg cs-tone-amber">Delayed</span>
            )}
          </div>
          <p className="cs-lab-booking-patient">{patientName}</p>
          <p className="cs-lab-booking-sub">
            <span className="cs-lab-booking-inline"><CalendarDays size={13} /> {formatDate(booking.scheduledAt)}</span>
            <span>{booking.labId?.name || booking.bookingDetails?.labName}</span>
            <span className="cs-caps">{booking.collectionType?.replaceAll('_', ' ')}</span>
          </p>
          {booking.collectionType === 'home_collection' && booking.bookingDetails?.collectionAddress && (
            <p className="cs-lab-booking-address">Collection address: {booking.bookingDetails.collectionAddress}</p>
          )}
          {booking.rejectionReason && <p className="cs-lab-booking-rejection">Rejection reason: {booking.rejectionReason}</p>}
        </div>
        <p className="cs-lab-booking-id">Booking {booking._id.slice(-8)}</p>
      </div>

      {section === 'requests' && booking.status === 'requested' && (
        <div className="cs-lab-card-section cs-lab-decision-grid">
          <label className="cs-form-label">
            Rejection reason (required to reject)
            <input className="form-control cs-form-control-mt" maxLength={500} onChange={(event) => setRejectionReason(event.target.value)} value={rejectionReason} />
          </label>
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Accept this test request?')) {
                onAction(`/lab-bookings/${booking._id}/decision`, 'patch', { status: 'confirmed' }, 'Test request accepted.');
              }
            }}
            type="button"
          >
            Accept request
          </button>
          <button
            className="btn-secondary cs-btn-danger-outline"
            disabled={busy || !rejectionReason.trim()}
            onClick={() => {
              if (window.confirm('Reject this test request? The patient will receive the reason.')) {
                onAction(`/lab-bookings/${booking._id}/decision`, 'patch', { status: 'rejected', reason: rejectionReason }, 'Test request rejected.');
              }
            }}
            type="button"
          >
            Reject
          </button>
        </div>
      )}

      {section === 'sample-collection' && booking.status === 'confirmed' && (
        <div className="cs-lab-card-section cs-lab-form-grid-2">
          <label className="cs-form-label">
            Sample type
            <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setCollectionType(event.target.value)} required value={collectionType} />
          </label>
          <label className="cs-form-label">
            Collection notes
            <input className="form-control cs-form-control-mt" maxLength={1000} onChange={(event) => setCollectionNotes(event.target.value)} value={collectionNotes} />
          </label>
          <button
            className="btn-primary cs-col-span-full-sm cs-lab-justify-start-sm"
            disabled={busy || !collectionType.trim()}
            onClick={() => {
              if (window.confirm('Record this sample as collected?')) {
                onAction(`/lab-bookings/${booking._id}/sample`, 'patch', {
                  status: 'collected',
                  type: collectionType,
                  notes: collectionNotes,
                }, 'Sample collection recorded.');
              }
            }}
            type="button"
          >
            Mark sample collected
          </button>
          <label className="cs-form-label cs-col-span-full-sm">
            Reason sample was not collected
            <input className="form-control cs-form-control-mt" maxLength={500} onChange={(event) => setNotCollectedReason(event.target.value)} value={notCollectedReason} />
          </label>
          <button
            className="btn-secondary cs-btn-amber-outline cs-col-span-full-sm cs-lab-justify-start-sm"
            disabled={busy || !notCollectedReason.trim()}
            onClick={() => onAction(`/lab-bookings/${booking._id}/sample`, 'patch', {
              status: 'not_collected',
              reason: notCollectedReason,
            }, 'Sample exception recorded.')}
            type="button"
          >
            Mark not collected
          </button>
        </div>
      )}

      {section === 'processing' && (
        <div className="cs-lab-card-section">
          {booking.sample?.collectedAt && (
            <p className="cs-record-meta">Collected {formatDate(booking.sample.collectedAt)} · {booking.sample.type || 'Sample type not specified'}</p>
          )}
          {['sample_collected', 'processing'].includes(booking.status) && (
            <label className="cs-form-label cs-mt-3">
              Processing notes
              <textarea className="form-control cs-form-control-mt cs-textarea-sm" maxLength={1000} onChange={(event) => setProcessingNotes(event.target.value)} value={processingNotes} />
            </label>
          )}
          {booking.status === 'sample_collected' && (
            <button className="btn-primary cs-mt-3" disabled={busy} onClick={() => onAction(
              `/lab-bookings/${booking._id}/processing`,
              'patch',
              { action: 'start', notes: processingNotes },
              'Sample processing started.'
            )} type="button">Start processing</button>
          )}
          {booking.status === 'processing' && (
            <button className="btn-primary cs-mt-3" disabled={busy} onClick={() => {
              if (window.confirm('Mark this test as completed?')) {
                onAction(`/lab-bookings/${booking._id}/processing`, 'patch', {
                  action: 'complete',
                  notes: processingNotes,
                }, 'Test marked completed.');
              }
            }} type="button">Mark test completed</button>
          )}
          {booking.status === 'completed' && (
            <p className="cs-lab-completed-msg">Completed {formatDate(booking.processing?.completedAt)}</p>
          )}
        </div>
      )}

      {section === 'results' && (
        <div className="cs-lab-card-section">
          {resultSubmitted ? (
            <div className="cs-lab-result-submitted">
              <p className="cs-fw-semibold cs-m-0">Completed test result saved</p>
              <p className="cs-mt-1">{booking.testResult.value} {booking.testResult.unit} · Reference: {booking.testResult.referenceRange || 'Not specified'}</p>
              {booking.testResult.observations && <p className="cs-mt-1">{booking.testResult.observations}</p>}
            </div>
          ) : ['completed', 'processing'].includes(booking.status) ? (
            <div className="cs-lab-form-grid-2">
              <label className="cs-form-label">
                {numericResult ? 'Numeric result' : 'Text result'}
                <input
                  className="form-control cs-form-control-mt"
                  maxLength={numericResult ? undefined : 500}
                  onChange={(event) => setResultValue(event.target.value)}
                  required
                  step={numericResult ? 'any' : undefined}
                  type={numericResult ? 'number' : 'text'}
                  value={resultValue}
                />
              </label>
              <label className="cs-form-label">
                Unit
                <input className="form-control cs-form-control-mt" maxLength={50} onChange={(event) => setUnit(event.target.value)} value={unit} />
              </label>
              <label className="cs-form-label">
                Reference range
                <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setReferenceRange(event.target.value)} value={referenceRange} />
              </label>
              <label className="cs-form-label">
                Observations
                <textarea className="form-control cs-form-control-mt cs-textarea-sm" maxLength={2000} onChange={(event) => setObservations(event.target.value)} value={observations} />
              </label>
              <div className="cs-page-actions cs-col-span-full-sm">
                <button className="btn-secondary" disabled={busy || resultValue === ''} onClick={() => saveResult(false)} type="button">Save draft</button>
                <button
                  className="btn-primary"
                  disabled={busy || booking.status !== 'completed' || resultValue === ''}
                  onClick={() => saveResult(true)}
                  type="button"
                >
                  Submit completed result
                </button>
                {booking.status !== 'completed' && <p className="cs-lab-processing-hint">Complete processing before submitting results.</p>}
              </div>
            </div>
          ) : (
            <p className="cs-lab-wait-note">Complete processing before entering a result.</p>
          )}
        </div>
      )}

      {section === 'reports' && (
        <div className="cs-lab-card-section">
          {report ? (
            <div className="cs-stack-md">
              <div className="cs-consent-title-row">
                <span className={`cs-pill cs-pill--lg ${reportStatus === 'published' ? 'cs-tone-emerald' : 'cs-tone-slate-700'}`}>
                  {pendingRevision ? `Revision ${pendingRevision.revisionNumber} draft` : reportStatus}
                </span>
                <span className="cs-record-meta">{pendingRevision?.originalFilename || report.originalFilename} · Uploaded {formatDate(pendingRevision?.uploadedAt || report.uploadedAt)}</span>
                {(reportStatus === 'draft' || pendingRevision) && (
                  <button className="btn-secondary cs-btn-md-pad cs-btn-flush" disabled={busy} onClick={() => onPreview(report._id, pendingRevision ? 'draft' : undefined)} type="button">Preview PDF</button>
                )}
                {reportStatus === 'draft' && !pendingRevision && (
                  <button className="btn-primary cs-btn-md-pad cs-btn-flush" disabled={busy} onClick={publishReport} type="button">Publish to patient</button>
                )}
                {pendingRevision && (
                  <>
                    <p className="cs-lab-full-note">The current published version remains available until this correction is published. Reason: {pendingRevision.revisionReason}</p>
                    <button className="btn-primary cs-btn-md-pad cs-btn-flush" disabled={busy} onClick={publishReport} type="button">Publish correction</button>
                  </>
                )}
                {reportStatus === 'published' && !pendingRevision && (
                  <p className="cs-lab-published-note">Published version {report.revision || 1} is available to the patient.</p>
                )}
              </div>
              {reportStatus === 'published' && !pendingRevision && (
                <form className="cs-lab-upload-form" onSubmit={(event) => {
                  event.preventDefault();
                  const file = event.currentTarget.elements.report.files?.[0];
                  if (file) onUpload(booking, file, revisionReason);
                }}>
                  <label className="cs-form-label cs-flex-1">
                    Correction reason
                    <input className="form-control cs-form-control-mt" maxLength={500} onChange={(event) => setRevisionReason(event.target.value)} required value={revisionReason} />
                  </label>
                  <label className="cs-form-label cs-flex-1">
                    Upload corrected report PDF
                    <input accept="application/pdf,.pdf" className="form-control cs-form-control-mt" name="report" required type="file" />
                  </label>
                  <button className="btn-secondary" disabled={busy || !revisionReason.trim()} type="submit">Save correction draft</button>
                </form>
              )}
            </div>
          ) : ['completed', 'awaiting_verification'].includes(booking.status) && resultSubmitted ? (
            <form className="cs-lab-upload-form" onSubmit={(event) => {
              event.preventDefault();
              const file = event.currentTarget.elements.report.files?.[0];
              if (file) onUpload(booking, file);
            }}>
              <label className="cs-form-label cs-flex-1">
                Upload report PDF
                <input accept="application/pdf,.pdf" className="form-control cs-form-control-mt" name="report" required type="file" />
              </label>
              <button className="btn-primary" disabled={busy} type="submit">Save report draft</button>
            </form>
          ) : (
            <p className="cs-lab-wait-note">Complete and submit test results before uploading a report draft.</p>
          )}
        </div>
      )}
    </article>
  );
}

export function LabStaffPortalPage() {
  const { setUser } = useAuth();
  const location = useLocation();
  const [dashboard, setDashboard] = useState(null);
  const [bookingsResult, setBookingsResult] = useState(null);
  const [activityResult, setActivityResult] = useState(null);
  const [errorState, setErrorState] = useState({ section: '', message: '' });
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [previewUrl, setPreviewUrl] = useState('');
  const path = location.pathname.replace('/lab-dashboard/', '');
  const section = path === '/lab-dashboard' || path === 'lab-dashboard' ? 'overview'
    : location.pathname === '/lab-dashboard' ? 'overview'
      : path === 'activity' ? 'activity'
        : path;
  const config = pageConfig[section];
  const error = errorState.section === section ? errorState.message : '';

  useEffect(() => {
    let active = true;
    if (section === 'overview') {
      withAuthRefresh(() => api.get('/lab-bookings/dashboard', { params: { page: 1, limit: 10 } }))
        .then(({ data }) => {
          if (active) {
            setDashboard(data.data);
            setErrorState({ section: '', message: '' });
          }
        })
        .catch((requestError) => {
          if (!active) return;
          if (requestError.response?.status === 401) setUser(null);
          setErrorState({
            section,
            message: getApiErrorMessage(requestError, 'The laboratory dashboard could not be loaded.'),
          });
        });
    } else if (section === 'activity') {
      withAuthRefresh(() => api.get('/lab-bookings/activity'))
        .then(({ data }) => {
          if (active) {
            setActivityResult(data.data.activity);
            setErrorState({ section: '', message: '' });
          }
        })
        .catch((requestError) => {
          if (!active) return;
          if (requestError.response?.status === 401) setUser(null);
          setErrorState({
            section,
            message: getApiErrorMessage(requestError, 'Laboratory activity could not be loaded.'),
          });
        });
    } else if (config) {
      const params = { page, limit: 10, status: config.statuses };
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.q = search.trim();
      if (from) params.from = from;
      if (to) params.to = to;
      withAuthRefresh(() => api.get('/lab-bookings/workboard', { params }))
        .then(({ data }) => {
          if (active) {
            setBookingsResult(data.data);
            setErrorState({ section: '', message: '' });
          }
        })
        .catch((requestError) => {
          if (!active) return;
          if (requestError.response?.status === 401) setUser(null);
          setErrorState({
            section,
            message: getApiErrorMessage(requestError, 'Assigned laboratory bookings could not be loaded.'),
          });
        });
    }
    return () => {
      active = false;
    };
  }, [config, from, page, reloadKey, search, section, setUser, statusFilter, to]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const bookings = bookingsResult?.bookings || [];
  const pagination = bookingsResult?.pagination;
  const emptyLabel = config?.title || 'records';

  async function performAction(pathname, method, payload, successMessage) {
    const id = pathname.split('/')[2] || pathname.split('/')[1] || 'request';
    setBusyId(id);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.request({ url: pathname, method, data: payload }));
      setNotice(successMessage);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The laboratory update could not be saved.'));
    } finally {
      setBusyId('');
    }
  }

  async function uploadReport(booking, file, revisionReason) {
    if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) {
      setActionError('Choose a PDF report file.');
      return;
    }
    const formData = new FormData();
    formData.append('report', file);
    if (revisionReason) formData.append('revisionReason', revisionReason);
    setBusyId(booking._id);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.post(`/reports/upload/${booking._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }));
      setNotice(revisionReason
        ? 'Correction draft saved. Review and publish it when ready.'
        : 'Report draft saved securely. Review and publish it when ready.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The report could not be uploaded.'));
    } finally {
      setBusyId('');
    }
  }

  async function previewReport(reportId, revision) {
    setActionError('');
    try {
      const { data } = await withAuthRefresh(() => api.get(`/reports/${reportId}/download`, {
        responseType: 'blob',
        params: revision ? { revision } : undefined,
      }));
      const nextUrl = URL.createObjectURL(data);
      setPreviewUrl((currentUrl) => {
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        return nextUrl;
      });
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The report could not be previewed.'));
    }
  }

  function setFilter(update) {
    setPage(1);
    update();
  }

  if (section === 'overview') {
    if (error) return <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />;
    if (!dashboard) return <SkeletonCards count={6} />;
    if (!dashboard.labs?.length) {
      return (
        <section className="cs-alert-amber">
          <h1 className="cs-alert-amber-title">No laboratory is assigned to this account</h1>
          <p className="cs-alert-amber-body">Ask an administrator to assign your account to a laboratory before managing test requests.</p>
        </section>
      );
    }
    const stats = dashboard.statistics;
    const overviewCards = [
      ['Total tests today', stats.today, CalendarDays, 'Scheduled today'],
      ['Pending test requests', stats.pendingRequests, Clock3, 'Awaiting your response'],
      ['Samples collected', stats.samplesCollected, CheckCircle2, 'Collection completed'],
      ['Tests in progress', stats.inProgress, FlaskConical, `Active processing · ${stats.delayed || 0} delayed`],
      ['Report drafts', stats.draftReports, ShieldCheck, 'Awaiting lab publication'],
      ['Completed tests', stats.completed, Microscope, 'Processing completed'],
    ];
    const maxStatusCount = Math.max(1, ...Object.values(dashboard.statusOverview || {}));
    return (
      <div className="cs-stack-lg">
        <div className="cs-flex-between-start">
          <div>
            <p className="cs-lab-eyebrow">Assigned laboratory workspace</p>
            <h1 className="cs-lab-welcome-h1">Welcome back, {dashboard.labs[0].name}</h1>
            <p className="cs-lab-lead">A live view of bookings and assigned laboratory work.</p>
          </div>
          <Link className="btn-secondary" to="/lab-dashboard/requests"><Search size={16} /> View requests</Link>
        </div>

        <section aria-label="Laboratory statistics" className="cs-lab-stat-grid">
          {overviewCards.map(([label, value, Icon, caption]) => (
            <article className="cs-panel-sm" key={label}>
              <div className="cs-lab-stat-head">
                <p className="cs-lab-stat-label">{label}</p>
                <Icon aria-hidden="true" className="cs-lab-icon-teal" size={18} />
              </div>
              <p className="cs-lab-stat-value">{value ?? 0}</p>
              <p className="cs-lab-stat-caption">{caption}</p>
            </article>
          ))}
        </section>

        <section className="cs-split-2 cs-split-2--lg">
          <article className="cs-panel-sm">
            <div className="cs-widget-head">
              <div><h2 className="cs-card-title-navy">Recent test bookings</h2><p className="cs-subcopy-xs">Latest work assigned to your lab</p></div>
              <Link className="cs-lab-link-teal" to="/lab-dashboard/requests">View all</Link>
            </div>
            {dashboard.managedBookings?.length ? (
              <ul className="cs-divide-list">
                {dashboard.managedBookings.slice(0, 5).map((booking) => (
                  <li className="cs-divide-item cs-divide-row-item" key={booking._id}>
                    <span className="cs-min-w-0"><span className="cs-lab-booking-title">{booking.testId?.name || booking.bookingDetails?.testName}</span><span className="cs-lab-booking-subline">{booking.patientId?.firstName} {booking.patientId?.lastName} · {formatDate(booking.scheduledAt)}</span></span>
                    <span className={`cs-pill cs-pill--xs cs-shrink-0 ${statusStyle(booking.status)}`}>{statusLabels[booking.status] || booking.status}</span>
                  </li>
                ))}
              </ul>
            ) : <div className="cs-mt-4"><EmptyState title="No test bookings yet" message="Assigned bookings will appear here." /></div>}
          </article>

          <article className="cs-panel-sm">
            <div className="cs-widget-head">
              <div><h2 className="cs-card-title-navy">Urgent test requests</h2><p className="cs-subcopy-xs">Requests requiring priority review</p></div>
              <AlertTriangle className="cs-lab-icon-rose" size={18} />
            </div>
            {dashboard.urgentRequests?.length ? (
              <ul className="cs-divide-list">
                {dashboard.urgentRequests.map((booking) => (
                  <li className="cs-divide-item cs-divide-row-item" key={booking._id}>
                    <span><span className="cs-lab-booking-title">{booking.testId?.name || booking.bookingDetails?.testName}</span><span className="cs-lab-booking-subline">{booking.patientId?.firstName} {booking.patientId?.lastName} · {formatDate(booking.scheduledAt)}</span></span>
                    <span className="cs-pill cs-pill--lg cs-tone-rose">Urgent</span>
                  </li>
                ))}
              </ul>
            ) : <div className="cs-mt-4"><EmptyState title="No urgent requests" message="Urgent bookings for assigned laboratories will appear here." /></div>}
          </article>
        </section>

        <section className="cs-split-2 cs-split-2--lg">
          <article className="cs-panel-sm">
            <h2 className="cs-card-title-navy">Test status overview</h2>
            <p className="cs-subcopy-xs">Current status distribution for assigned bookings</p>
            <ul className="cs-lab-status-list">
              {Object.entries(dashboard.statusOverview || {}).map(([status, count]) => (
                <li className="cs-lab-status-row" key={status}>
                  <span className="cs-lab-status-name">{statusLabels[status] || status.replaceAll('_', ' ')}</span>
                  <span className="cs-lab-progress-track"><span className="cs-lab-progress-fill" style={{ width: `${Math.max(3, (count / maxStatusCount) * 100)}%` }} /></span>
                  <strong className="cs-lab-status-count">{count}</strong>
                </li>
              ))}
              {!Object.keys(dashboard.statusOverview || {}).length && <li className="cs-lab-wait-note">No status data available.</li>}
            </ul>
          </article>

          <article className="cs-panel-sm">
            <div className="cs-widget-head"><div><h2 className="cs-card-title-navy">Recent activities</h2><p className="cs-subcopy-xs">Your latest laboratory actions</p></div><Link className="cs-lab-link-teal" to="/lab-dashboard/activity">View history</Link></div>
            {dashboard.recentActivities?.length ? (
              <ul className="cs-lab-activity-list">
                {dashboard.recentActivities.map((item) => (
                  <li className="cs-lab-activity-item" key={item._id}>
                    <span className="cs-lab-activity-icon"><Activity aria-hidden="true" size={15} /></span>
                    <span><span className="cs-lab-activity-name">{item.action.replaceAll('.', ' ').replaceAll('_', ' ')}</span><span className="cs-lab-activity-meta">{formatDate(item.createdAt)} · {item.resourceType}</span></span>
                  </li>
                ))}
              </ul>
            ) : <p className="cs-lab-wait-note cs-mt-4">Actions you take in the laboratory workspace will appear here.</p>}
          </article>
        </section>
      </div>
    );
  }

  if (section === 'activity') {
    if (error) return <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />;
    if (!activityResult) return <LoadingState label="Loading laboratory activity" />;
    return (
      <div>
        <div className="cs-mb-5"><h1 className="cs-portal-h1">Activity history</h1><p className="cs-copy-slate">Read-only audit history of your laboratory actions.</p></div>
        {!activityResult.length ? <EmptyState title="No activity recorded" message="Your actions will appear here after you manage laboratory work." /> : (
          <ol className="cs-lab-history-list">
            {activityResult.map((item) => (
              <li className="cs-lab-history-item" key={item._id}>
                <span className="cs-consent-icon"><Activity size={18} /></span>
                <span><strong className="cs-lab-history-title">{item.action.replaceAll('.', ' ').replaceAll('_', ' ')}</strong><span className="cs-record-meta cs-mt-1">{formatDate(item.createdAt)} · {item.resourceType} · {item.resourceId}</span></span>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  }

  if (!config) return <ErrorState message="This laboratory section could not be found." />;
  if (error && !bookingsResult) return <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />;
  if (!bookingsResult) return <LoadingState label={`Loading ${config.title.toLowerCase()}`} />;

  const filterStatuses = section === 'requests'
    ? [['', 'All requests'], ['requested', 'Pending'], ['confirmed', 'Accepted'], ['rejected', 'Rejected']]
    : section === 'sample-collection'
      ? [['', 'All'], ['confirmed', 'Awaiting collection']]
      : section === 'processing'
        ? [['', 'All processing'], ['sample_collected', 'Collected'], ['processing', 'In progress'], ['completed', 'Completed']]
        : section === 'results'
          ? [['', 'All results'], ['completed', 'Results / reports in progress'], ['awaiting_verification', 'Legacy pending report']]
          : [['', 'All reports'], ['completed', 'Report needed'], ['awaiting_verification', 'Legacy pending report'], ['report_ready', 'Published']];

  return (
    <div>
      <div className="cs-flex-between-end">
        <div><h1 className="cs-portal-h1">{config.title}</h1><p className="cs-copy-slate">{config.description}</p></div>
        <span className="cs-stat-label">{pagination.total} assigned booking{pagination.total === 1 ? '' : 's'}</span>
      </div>

      <div className="cs-filter-card-grid-4 cs-mt-5">
        <label className="cs-filter-label">Search bookings
          <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setFilter(() => setSearch(event.target.value))} placeholder="Patient or test name" value={search} />
        </label>
        <label className="cs-filter-label">Status
          <select className="form-control cs-form-control-mt" onChange={(event) => setFilter(() => setStatusFilter(event.target.value))} value={statusFilter}>
            {filterStatuses.map(([value, label]) => <option key={value || 'all'} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="cs-filter-label">From date
          <input className="form-control cs-form-control-mt" onChange={(event) => setFilter(() => setFrom(event.target.value))} type="date" value={from} />
        </label>
        <label className="cs-filter-label">To date
          <input className="form-control cs-form-control-mt" onChange={(event) => setFilter(() => setTo(event.target.value))} type="date" value={to} />
        </label>
      </div>

      {actionError && <p className="cs-error-inline cs-mt-4" role="alert">{actionError}</p>}
      {notice && <p className="cs-notice-inline cs-mt-4" role="status">{notice}</p>}
      {error && <p className="cs-error-inline cs-mt-4" role="alert">{error}</p>}

      {!bookings.length ? (
        <div className="cs-mt-5"><EmptyState title={`No ${emptyLabel.toLowerCase()} found`} message="Try adjusting the filters or check again when new assigned work arrives." /></div>
      ) : (
        <div className="cs-stack-md cs-mt-5">
          {bookings.map((booking) => (
            <BookingCard
              booking={booking}
              busy={busyId === booking._id}
              key={booking._id}
              onAction={performAction}
              onPreview={previewReport}
              onUpload={uploadReport}
              section={section}
            />
          ))}
        </div>
      )}

      {previewUrl && (
        <div aria-label="Report preview" aria-modal="true" className="cs-modal-overlay cs-modal-overlay--preview" role="dialog">
          <div className="cs-modal-card--preview">
            <div className="cs-widget-head cs-mb-3">
              <h2 className="cs-card-title-navy">Secure report preview</h2>
              <button className="btn-secondary cs-btn-md-pad cs-btn-flush" onClick={() => setPreviewUrl('')} type="button">Close preview</button>
            </div>
            <iframe className="cs-preview-frame" src={previewUrl} title="Laboratory report PDF preview" />
          </div>
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label={`${config.title} pagination`} className="cs-border-pagination">
          <button className="btn-secondary cs-btn-xs-pad" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button"><ArrowLeft size={15} /> Previous</button>
          <p className="cs-pagination-copy">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary cs-btn-xs-pad" disabled={page >= pagination.pages} onClick={() => setPage((value) => value + 1)} type="button">Next <ArrowRight size={15} /></button>
        </nav>
      )}
    </div>
  );
}
