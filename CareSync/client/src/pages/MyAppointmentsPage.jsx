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
  if (status === 'completed') return 'bg-teal-50 text-teal-800';
  if (status === 'cancelled' || status === 'no_show') return 'bg-slate-100 text-slate-600';
  if (status === 'confirmed') return 'bg-blue-50 text-blue-800';
  return 'bg-amber-50 text-amber-800';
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
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-teal-700">My Appointments</p>
          <p className="mt-1 text-sm text-slate-500">
            Track upcoming consultations, review past visits, and cancel eligible bookings.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-secondary px-4 py-2.5 text-sm" to="/waitlist">
            My Waitlist
          </Link>
          <Link className="btn-primary px-4 py-2.5 text-sm" to="/doctors">
            <Stethoscope aria-hidden="true" size={16} /> Book Appointment
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap gap-1.5">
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

        <form className="grid gap-3 md:grid-cols-4" onSubmit={handleSearchSubmit}>
          <div className="relative md:col-span-2">
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              aria-label="Search by doctor or reason"
              className="form-control py-2.5 pl-10 text-sm"
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search doctor name or reason..."
              type="search"
              value={searchInput}
            />
          </div>
          <input
            aria-label="From date"
            className="form-control py-2.5 text-sm"
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            type="date"
            value={dateFrom}
          />
          <div className="flex gap-2">
            <input
              aria-label="To date"
              className="form-control py-2.5 text-sm"
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              type="date"
              value={dateTo}
            />
            <button className="btn-primary shrink-0 px-4 py-2.5 text-xs" type="submit">
              Search
            </button>
          </div>
        </form>

        {(statusFilter || appliedSearch || dateFrom || dateTo) && (
          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Filters active</span>
            <button className="font-semibold text-teal-700 hover:underline" onClick={clearFilters} type="button">
              Clear all filters
            </button>
          </div>
        )}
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
          <div className="space-y-3">
            {appointments.map((appointment) => {
              const canCancel = cancellableStatuses.has(appointment.status);
              return (
                <article
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.04)] transition hover:border-teal-200"
                  key={appointment._id}
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-base font-bold text-[#102a43]">{doctorName(appointment)}</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusStyle(
                            appointment.status
                          )}`}
                        >
                          {appointment.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 aria-hidden="true" className="text-teal-700" size={15} />
                          {formatAppointmentTime(appointment.bookingDetails?.slotStartTime)}
                        </span>
                        {appointment.providerId?.name && (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin aria-hidden="true" className="text-teal-700" size={15} />
                            {appointment.providerId.name}
                          </span>
                        )}
                      </div>
                      {appointment.reasonForVisit && (
                        <p className="text-sm text-slate-500">Reason: {appointment.reasonForVisit}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        className="btn-secondary px-3.5 py-2 text-xs"
                        onClick={() => setSelectedAppointment(appointment)}
                        type="button"
                      >
                        <Eye aria-hidden="true" size={14} /> Details
                      </button>
                      {canCancel && (
                        <button
                          className="btn-secondary border-rose-200 px-3.5 py-2 text-xs text-rose-700 hover:bg-rose-50"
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
            <nav aria-label="Appointments pagination" className="flex items-center justify-between pt-2">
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

      {selectedAppointment && (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          role="dialog"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Appointment Details</p>
                <h3 className="mt-1 text-lg font-bold text-[#102a43]">{doctorName(selectedAppointment)}</h3>
              </div>
              <button
                aria-label="Close details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                onClick={() => setSelectedAppointment(null)}
                type="button"
              >
                <X size={18} />
              </button>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Status</dt>
                <dd className="font-semibold capitalize text-[#102a43]">
                  {selectedAppointment.status.replace('_', ' ')}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Scheduled Time</dt>
                <dd className="font-medium text-[#102a43]">
                  {formatAppointmentTime(selectedAppointment.bookingDetails?.slotStartTime)}
                </dd>
              </div>
              {selectedAppointment.providerId?.name && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Clinic / Hospital</dt>
                  <dd className="font-medium text-[#102a43]">{selectedAppointment.providerId.name}</dd>
                </div>
              )}
              {selectedAppointment.bookingDetails?.consultationFee != null && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Consultation Fee</dt>
                  <dd className="font-medium text-[#102a43]">
                    ₹{selectedAppointment.bookingDetails.consultationFee}
                  </dd>
                </div>
              )}
              {selectedAppointment.reasonForVisit && (
                <div>
                  <dt className="text-slate-500">Reason for Visit</dt>
                  <dd className="mt-1 rounded-xl bg-slate-50 p-3 text-slate-700">
                    {selectedAppointment.reasonForVisit}
                  </dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              {cancellableStatuses.has(selectedAppointment.status) && (
                <button
                  className="btn-secondary border-rose-200 px-4 py-2 text-xs text-rose-700 hover:bg-rose-50"
                  disabled={cancellingId === selectedAppointment._id}
                  onClick={() => cancelAppointment(selectedAppointment)}
                  type="button"
                >
                  {cancellingId === selectedAppointment._id ? 'Cancelling...' : 'Cancel Appointment'}
                </button>
              )}
              <button
                className="btn-primary px-4 py-2 text-xs"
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
