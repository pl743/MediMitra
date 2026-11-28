import { useEffect, useMemo, useState } from 'react';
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
    description: 'Enter validated test results, save drafts, and submit results for verification.',
    statuses: 'completed,awaiting_verification',
  },
  reports: {
    title: 'Medical reports',
    description: 'Upload reports for assigned bookings and track the verification workflow.',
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
  awaiting_verification: 'Awaiting verification',
  report_ready: 'Published',
  cancelled: 'Cancelled',
};

function formatDate(value) {
  if (!value) return 'Not recorded';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function statusStyle(status) {
  if (status === 'report_ready' || status === 'completed') return 'bg-emerald-50 text-emerald-800';
  if (status === 'rejected' || status === 'cancelled') return 'bg-slate-100 text-slate-700';
  if (status === 'awaiting_verification') return 'bg-violet-50 text-violet-800';
  if (status === 'requested') return 'bg-amber-50 text-amber-800';
  return 'bg-blue-50 text-blue-800';
}

function BookingCard({ booking, section, busy, onAction, onUpload, onPreview }) {
  const [rejectionReason, setRejectionReason] = useState('');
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

  async function saveResult(submit) {
    if (submit && !window.confirm('Submit this result for verification? Submitted results are locked while under review.')) return;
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
    }, submit ? 'Result submitted for verification.' : 'Result draft saved.');
  }

  async function submitReport() {
    if (!report?._id || !window.confirm('Submit this report to an administrator for verification?')) return;
    await onAction(`/reports/${report._id}/submit`, 'post', {}, 'Report submitted for verification.');
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold text-[#102a43]">{testName}</h2>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(booking.status)}`}>
              {statusLabels[booking.status] || booking.status}
            </span>
            {booking.priority === 'urgent' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">
                <AlertTriangle aria-hidden="true" size={13} /> Urgent
              </span>
            )}
            {booking.isDelayed && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">Delayed</span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-700">{patientName}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><CalendarDays size={13} /> {formatDate(booking.scheduledAt)}</span>
            <span>{booking.labId?.name || booking.bookingDetails?.labName}</span>
            <span className="capitalize">{booking.collectionType?.replaceAll('_', ' ')}</span>
          </p>
          {booking.collectionType === 'home_collection' && booking.bookingDetails?.collectionAddress && (
            <p className="mt-2 text-sm text-slate-600">Collection address: {booking.bookingDetails.collectionAddress}</p>
          )}
          {booking.rejectionReason && <p className="mt-2 text-sm text-rose-700">Rejection reason: {booking.rejectionReason}</p>}
        </div>
        <p className="shrink-0 text-xs text-slate-400">Booking {booking._id.slice(-8)}</p>
      </div>

      {section === 'requests' && booking.status === 'requested' && (
        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <label className="text-sm font-semibold text-slate-700">
            Rejection reason (required to reject)
            <input className="form-control mt-1.5" maxLength={500} onChange={(event) => setRejectionReason(event.target.value)} value={rejectionReason} />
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
            className="btn-secondary border-rose-200 text-rose-700"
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
        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            Sample type
            <input className="form-control mt-1.5" maxLength={100} onChange={(event) => setCollectionType(event.target.value)} required value={collectionType} />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Collection notes
            <input className="form-control mt-1.5" maxLength={1000} onChange={(event) => setCollectionNotes(event.target.value)} value={collectionNotes} />
          </label>
          <button
            className="btn-primary sm:col-span-2 sm:justify-self-start"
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
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Reason sample was not collected
            <input className="form-control mt-1.5" maxLength={500} onChange={(event) => setNotCollectedReason(event.target.value)} value={notCollectedReason} />
          </label>
          <button
            className="btn-secondary border-amber-200 text-amber-800 sm:col-span-2 sm:justify-self-start"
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
        <div className="mt-5 border-t border-slate-100 pt-4">
          {booking.sample?.collectedAt && (
            <p className="text-xs text-slate-500">Collected {formatDate(booking.sample.collectedAt)} · {booking.sample.type || 'Sample type not specified'}</p>
          )}
          {['sample_collected', 'processing'].includes(booking.status) && (
            <label className="mt-3 block text-sm font-semibold text-slate-700">
              Processing notes
              <textarea className="form-control mt-1.5 min-h-20" maxLength={1000} onChange={(event) => setProcessingNotes(event.target.value)} value={processingNotes} />
            </label>
          )}
          {booking.status === 'sample_collected' && (
            <button className="btn-primary mt-3" disabled={busy} onClick={() => onAction(
              `/lab-bookings/${booking._id}/processing`,
              'patch',
              { action: 'start', notes: processingNotes },
              'Sample processing started.'
            )} type="button">Start processing</button>
          )}
          {booking.status === 'processing' && (
            <button className="btn-primary mt-3" disabled={busy} onClick={() => {
              if (window.confirm('Mark this test as completed?')) {
                onAction(`/lab-bookings/${booking._id}/processing`, 'patch', {
                  action: 'complete',
                  notes: processingNotes,
                }, 'Test marked completed.');
              }
            }} type="button">Mark test completed</button>
          )}
          {booking.status === 'completed' && (
            <p className="mt-3 text-sm font-medium text-emerald-800">Completed {formatDate(booking.processing?.completedAt)}</p>
          )}
        </div>
      )}

      {section === 'results' && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          {resultSubmitted ? (
            <div className="rounded-xl bg-violet-50 p-4 text-sm text-violet-950">
              <p className="font-semibold">Result submitted for verification</p>
              <p className="mt-1">{booking.testResult.value} {booking.testResult.unit} · Reference: {booking.testResult.referenceRange || 'Not specified'}</p>
              {booking.testResult.observations && <p className="mt-1">{booking.testResult.observations}</p>}
            </div>
          ) : ['completed', 'processing'].includes(booking.status) ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                {numericResult ? 'Numeric result' : 'Text result'}
                <input
                  className="form-control mt-1.5"
                  maxLength={numericResult ? undefined : 500}
                  onChange={(event) => setResultValue(event.target.value)}
                  required
                  step={numericResult ? 'any' : undefined}
                  type={numericResult ? 'number' : 'text'}
                  value={resultValue}
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Unit
                <input className="form-control mt-1.5" maxLength={50} onChange={(event) => setUnit(event.target.value)} value={unit} />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Reference range
                <input className="form-control mt-1.5" maxLength={100} onChange={(event) => setReferenceRange(event.target.value)} value={referenceRange} />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Observations
                <textarea className="form-control mt-1.5 min-h-20" maxLength={2000} onChange={(event) => setObservations(event.target.value)} value={observations} />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button className="btn-secondary" disabled={busy || resultValue === ''} onClick={() => saveResult(false)} type="button">Save draft</button>
                <button
                  className="btn-primary"
                  disabled={busy || booking.status !== 'completed' || resultValue === ''}
                  onClick={() => saveResult(true)}
                  type="button"
                >
                  Submit for verification
                </button>
                {booking.status !== 'completed' && <p className="self-center text-xs text-slate-500">Complete processing before submitting results.</p>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Complete processing before entering a result.</p>
          )}
        </div>
      )}

      {section === 'reports' && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          {report ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                report.verificationStatus === 'approved' ? 'bg-emerald-50 text-emerald-800'
                  : report.verificationStatus === 'pending_verification' ? 'bg-violet-50 text-violet-800'
                    : report.verificationStatus === 'rejected' ? 'bg-rose-50 text-rose-800'
                      : 'bg-slate-100 text-slate-700'
              }`}>
                {String(report.verificationStatus || 'draft').replaceAll('_', ' ')}
              </span>
              <span className="text-xs text-slate-500">{report.originalFilename} · Uploaded {formatDate(report.uploadedAt)}</span>
              <button className="btn-secondary px-3 py-2 text-xs" disabled={busy} onClick={() => onPreview(report._id)} type="button">Preview PDF</button>
              {report.verificationStatus === 'draft' && (
                <button className="btn-primary px-3 py-2 text-xs" disabled={busy} onClick={submitReport} type="button">Submit for verification</button>
              )}
              {report.verificationReason && <p className="w-full text-sm text-rose-700">Review note: {report.verificationReason}</p>}
              {booking.status === 'report_ready' && <p className="w-full text-xs font-medium text-emerald-800">Published and available to the patient.</p>}
              {report.verificationStatus === 'rejected' && booking.status === 'awaiting_verification' && (
                <form className="mt-3 flex w-full flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => {
                  event.preventDefault();
                  const file = event.currentTarget.elements.report.files?.[0];
                  if (file) onUpload(booking, file);
                }}>
                  <label className="flex-1 text-sm font-semibold text-slate-700">
                    Upload revised report PDF
                    <input accept="application/pdf,.pdf" className="form-control mt-1.5" name="report" required type="file" />
                  </label>
                  <button className="btn-primary" disabled={busy} type="submit">Upload revision</button>
                </form>
              )}
            </div>
          ) : booking.status === 'awaiting_verification' && resultSubmitted ? (
            <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => {
              event.preventDefault();
              const file = event.currentTarget.elements.report.files?.[0];
              if (file) onUpload(booking, file);
            }}>
              <label className="flex-1 text-sm font-semibold text-slate-700">
                Upload report PDF
                <input accept="application/pdf,.pdf" className="form-control mt-1.5" name="report" required type="file" />
              </label>
              <button className="btn-primary" disabled={busy} type="submit">Upload report</button>
            </form>
          ) : (
            <p className="text-sm text-slate-500">Submit test results before uploading a report for verification.</p>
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
  const emptyLabel = useMemo(() => config?.title || 'records', [config]);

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

  async function uploadReport(booking, file) {
    if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) {
      setActionError('Choose a PDF report file.');
      return;
    }
    const formData = new FormData();
    formData.append('report', file);
    setBusyId(booking._id);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.post(`/reports/upload/${booking._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }));
      setNotice('Report uploaded securely. Preview it and submit it for verification.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The report could not be uploaded.'));
    } finally {
      setBusyId('');
    }
  }

  async function previewReport(reportId) {
    setActionError('');
    try {
      const { data } = await withAuthRefresh(() => api.get(`/reports/${reportId}/download`, { responseType: 'blob' }));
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
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h1 className="text-lg font-bold text-amber-950">No laboratory is assigned to this account</h1>
          <p className="mt-2 text-sm leading-6 text-amber-900">Ask an administrator to assign your account to a laboratory before managing test requests.</p>
        </section>
      );
    }
    const stats = dashboard.statistics;
    const overviewCards = [
      ['Total tests today', stats.today, CalendarDays, 'Scheduled today'],
      ['Pending test requests', stats.pendingRequests, Clock3, 'Awaiting your response'],
      ['Samples collected', stats.samplesCollected, CheckCircle2, 'Collection completed'],
      ['Tests in progress', stats.inProgress, FlaskConical, `Active processing · ${stats.delayed || 0} delayed`],
      ['Reports awaiting verification', stats.awaitingVerification, ShieldCheck, 'Submitted for review'],
      ['Completed tests', stats.completed, Microscope, 'Processing completed'],
    ];
    const maxStatusCount = Math.max(1, ...Object.values(dashboard.statusOverview || {}));
    return (
      <div className="space-y-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-800">Assigned laboratory workspace</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#102a43] sm:text-3xl">Welcome back, {dashboard.labs[0].name}</h1>
            <p className="mt-2 text-sm text-slate-600">A live view of bookings and assigned laboratory work.</p>
          </div>
          <Link className="btn-secondary" to="/lab-dashboard/requests"><Search size={16} /> View requests</Link>
        </div>

        <section aria-label="Laboratory statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {overviewCards.map(([label, value, Icon, caption]) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={label}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-600">{label}</p>
                <Icon aria-hidden="true" className="text-teal-800" size={18} />
              </div>
              <p className="mt-3 text-3xl font-bold text-[#102a43]">{value ?? 0}</p>
              <p className="mt-1 text-xs text-slate-500">{caption}</p>
            </article>
          ))}
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="font-bold text-[#102a43]">Recent test bookings</h2><p className="mt-1 text-xs text-slate-500">Latest work assigned to your lab</p></div>
              <Link className="text-sm font-semibold text-teal-800" to="/lab-dashboard/requests">View all</Link>
            </div>
            {dashboard.managedBookings?.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {dashboard.managedBookings.slice(0, 5).map((booking) => (
                  <li className="flex items-center justify-between gap-3 py-3" key={booking._id}>
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{booking.testId?.name || booking.bookingDetails?.testName}</span><span className="block text-xs text-slate-500">{booking.patientId?.firstName} {booking.patientId?.lastName} · {formatDate(booking.scheduledAt)}</span></span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusStyle(booking.status)}`}>{statusLabels[booking.status] || booking.status}</span>
                  </li>
                ))}
              </ul>
            ) : <div className="mt-4"><EmptyState title="No test bookings yet" message="Assigned bookings will appear here." /></div>}
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="font-bold text-[#102a43]">Urgent test requests</h2><p className="mt-1 text-xs text-slate-500">Requests requiring priority review</p></div>
              <AlertTriangle className="text-rose-600" size={18} />
            </div>
            {dashboard.urgentRequests?.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {dashboard.urgentRequests.map((booking) => (
                  <li className="flex items-center justify-between gap-3 py-3" key={booking._id}>
                    <span><span className="block text-sm font-semibold text-slate-800">{booking.testId?.name || booking.bookingDetails?.testName}</span><span className="text-xs text-slate-500">{booking.patientId?.firstName} {booking.patientId?.lastName} · {formatDate(booking.scheduledAt)}</span></span>
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">Urgent</span>
                  </li>
                ))}
              </ul>
            ) : <div className="mt-4"><EmptyState title="No urgent requests" message="Urgent bookings for assigned laboratories will appear here." /></div>}
          </article>
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-[#102a43]">Test status overview</h2>
            <p className="mt-1 text-xs text-slate-500">Current status distribution for assigned bookings</p>
            <ul className="mt-4 space-y-3">
              {Object.entries(dashboard.statusOverview || {}).map(([status, count]) => (
                <li className="grid grid-cols-[150px_1fr_32px] items-center gap-3 text-sm" key={status}>
                  <span className="truncate text-slate-600">{statusLabels[status] || status.replaceAll('_', ' ')}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-teal-600" style={{ width: `${Math.max(3, (count / maxStatusCount) * 100)}%` }} /></span>
                  <strong className="text-right text-slate-800">{count}</strong>
                </li>
              ))}
              {!Object.keys(dashboard.statusOverview || {}).length && <li className="text-sm text-slate-500">No status data available.</li>}
            </ul>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between"><div><h2 className="font-bold text-[#102a43]">Recent activities</h2><p className="mt-1 text-xs text-slate-500">Your latest laboratory actions</p></div><Link className="text-sm font-semibold text-teal-800" to="/lab-dashboard/activity">View history</Link></div>
            {dashboard.recentActivities?.length ? (
              <ul className="mt-4 space-y-3">
                {dashboard.recentActivities.map((item) => (
                  <li className="flex gap-3" key={item._id}>
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800"><Activity aria-hidden="true" size={15} /></span>
                    <span><span className="block text-sm font-semibold text-slate-700">{item.action.replaceAll('.', ' ').replaceAll('_', ' ')}</span><span className="text-xs text-slate-500">{formatDate(item.createdAt)} · {item.resourceType}</span></span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-sm text-slate-500">Actions you take in the laboratory workspace will appear here.</p>}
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
        <div className="mb-5"><h1 className="text-2xl font-bold text-[#102a43]">Activity history</h1><p className="mt-1 text-sm text-slate-600">Read-only audit history of your laboratory actions.</p></div>
        {!activityResult.length ? <EmptyState title="No activity recorded" message="Your actions will appear here after you manage laboratory work." /> : (
          <ol className="space-y-3">
            {activityResult.map((item) => (
              <li className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4" key={item._id}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800"><Activity size={18} /></span>
                <span><strong className="block text-sm capitalize text-[#102a43]">{item.action.replaceAll('.', ' ').replaceAll('_', ' ')}</strong><span className="mt-1 block text-xs text-slate-500">{formatDate(item.createdAt)} · {item.resourceType} · {item.resourceId}</span></span>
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
          ? [['', 'All results'], ['completed', 'Draft / not submitted'], ['awaiting_verification', 'Awaiting verification']]
          : [['', 'All reports'], ['completed', 'Report needed'], ['awaiting_verification', 'Awaiting verification'], ['report_ready', 'Published']];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold text-[#102a43]">{config.title}</h1><p className="mt-1 text-sm text-slate-600">{config.description}</p></div>
        <span className="text-sm text-slate-500">{pagination.total} assigned booking{pagination.total === 1 ? '' : 's'}</span>
      </div>

      <div className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-semibold text-slate-600">Search bookings
          <input className="form-control mt-1.5" maxLength={100} onChange={(event) => setFilter(() => setSearch(event.target.value))} placeholder="Patient or test name" value={search} />
        </label>
        <label className="text-xs font-semibold text-slate-600">Status
          <select className="form-control mt-1.5" onChange={(event) => setFilter(() => setStatusFilter(event.target.value))} value={statusFilter}>
            {filterStatuses.map(([value, label]) => <option key={value || 'all'} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">From date
          <input className="form-control mt-1.5" onChange={(event) => setFilter(() => setFrom(event.target.value))} type="date" value={from} />
        </label>
        <label className="text-xs font-semibold text-slate-600">To date
          <input className="form-control mt-1.5" onChange={(event) => setFilter(() => setTo(event.target.value))} type="date" value={to} />
        </label>
      </div>

      {actionError && <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
      {notice && <p className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900" role="status">{notice}</p>}
      {error && <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}

      {!bookings.length ? (
        <div className="mt-5"><EmptyState title={`No ${emptyLabel.toLowerCase()} found`} message="Try adjusting the filters or check again when new assigned work arrives." /></div>
      ) : (
        <div className="mt-5 space-y-4">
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
        <div aria-label="Report preview" aria-modal="true" className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 sm:p-8" role="dialog">
          <div className="flex h-full max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl bg-white p-3 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-bold text-[#102a43]">Secure report preview</h2>
              <button className="btn-secondary px-3 py-2" onClick={() => setPreviewUrl('')} type="button">Close preview</button>
            </div>
            <iframe className="min-h-0 flex-1 rounded-xl border border-slate-200" src={previewUrl} title="Laboratory report PDF preview" />
          </div>
        </div>
      )}

      {pagination.pages > 1 && (
        <nav aria-label={`${config.title} pagination`} className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4">
          <button className="btn-secondary px-4 py-2" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button"><ArrowLeft size={15} /> Previous</button>
          <p className="text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</p>
          <button className="btn-secondary px-4 py-2" disabled={page >= pagination.pages} onClick={() => setPage((value) => value + 1)} type="button">Next <ArrowRight size={15} /></button>
        </nav>
      )}
    </div>
  );
}
