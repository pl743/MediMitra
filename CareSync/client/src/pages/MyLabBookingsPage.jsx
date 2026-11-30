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
import { api, downloadAuthorizedPdf, extractApiErrorMessage, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const statusTabs = [
  ['', 'All'],
  ['requested', 'Requested'],
  ['confirmed', 'Confirmed'],
  ['sample_collected', 'Sample Collected'],
  ['processing', 'Processing'],
  ['completed', 'Completed'],
  ['awaiting_verification', 'Legacy Report Pending'],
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
  if (status === 'report_ready' || status === 'completed') return 'cs-tone-emerald';
  if (status === 'cancelled' || status === 'rejected') return 'cs-tone-slate';
  if (status === 'awaiting_verification') return 'cs-tone-violet';
  if (status === 'confirmed' || status === 'sample_collected' || status === 'processing') {
    return 'cs-tone-blue';
  }
  return 'cs-tone-amber';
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
      const fallbackName = booking.reportId?.originalFilename || `lab-report-${reportId}.pdf`;
      await downloadAuthorizedPdf(`/reports/${reportId}/download`, fallbackName);
      setActionNotice('Lab report PDF downloaded.');
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(await extractApiErrorMessage(requestError, 'The report could not be downloaded.'));
    } finally {
      setDownloadingId('');
    }
  }

  return (
    <div className="cs-page-stack">
      <div className="cs-page-top">
        <div>
          <p className="cs-page-kicker">Lab Tests &amp; Bookings</p>
          <p className="cs-page-desc">
            Track diagnostic test requests, laboratory status, and download your published PDF reports.
          </p>
        </div>
        <Link className="btn-primary cs-btn-pad" to="/lab-tests">
          <Plus aria-hidden="true" size={16} /> Browse &amp; Book Lab Tests
        </Link>
      </div>

      {/* Status Filter */}
      <div className="cs-tab-bar">
        {statusTabs.map(([value, label]) => (
          <button
            className={`cs-tab-btn${statusFilter === value ? ' cs-tab-btn--active' : ''}`}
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
        <p className="cs-error-inline" role="alert">
          {actionError}
        </p>
      )}
      {actionNotice && (
        <p className="cs-notice-inline" role="status">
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
          <div className="cs-stack-sm">
            {bookings.map((booking) => {
              const publishedReport = booking.reportId?.status === 'published'
                || (!booking.reportId?.status && ['approved', undefined].includes(booking.reportId?.verificationStatus));
              const reportReady = booking.status === 'report_ready' && booking.reportId && publishedReport;
              const visibleBookingStatus = booking.status === 'report_ready' && !reportReady ? 'completed' : booking.status;
              return (
                <article
                  className="cs-panel-card--soft cs-panel-card--hover"
                  key={booking._id}
                >
                  <div className="cs-list-item-row">
                    <div className="cs-list-item-left">
                      <div className="cs-list-item-title-row">
                        <span className="cs-booking-tile">
                          <Microscope aria-hidden="true" size={18} />
                        </span>
                        <div>
                          <h2 className="cs-card-title-navy">
                            {booking.testId?.name || booking.bookingDetails?.testName || 'Diagnostic Test'}
                          </h2>
                          <p className="cs-booking-id">Booking ID: {booking._id}</p>
                        </div>
                        <span
                          className={`cs-pill cs-caps ${statusStyle(
                            visibleBookingStatus
                          )}`}
                        >
                          {visibleBookingStatus.replaceAll('_', ' ')}
                        </span>
                        {booking.priority === 'urgent' && <span className="cs-pill cs-tone-rose">Urgent</span>}
                        <span
                          className={`cs-pill ${
                            reportReady ? 'cs-tone-emerald' : 'cs-tone-slate'
                          }`}
                        >
                          {reportReady
                            ? 'Report Published'
                            : (booking.reportId?.status || booking.reportId?.verificationStatus) === 'draft'
                              || booking.reportId?.verificationStatus === 'pending_verification'
                              ? 'Report Draft'
                              : booking.reportId?.verificationStatus === 'rejected'
                                ? 'Revision Requested'
                                : 'Report Pending'}
                        </span>
                      </div>

                      <div className="cs-list-item-meta">
                        <span className="cs-list-meta-item">
                          <MapPin aria-hidden="true" className="cs-icon-teal" size={15} />
                          {booking.labId?.name || booking.bookingDetails?.labName || 'Laboratory'}
                        </span>
                        <span className="cs-list-meta-item">
                          <Clock3 aria-hidden="true" className="cs-icon-teal" size={15} />
                          {formatScheduledAt(booking.scheduledAt)}
                        </span>
                        <span className="cs-caps-muted">
                          {booking.collectionType?.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="cs-page-actions">
                      {reportReady && (
                        <button
                          className="btn-primary cs-btn-sm-pad"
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
                          className="btn-secondary cs-btn-danger-outline cs-btn-sm-pad"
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
            <nav aria-label="Lab bookings pagination" className="cs-portal-pagination">
              <button
                className="btn-secondary cs-btn-xs-pad"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                type="button"
              >
                <ArrowLeft aria-hidden="true" size={14} /> Previous
              </button>
              <span className="cs-portal-pagination-label">
                Page {page} of {totalPages}
              </span>
              <button
                className="btn-secondary cs-btn-xs-pad"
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
