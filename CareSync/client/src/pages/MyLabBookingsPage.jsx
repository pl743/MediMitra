import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  FileDown,
  MapPin,
  Microscope,
  Plus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const statusTabs = [
  ['', 'All'],
  ['requested', 'Requested'],
  ['confirmed', 'Confirmed'],
  ['sample_collected', 'Sample Collected'],
  ['processing', 'Processing'],
  ['completed', 'Completed'],
  ['awaiting_verification', 'Awaiting Verification'],
  ['report_ready', 'Report Ready'],
  ['rejected', 'Rejected'],
  ['cancelled', 'Cancelled'],
];

function formatScheduledAt(value) {
  if (!value) return 'Time unavailable';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function statusStyle(status) {
  if (status === 'report_ready' || status === 'completed') return 'bg-emerald-50 text-emerald-800';
  if (status === 'cancelled' || status === 'rejected') return 'bg-slate-100 text-slate-600';
  if (status === 'awaiting_verification') return 'bg-violet-50 text-violet-800';
  if (status === 'confirmed' || status === 'sample_collected' || status === 'processing') {
    return 'bg-blue-50 text-blue-800';
  }
  return 'bg-amber-50 text-amber-800';
}

export function MyLabBookingsPage() {
  const { setUser } = useAuth();
  const [result, setResult] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [cancellingId, setCancellingId] = useState('');
  const [downloadingId, setDownloadingId] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const requestKey = `${page}:${statusFilter}:${reloadKey}`;
  const loading = result?.requestKey !== requestKey;
  const bookings = loading ? [] : result.bookings;
  const error = loading ? '' : result.error;
  const pagination = loading ? null : result.pagination;
  const totalPages = pagination ? Math.ceil(pagination.total / pagination.limit) : 0;

  useEffect(() => {
    let active = true;
    const params = { page, limit: 10 };
    if (statusFilter) params.status = statusFilter;

    withAuthRefresh(() => api.get('/lab-bookings/my', { params }))
      .then(({ data }) => {
        if (active) {
          setResult({
            requestKey,
            bookings: data.data.bookings,
            pagination: data.data.pagination,
            error: '',
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          if (requestError.response?.status === 401) setUser(null);
          setResult({
            requestKey,
            bookings: [],
            pagination: null,
            error: getApiErrorMessage(requestError, 'Your lab booking requests could not be loaded.'),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [page, reloadKey, requestKey, setUser, statusFilter]);

  async function cancelBooking(booking) {
    if (booking.status !== 'requested' || cancellingId) return;
    if (!window.confirm('Cancel this lab booking request?')) return;

    setCancellingId(booking._id);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/lab-bookings/${booking._id}/cancel`, {}));
      setActionNotice('Lab booking cancelled.');
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The booking could not be cancelled. Refresh and check its status.'));
    } finally {
      setCancellingId('');
    }
  }

  async function downloadReport(booking) {
    const reportId = booking.reportId?._id || booking.reportId;
    if (!reportId || booking.status !== 'report_ready' || downloadingId) return;
    setDownloadingId(booking._id);
    setActionError('');
    try {
      const { data } = await withAuthRefresh(() => api.get(`/reports/${reportId}/download`, { responseType: 'blob' }));
      const fileUrl = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = fileUrl;
      anchor.download = booking.reportId?.originalFilename || `lab-report-${reportId}.pdf`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The report could not be downloaded.'));
    } finally {
      setDownloadingId('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-teal-700">Lab Tests &amp; Bookings</p>
          <p className="mt-1 text-sm text-slate-500">
            Track diagnostic test requests, laboratory status, and download your published PDF reports.
          </p>
        </div>
        <Link className="btn-primary px-4 py-2.5 text-sm" to="/lab-tests">
          <Plus aria-hidden="true" size={16} /> Browse &amp; Book Lab Tests
        </Link>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {statusTabs.map(([value, label]) => (
          <button
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              statusFilter === value
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            key={value || 'all'}
            onClick={() => {
              setStatusFilter(value);
              setPage(1);
            }}
            type="button"
          >
            {label}
          </button>
        ))}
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
      {!loading && error && <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />}
      {!loading && !error && bookings.length === 0 && (
        <EmptyState
          message="No lab bookings found for the selected filter. Browse participating laboratories to book a diagnostic test."
          title="No lab bookings yet"
        />
      )}

      {!loading && !error && bookings.length > 0 && (
        <>
          <div className="space-y-3">
            {bookings.map((booking) => {
              const reportReady = booking.status === 'report_ready' && booking.reportId;
              return (
                <article
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.04)] transition hover:border-teal-200"
                  key={booking._id}
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-teal-800">
                          <Microscope aria-hidden="true" size={18} />
                        </span>
                        <div>
                          <h2 className="text-base font-bold text-[#102a43]">
                            {booking.testId?.name || booking.bookingDetails?.testName || 'Diagnostic Test'}
                          </h2>
                          <p className="text-xs text-slate-400">Booking ID: {booking._id}</p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusStyle(
                            booking.status
                          )}`}
                        >
                          {booking.status.replaceAll('_', ' ')}
                        </span>
                        {booking.priority === 'urgent' && <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800">Urgent</span>}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            reportReady ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {reportReady
                            ? 'Report Published'
                            : booking.reportId?.verificationStatus === 'pending_verification'
                              ? 'Under Verification'
                              : booking.reportId?.verificationStatus === 'rejected'
                                ? 'Revision Requested'
                                : 'Report Pending'}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin aria-hidden="true" className="text-teal-700" size={15} />
                          {booking.labId?.name || booking.bookingDetails?.labName || 'Laboratory'}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 aria-hidden="true" className="text-teal-700" size={15} />
                          {formatScheduledAt(booking.scheduledAt)}
                        </span>
                        <span className="capitalize text-slate-500">
                          {booking.collectionType?.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {reportReady && (
                        <button
                          className="btn-primary px-3.5 py-2 text-xs"
                          disabled={downloadingId === booking._id}
                          onClick={() => downloadReport(booking)}
                          type="button"
                        >
                          <FileDown aria-hidden="true" size={14} />
                          {downloadingId === booking._id ? 'Downloading...' : 'Download Report'}
                        </button>
                      )}
                      {booking.status === 'requested' && (
                        <button
                          className="btn-secondary border-rose-200 px-3.5 py-2 text-xs text-rose-700 hover:bg-rose-50"
                          disabled={cancellingId === booking._id}
                          onClick={() => cancelBooking(booking)}
                          type="button"
                        >
                          {cancellingId === booking._id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <nav aria-label="Lab bookings pagination" className="flex items-center justify-between pt-2">
              <button
                className="btn-secondary px-4 py-2 text-xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                type="button"
              >
                <ArrowLeft aria-hidden="true" size={14} /> Previous
              </button>
              <span className="text-xs font-semibold text-slate-600">
                Page {page} of {totalPages}
              </span>
              <button
                className="btn-secondary px-4 py-2 text-xs"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                type="button"
              >
                Next <ArrowRight aria-hidden="true" size={14} />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
