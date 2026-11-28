import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Eye,
  MapPin,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const cancellableStatuses = new Set(['booked', 'confirmed']);

const statusTabs = [
  ['', 'All'],
  ['booked', 'Pending / Booked'],
  ['confirmed', 'Confirmed'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
];

function doctorName(appointment) {
  const doctor = appointment.doctorId;
  if (!doctor) return appointment.bookingDetails?.doctorName || 'Doctor';
  return `Dr. ${doctor.firstName || ''} ${doctor.lastName || ''}`.trim();
}

function formatAppointmentTime(value) {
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
  if (status === 'completed') return 'cs-tone-teal';
  if (status === 'cancelled' || status === 'no_show') return 'cs-tone-slate';
  if (status === 'confirmed') return 'cs-tone-blue';
  return 'cs-tone-amber';
}

export function MyAppointmentsPage() {
  const { setUser } = useAuth();
  const [appointmentResult, setAppointmentResult] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const requestKey = `${page}:${statusFilter}:${appliedSearch}:${dateFrom}:${dateTo}:${reloadKey}`;
  const isLoading = appointmentResult?.requestKey !== requestKey;
  const appointments = isLoading ? [] : appointmentResult.appointments;
  const error = isLoading ? '' : appointmentResult.error;
  const pagination = isLoading ? null : appointmentResult.pagination;
  const totalPages = pagination ? Math.ceil(pagination.total / pagination.limit) : 0;

  useEffect(() => {
    let active = true;
    const params = { page, limit: 10 };
    if (statusFilter) params.status = statusFilter;
    if (appliedSearch) params.q = appliedSearch;
    if (dateFrom) params.from = dateFrom;
    if (dateTo) params.to = dateTo;

    withAuthRefresh(() => api.get('/appointments/my', { params }))
      .then(({ data }) => {
        if (active) {
          setAppointmentResult({
            requestKey,
            appointments: data.data.appointments,
            pagination: data.data.pagination,
            error: '',
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          if (requestError.response?.status === 401) setUser(null);
          setAppointmentResult({
            requestKey,
            appointments: [],
            pagination: null,
            error: getApiErrorMessage(
              requestError,
              'Your appointments could not be loaded. Check your connection and try again.'
            ),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [appliedSearch, dateFrom, dateTo, page, reloadKey, requestKey, setUser, statusFilter]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  }

  function clearFilters() {
    setStatusFilter('');
    setSearchInput('');
    setAppliedSearch('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  async function cancelAppointment(appointment) {
    if (!cancellableStatuses.has(appointment.status) || cancellingId) return;
    if (!window.confirm('Cancel this appointment? The time slot will be released.')) return;

    setCancellingId(appointment._id);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/appointments/${appointment._id}/cancel`, {}));
      setActionNotice('Appointment cancelled and slot released.');
      setSelectedAppointment(null);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(
        getApiErrorMessage(
          requestError,
          'We could not cancel this appointment. Refresh and check its current status.'
        )
      );
    } finally {
      setCancellingId('');
    }
  }

  return (
    <div className="cs-page-stack">
      <div className="cs-page-top">
        <div>
          <p className="cs-page-kicker">My Appointments</p>
          <p className="cs-page-desc">
            Track upcoming consultations, review past visits, and cancel eligible bookings.
          </p>
        </div>
        <div className="cs-page-actions">
          <Link className="btn-secondary cs-btn-pad" to="/waitlist">
            My Waitlist
          </Link>
          <Link className="btn-primary cs-btn-pad" to="/doctors">
            <Stethoscope aria-hidden="true" size={16} /> Book Appointment
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="cs-filter-card">
        <div className="cs-records-tabs">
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

        <form className="cs-appt-search-grid" onSubmit={handleSearchSubmit}>
          <div className="cs-search-icon-wrap cs-appt-search-span2">
            <Search aria-hidden="true" className="cs-search-icon-svg" size={16} />
            <input
              aria-label="Search by doctor or reason"
              className="form-control cs-search-input-padded"
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search doctor name or reason..."
              type="search"
              value={searchInput}
            />
          </div>
          <input
            aria-label="From date"
            className="form-control cs-date-input"
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            type="date"
            value={dateFrom}
          />
          <div className="cs-to-date-row">
            <input
              aria-label="To date"
              className="form-control cs-date-input"
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              type="date"
              value={dateTo}
            />
            <button className="btn-primary cs-shrink-0 cs-btn-pad cs-btn-xs-pad" type="submit">
              Search
            </button>
          </div>
        </form>

        {(statusFilter || appliedSearch || dateFrom || dateTo) && (
          <div className="cs-filters-active-bar">
            <span>Filters active</span>
            <button className="cs-clear-filters-btn" onClick={clearFilters} type="button">
              Clear all filters
            </button>
          </div>
        )}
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

      {isLoading && <SkeletonList count={4} />}
      {!isLoading && error && <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />}
      {!isLoading && !error && appointments.length === 0 && (
        <EmptyState
          message="No appointments match your current filter. Browse verified doctors to book a new visit."
          title="No appointments found"
        />
      )}

      {!isLoading && !error && appointments.length > 0 && (
        <>
          <div className="cs-stack-sm">
            {appointments.map((appointment) => {
              const canCancel = cancellableStatuses.has(appointment.status);
              return (
                <article
                  className="cs-panel-card--soft cs-panel-card--hover"
                  key={appointment._id}
                >
                  <div className="cs-list-item-row">
                    <div className="cs-list-item-left">
                      <div className="cs-list-item-title-row">
                        <h2 className="cs-card-title-navy">{doctorName(appointment)}</h2>
                        <span
                          className={`cs-pill cs-caps ${statusStyle(
                            appointment.status
                          )}`}
                        >
                          {appointment.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="cs-list-item-meta">
                        <span className="cs-list-meta-item">
                          <Clock3 aria-hidden="true" className="cs-icon-teal" size={15} />
                          {formatAppointmentTime(appointment.bookingDetails?.slotStartTime)}
                        </span>
                        {appointment.providerId?.name && (
                          <span className="cs-list-meta-item">
                            <MapPin aria-hidden="true" className="cs-icon-teal" size={15} />
                            {appointment.providerId.name}
                          </span>
                        )}
                      </div>
                      {appointment.reasonForVisit && (
                        <p className="cs-page-desc">Reason: {appointment.reasonForVisit}</p>
                      )}
                    </div>

                    <div className="cs-page-actions">
                      <button
                        className="btn-secondary cs-btn-sm-pad"
                        onClick={() => setSelectedAppointment(appointment)}
                        type="button"
                      >
                        <Eye aria-hidden="true" size={14} /> Details
                      </button>
                      {canCancel && (
                        <button
                          className="btn-secondary cs-btn-danger-outline cs-btn-sm-pad"
                          disabled={cancellingId === appointment._id}
                          onClick={() => cancelAppointment(appointment)}
                          type="button"
                        >
                          {cancellingId === appointment._id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <nav aria-label="Appointments pagination" className="cs-portal-pagination">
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

      {selectedAppointment && (
        <div
          aria-modal="true"
          className="cs-modal-overlay"
          role="dialog"
        >
          <div className="cs-modal-card">
            <div className="cs-modal-head">
              <div>
                <p className="cs-section-kicker">Appointment Details</p>
                <h3 className="cs-section-heading-navy cs-section-heading-navy--mt">{doctorName(selectedAppointment)}</h3>
              </div>
              <button
                aria-label="Close details"
                className="cs-modal-close"
                onClick={() => setSelectedAppointment(null)}
                type="button"
              >
                <X size={18} />
              </button>
            </div>
            <dl className="cs-modal-dl">
              <div className="cs-modal-dl-row">
                <dt>Status</dt>
                <dd className="cs-modal-dd-strong">
                  {selectedAppointment.status.replace('_', ' ')}
                </dd>
              </div>
              <div className="cs-modal-dl-row">
                <dt>Scheduled Time</dt>
                <dd>
                  {formatAppointmentTime(selectedAppointment.bookingDetails?.slotStartTime)}
                </dd>
              </div>
              {selectedAppointment.providerId?.name && (
                <div className="cs-modal-dl-row">
                  <dt>Clinic / Hospital</dt>
                  <dd>{selectedAppointment.providerId.name}</dd>
                </div>
              )}
              {selectedAppointment.bookingDetails?.consultationFee != null && (
                <div className="cs-modal-dl-row">
                  <dt>Consultation Fee</dt>
                  <dd>
                    ₹{selectedAppointment.bookingDetails.consultationFee}
                  </dd>
                </div>
              )}
              {selectedAppointment.reasonForVisit && (
                <div>
                  <dt>Reason for Visit</dt>
                  <dd className="cs-modal-note-box">
                    {selectedAppointment.reasonForVisit}
                  </dd>
                </div>
              )}
            </dl>
            <div className="cs-modal-footer">
              {cancellableStatuses.has(selectedAppointment.status) && (
                <button
                  className="btn-secondary cs-btn-danger-outline cs-btn-xs-pad"
                  disabled={cancellingId === selectedAppointment._id}
                  onClick={() => cancelAppointment(selectedAppointment)}
                  type="button"
                >
                  {cancellingId === selectedAppointment._id ? 'Cancelling...' : 'Cancel Appointment'}
                </button>
              )}
              <button
                className="btn-primary cs-btn-xs-pad"
                onClick={() => setSelectedAppointment(null)}
                type="button"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
