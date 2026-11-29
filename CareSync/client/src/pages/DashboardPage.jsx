import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileText,
  MapPin,
  Microscope,
  PackageCheck,
  Pill,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonCards, SkeletonList } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const STATUS_COLORS = {
  booked: '#f59e0b',
  confirmed: '#2563eb',
  completed: '#14b8a6',
  cancelled: '#94a3b8',
  no_show: '#f43f5e',
};

function statusBadgeClass(status) {
  if (status === 'completed') return 'cs-tone-teal';
  if (status === 'confirmed') return 'cs-tone-blue';
  if (status === 'cancelled' || status === 'no_show') return 'cs-tone-slate';
  return 'cs-tone-amber';
}

function doctorLabel(appointment) {
  const doctor = appointment?.doctorId;
  if (doctor && typeof doctor === 'object') {
    return `Dr. ${doctor.firstName || ''} ${doctor.lastName || ''}`.trim();
  }
  const fallback = appointment?.bookingDetails?.doctorName || 'Doctor';
  return fallback.startsWith('Dr.') ? fallback : `Dr. ${fallback}`;
}

function formatDate(value) {
  if (!value) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

function formatTime(value) {
  if (!value) return 'Time unavailable';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function buildMonthlyTrends(appointments, labBookings, monthsCount) {
  const now = new Date();
  const buckets = [];
  const map = new Map();

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
    const entry = { key, month: label, appointments: 0, labBookings: 0 };
    buckets.push(entry);
    map.set(key, entry);
  }

  appointments.forEach((item) => {
    const raw = item.bookingDetails?.slotStartTime || item.createdAt;
    if (!raw) return;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = map.get(key);
    if (bucket) bucket.appointments += 1;
  });

  labBookings.forEach((item) => {
    const raw = item.scheduledAt || item.createdAt;
    if (!raw) return;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = map.get(key);
    if (bucket) bucket.labBookings += 1;
  });

  return buckets;
}

export function DashboardPage() {
  const { authNotice, setUser } = useAuth();
  const [result, setResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [chartMonths, setChartMonths] = useState(6);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [cancellingId, setCancellingId] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const loading = result?.requestKey !== reloadKey;
  const overview = loading ? null : result.overview;
  const error = loading ? '' : result.error;

  useEffect(() => {
    let active = true;
    Promise.all([
      withAuthRefresh(() => api.get('/appointments/patient-summary')),
      withAuthRefresh(() => api.get('/appointments/my', { params: { page: 1, limit: 100 } })),
      withAuthRefresh(() => api.get('/lab-bookings/my', { params: { page: 1, limit: 100 } })),
      withAuthRefresh(() => api.get('/reports/my')),
      withAuthRefresh(() => api.get('/prescriptions/my', { params: { page: 1, limit: 20 } })),
      withAuthRefresh(() => api.get('/reservations/my', { params: { page: 1, limit: 100 } })),
      withAuthRefresh(() => api.get('/care-journey/my')),
      withAuthRefresh(() => api.get('/notifications', { params: { page: 1, limit: 5 } })),
    ])
      .then(
        ([
          summaryRes,
          appointmentsRes,
          bookingsRes,
          reportsRes,
          prescriptionsRes,
          reservationsRes,
          journeyRes,
          notificationsRes,
        ]) => {
          if (!active) return;
          setResult({
            requestKey: reloadKey,
            overview: {
              loadedAt: Date.now(),
              summary: summaryRes.data.data,
              appointments: appointmentsRes.data.data.appointments || [],
              bookings: bookingsRes.data.data.bookings || [],
              bookingsTotal: bookingsRes.data.data.pagination?.total || 0,
              reports: reportsRes.data.data.reports || [],
              prescriptions: prescriptionsRes.data.data.prescriptions || [],
              prescriptionsTotal: prescriptionsRes.data.data.pagination?.total || 0,
              reservations: reservationsRes.data.data.reservations || [],
              events: journeyRes.data.data.events || [],
              notifications: notificationsRes.data.data.notifications || [],
              unreadCount: notificationsRes.data.data.unreadCount || 0,
            },
            error: '',
          });
        }
      )
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) setUser(null);
        setResult({
          requestKey: reloadKey,
          overview: null,
          error: getApiErrorMessage(requestError, 'Your patient overview could not be loaded.'),
        });
      });

    return () => {
      active = false;
    };
  }, [reloadKey, setUser]);

  let nextUpcomingAppointment = null;
  if (overview?.appointments?.length) {
    const now = overview.loadedAt;
    const upcoming = overview.appointments
      .filter((item) => {
        if (!['booked', 'confirmed'].includes(item.status)) return false;
        const start = new Date(item.bookingDetails?.slotStartTime).getTime();
        return !Number.isNaN(start) && start >= now;
      })
      .sort(
        (a, b) =>
          new Date(a.bookingDetails?.slotStartTime).getTime() -
          new Date(b.bookingDetails?.slotStartTime).getTime()
      );
    nextUpcomingAppointment = upcoming[0] || null;
  }

  const activeReservationsCount = overview?.reservations
    ? overview.reservations.filter((item) => ['pending', 'confirmed'].includes(item.status)).length
    : 0;

  const monthlyTrends = overview
    ? buildMonthlyTrends(overview.appointments, overview.bookings, chartMonths)
    : [];

  const hasTrendData = monthlyTrends.some(
    (bucket) => bucket.appointments > 0 || bucket.labBookings > 0
  );

  let statusDistribution = [];
  if (overview?.appointments?.length) {
    const counts = new Map();
    overview.appointments.forEach((item) => {
      counts.set(item.status, (counts.get(item.status) || 0) + 1);
    });
    statusDistribution = [...counts.entries()].map(([status, value]) => ({
      name: status.replace('_', ' '),
      status,
      value,
      color: STATUS_COLORS[status] || '#64748b',
    }));
  }

  async function handleCancelUpcoming(appointment) {
    if (!['booked', 'confirmed'].includes(appointment.status) || cancellingId) return;
    if (!window.confirm('Cancel this upcoming appointment? The slot will be released.')) return;

    setCancellingId(appointment._id);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/appointments/${appointment._id}/cancel`, {}));
      setActionNotice('Appointment cancelled successfully.');
      setSelectedAppointment(null);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'Could not cancel this appointment.'));
    } finally {
      setCancellingId('');
    }
  }

  const statCards = overview
    ? [
        {
          label: 'Upcoming Appointments',
          value: overview.summary.upcoming,
          description: 'Scheduled future visits',
          icon: CalendarDays,
          tone: 'cs-tone-teal',
          to: '/appointments',
        },
        {
          label: 'Completed Appointments',
          value: overview.summary.completed,
          description: 'Finished consultations',
          icon: CheckCircle2,
          tone: 'cs-tone-blue',
          to: '/appointments',
        },
        {
          label: 'Total Lab Bookings',
          value: overview.bookingsTotal,
          description: 'Diagnostic tests requested',
          icon: Microscope,
          tone: 'cs-tone-indigo',
          to: '/lab-bookings',
        },
        {
          label: 'Published Lab Reports',
          value: overview.reports.length,
          description: 'Verified reports ready to view',
          icon: FileCheck2,
          tone: 'cs-tone-emerald',
          to: '/medical-records',
        },
        {
          label: 'Active Prescriptions',
          value: overview.prescriptionsTotal,
          description: 'Issued by your doctors',
          icon: FileText,
          tone: 'cs-tone-amber',
          to: '/prescriptions',
        },
        {
          label: 'Active Medicine Reservations',
          value: activeReservationsCount,
          description: 'Pending or confirmed at pharmacies',
          icon: PackageCheck,
          tone: 'cs-tone-cyan',
          to: '/reservations/my',
        },
      ]
    : [];

  return (
    <div className="cs-page-stack">
      {authNotice && (
        <p className="cs-notice-inline cs-notice-inline--strong" role="status">
          {authNotice}
        </p>
      )}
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

      <div className="cs-page-top">
        <div>
          <p className="cs-page-kicker">Dashboard Overview</p>
          <p className="cs-page-desc">
            Track your upcoming visits, diagnostic tests, prescriptions, and care timeline.
          </p>
        </div>
        <div className="cs-page-actions">
          <Link className="btn-primary cs-btn-pad" to="/doctors">
            <Stethoscope aria-hidden="true" size={16} /> Book Appointment
          </Link>
          <Link className="btn-secondary cs-btn-pad" to="/lab-tests">
            <Microscope aria-hidden="true" size={16} /> Browse Lab Tests
          </Link>
        </div>
      </div>

      {loading && (
        <div className="cs-page-stack">
          <SkeletonCards count={6} />
          <SkeletonList count={3} />
        </div>
      )}

      {!loading && error && (
        <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
      )}

      {!loading && !error && overview && (
        <>
          <section aria-label="Patient statistics" className="cs-stat-grid-3">
            {statCards.map(({ label, value, description, icon: Icon, tone, to }) => (
              <Link
                className="cs-stat-card"
                key={label}
                to={to}
              >
                <div className="cs-stat-card-top">
                  <span className={`cs-stat-tile ${tone}`}>
                    <Icon aria-hidden="true" size={20} />
                  </span>
                  <span className="cs-stat-arrow">
                    <ArrowRight aria-hidden="true" size={18} />
                  </span>
                </div>
                <p className="cs-stat-label">{label}</p>
                <p className="cs-stat-value">{value}</p>
                <p className="cs-stat-desc">{description}</p>
              </Link>
            ))}
          </section>

          {/* Prominent Upcoming Appointment Card */}
          <section aria-label="Upcoming appointment" className="cs-panel-card">
            <div className="cs-upcoming-head">
              <div>
                <p className="cs-section-kicker">Next Scheduled Visit</p>
                <h2 className="cs-section-heading-navy cs-section-heading-navy--mt">Upcoming Appointment</h2>
              </div>
              <div className="cs-page-actions">
                <Link className="btn-secondary cs-btn-sm-pad" to="/doctors">
                  Book another appointment
                </Link>
                <Link className="btn-secondary cs-btn-sm-pad" to="/appointments">
                  View appointment history
                </Link>
              </div>
            </div>

            {nextUpcomingAppointment ? (
              <div className="cs-upcoming-body">
                <div className="cs-upcoming-info">
                  <div className="cs-upcoming-title-row">
                    <h3 className="cs-upcoming-doctor">{doctorLabel(nextUpcomingAppointment)}</h3>
                    <span
                      className={`cs-pill cs-pill--lg cs-caps ${statusBadgeClass(
                        nextUpcomingAppointment.status
                      )}`}
                    >
                      {nextUpcomingAppointment.status.replace('_', ' ')}
                    </span>
                    <span className="cs-pill cs-pill--lg cs-tone-slate">
                      Consultation
                    </span>
                  </div>
                  <div className="cs-upcoming-meta">
                    <span className="cs-upcoming-meta-item">
                      <CalendarDays aria-hidden="true" className="cs-icon-teal" size={16} />
                      {formatDate(nextUpcomingAppointment.bookingDetails?.slotStartTime)}
                    </span>
                    <span className="cs-upcoming-meta-item">
                      <Clock3 aria-hidden="true" className="cs-icon-teal" size={16} />
                      {formatTime(nextUpcomingAppointment.bookingDetails?.slotStartTime)}
                    </span>
                    {nextUpcomingAppointment.providerId?.name && (
                      <span className="cs-upcoming-meta-item">
                        <MapPin aria-hidden="true" className="cs-icon-teal" size={16} />
                        {nextUpcomingAppointment.providerId.name}
                        {nextUpcomingAppointment.providerId.address?.city
                          ? `, ${nextUpcomingAppointment.providerId.address.city}`
                          : ''}
                      </span>
                    )}
                  </div>
                  {nextUpcomingAppointment.reasonForVisit && (
                    <p className="cs-upcoming-reason">
                      Reason: {nextUpcomingAppointment.reasonForVisit}
                    </p>
                  )}
                </div>

                <div className="cs-upcoming-actions">
                  <button
                    className="btn-primary cs-btn-pad"
                    onClick={() => setSelectedAppointment(nextUpcomingAppointment)}
                    type="button"
                  >
                    View details
                  </button>
                  <button
                    className="btn-secondary cs-btn-danger-outline cs-btn-pad"
                    disabled={cancellingId === nextUpcomingAppointment._id}
                    onClick={() => handleCancelUpcoming(nextUpcomingAppointment)}
                    type="button"
                  >
                    {cancellingId === nextUpcomingAppointment._id ? 'Cancelling...' : 'Cancel appointment'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="cs-mt-5">
                <EmptyState
                  message="You have no upcoming appointments scheduled right now. Browse verified doctors to book a consultation."
                  title="No upcoming appointments"
                />
              </div>
            )}
          </section>

          {/* Analytics Charts */}
          <section aria-label="Healthcare activity analytics" className="cs-analytics-grid">
            <article className="cs-panel-card cs-analytics-span2">
              <div className="cs-chart-head">
                <div>
                  <h2 className="cs-card-title-navy">Healthcare Activity Trends</h2>
                  <p className="cs-chart-sub">
                    Monthly appointments and diagnostic lab bookings
                  </p>
                </div>
                <div className="cs-range-switch">
                  {[3, 6].map((months) => (
                    <button
                      className={`cs-range-btn${chartMonths === months ? ' cs-range-btn--active' : ''}`}
                      key={months}
                      onClick={() => setChartMonths(months)}
                      type="button"
                    >
                      Last {months} months
                    </button>
                  ))}
                </div>
              </div>

              {hasTrendData ? (
                <div className="cs-chart-box-tall">
                  <ResponsiveContainer height="100%" width="100%">
                    <BarChart data={monthlyTrends} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          borderColor: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="appointments" fill="#0d9488" name="Appointments" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="labBookings" fill="#2563eb" name="Lab Bookings" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="cs-mt-5">
                  <EmptyState
                    message="Your monthly appointment and lab booking trends will appear here once you have activity."
                    title="No activity in selected range"
                  />
                </div>
              )}
            </article>

            <article className="cs-panel-card">
              <h2 className="cs-card-title-navy">Appointment Status</h2>
              <p className="cs-chart-sub">Distribution across your consultations</p>
              {statusDistribution.length > 0 ? (
                <>
                  <div className="cs-chart-box-pie">
                    <ResponsiveContainer height="100%" width="100%">
                      <PieChart>
                        <Pie
                          data={statusDistribution}
                          dataKey="value"
                          innerRadius={48}
                          nameKey="name"
                          outerRadius={76}
                          paddingAngle={3}
                        >
                          {statusDistribution.map((entry) => (
                            <Cell fill={entry.color} key={entry.status} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="cs-pie-legend">
                    {statusDistribution.map((entry) => (
                      <li className="cs-pie-legend-row" key={entry.status}>
                        <span className="cs-pie-legend-name cs-caps">
                          <span className="cs-pie-dot" style={{ backgroundColor: entry.color }} />
                          {entry.name}
                        </span>
                        <span className="cs-pie-value">{entry.value}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="cs-mt-5">
                  <EmptyState
                    message="Book an appointment to see your status breakdown."
                    title="No appointments yet"
                  />
                </div>
              )}
            </article>
          </section>

          {/* Care Journey & Notifications */}
          <section className="cs-two-col-grid">
            <article className="cs-panel-card">
              <div className="cs-widget-head">
                <div>
                  <p className="cs-section-kicker">Timeline</p>
                  <h2 className="cs-section-heading-navy cs-section-heading-navy--mt">Recent Care Journey</h2>
                </div>
                <Activity aria-hidden="true" className="cs-icon-teal" size={20} />
              </div>
              {overview.events.length === 0 ? (
                <div className="cs-mt-4">
                  <EmptyState
                    message="Appointment, lab booking, and report updates will appear here."
                    title="No care journey events yet"
                  />
                </div>
              ) : (
                <ul className="cs-divide-list">
                  {overview.events.slice(0, 4).map((event) => (
                    <li className="cs-divide-item" key={event.dedupeKey || `${event.type}:${event.refId}:${event.timestamp}`}>
                      <div className="cs-divide-row">
                        <p className="cs-divide-title">{event.title}</p>
                        <span className="cs-pill cs-pill--xs cs-shrink-0 cs-caps cs-tone-teal">
                          {event.status?.replaceAll('_', ' ') || 'recorded'}
                        </span>
                      </div>
                      {event.timestamp && (
                        <p className="cs-divide-time">
                          {new Date(event.timestamp).toLocaleString()}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <Link className="quiet-link cs-widget-link" to="/care-journey">
                View full care journey <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>

            <article className="cs-panel-card">
              <div className="cs-widget-head">
                <div>
                  <p className="cs-section-kicker">Updates</p>
                  <h2 className="cs-section-heading-navy cs-section-heading-navy--mt">
                    Notifications {overview.unreadCount > 0 && `(${overview.unreadCount} unread)`}
                  </h2>
                </div>
                <Bell aria-hidden="true" className="cs-icon-teal" size={20} />
              </div>
              {overview.notifications.length === 0 ? (
                <div className="cs-mt-4">
                  <EmptyState
                    message="You are all caught up on your healthcare updates."
                    title="No notifications"
                  />
                </div>
              ) : (
                <ul className="cs-divide-list">
                  {overview.notifications.slice(0, 4).map((notification) => (
                    <li className="cs-divide-item" key={notification._id}>
                      <div className="cs-divide-row">
                        <p className="cs-divide-title">{notification.title}</p>
                        {!notification.isRead && (
                          <span className="cs-unread-dot" />
                        )}
                      </div>
                      <p className="cs-divide-msg">{notification.message}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Link className="quiet-link cs-widget-link" to="/notifications">
                View all notifications <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>
          </section>

          {/* Quick Explore */}
          <section aria-label="Quick actions" className="cs-stack-sm">
            <p className="cs-section-kicker">Quick Actions</p>
            <div className="cs-stat-grid-3">
              {[
                { label: 'Find Doctors', description: 'Search verified specialists and book slots', icon: Stethoscope, to: '/doctors' },
                { label: 'Browse Lab Tests', description: 'Explore diagnostic tests and book home or lab visits', icon: Microscope, to: '/lab-tests' },
                { label: 'Search Medicines', description: 'Check pharmacy stock and reserve medicines', icon: Pill, to: '/medicines' },
                { label: 'Medical Records', description: 'View published lab reports and visit summaries', icon: FileCheck2, to: '/medical-records' },
                { label: 'Manage Consent', description: 'Control who can access your health records', icon: CheckCircle2, to: '/consents' },
              ].map(({ label, description, icon: Icon, to }) => (
                <Link className="cs-quick-action-card" key={to} to={to}>
                  <span className="cs-quick-action-icon">
                    <Icon aria-hidden="true" size={18} />
                  </span>
                  <span className="cs-quick-action-body">
                    <span className="cs-quick-action-title">{label}</span>
                    <span className="cs-quick-action-desc">{description}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="cs-quick-action-arrow" size={16} />
                </Link>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Appointment Details Modal */}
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
                <h3 className="cs-section-heading-navy cs-section-heading-navy--mt">{doctorLabel(selectedAppointment)}</h3>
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
                <dt>Date</dt>
                <dd>
                  {formatDate(selectedAppointment.bookingDetails?.slotStartTime)}
                </dd>
              </div>
              <div className="cs-modal-dl-row">
                <dt>Time</dt>
                <dd>
                  {formatTime(selectedAppointment.bookingDetails?.slotStartTime)}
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
              {['booked', 'confirmed'].includes(selectedAppointment.status) && (
                <button
                  className="btn-secondary cs-btn-danger-outline cs-btn-xs-pad"
                  disabled={cancellingId === selectedAppointment._id}
                  onClick={() => handleCancelUpcoming(selectedAppointment)}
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
