import { useEffect, useMemo, useState } from 'react';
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
  if (status === 'completed') return 'bg-teal-50 text-teal-800';
  if (status === 'confirmed') return 'bg-blue-50 text-blue-800';
  if (status === 'cancelled' || status === 'no_show') return 'bg-slate-100 text-slate-600';
  return 'bg-amber-50 text-amber-800';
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

  const nextUpcomingAppointment = useMemo(() => {
    if (!overview?.appointments?.length) return null;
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
    return upcoming[0] || null;
  }, [overview]);

  const activeReservationsCount = useMemo(() => {
    if (!overview?.reservations) return 0;
    return overview.reservations.filter((item) => ['pending', 'confirmed'].includes(item.status)).length;
  }, [overview]);

  const monthlyTrends = useMemo(() => {
    if (!overview) return [];
    return buildMonthlyTrends(overview.appointments, overview.bookings, chartMonths);
  }, [overview, chartMonths]);

  const hasTrendData = useMemo(
    () => monthlyTrends.some((bucket) => bucket.appointments > 0 || bucket.labBookings > 0),
    [monthlyTrends]
  );

  const statusDistribution = useMemo(() => {
    if (!overview?.appointments?.length) return [];
    const counts = new Map();
    overview.appointments.forEach((item) => {
      counts.set(item.status, (counts.get(item.status) || 0) + 1);
    });
    return [...counts.entries()].map(([status, value]) => ({
      name: status.replace('_', ' '),
      status,
      value,
      color: STATUS_COLORS[status] || '#64748b',
    }));
  }, [overview]);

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
          tone: 'bg-teal-50 text-teal-800',
          to: '/appointments',
        },
        {
          label: 'Completed Appointments',
          value: overview.summary.completed,
          description: 'Finished consultations',
          icon: CheckCircle2,
          tone: 'bg-blue-50 text-blue-800',
          to: '/appointments',
        },
        {
          label: 'Total Lab Bookings',
          value: overview.bookingsTotal,
          description: 'Diagnostic tests requested',
          icon: Microscope,
          tone: 'bg-indigo-50 text-indigo-800',
          to: '/lab-bookings',
        },
        {
          label: 'Published Lab Reports',
          value: overview.reports.length,
          description: 'Verified reports ready to view',
          icon: FileCheck2,
          tone: 'bg-emerald-50 text-emerald-800',
          to: '/medical-records',
        },
        {
          label: 'Active Prescriptions',
          value: overview.prescriptionsTotal,
          description: 'Issued by your doctors',
          icon: FileText,
          tone: 'bg-amber-50 text-amber-800',
          to: '/prescriptions',
        },
        {
          label: 'Active Medicine Reservations',
          value: activeReservationsCount,
          description: 'Pending or confirmed at pharmacies',
          icon: PackageCheck,
          tone: 'bg-cyan-50 text-cyan-800',
          to: '/reservations/my',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {authNotice && (
        <p className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-950" role="status">
          {authNotice}
        </p>
      )}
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

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-teal-700">Dashboard Overview</p>
          <p className="mt-1 text-sm text-slate-500">
            Track your upcoming visits, diagnostic tests, prescriptions, and care timeline.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-primary px-4 py-2.5 text-sm" to="/doctors">
            <Stethoscope aria-hidden="true" size={16} /> Book Appointment
          </Link>
          <Link className="btn-secondary px-4 py-2.5 text-sm" to="/lab-tests">
            <Microscope aria-hidden="true" size={16} /> Browse Lab Tests
          </Link>
        </div>
      </div>

      {loading && (
        <div className="space-y-6">
          <SkeletonCards count={6} />
          <SkeletonList count={3} />
        </div>
      )}

      {!loading && error && (
        <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
      )}

      {!loading && !error && overview && (
        <>
          <section aria-label="Patient statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {statCards.map(({ label, value, description, icon: Icon, tone, to }) => (
              <Link
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-lg"
                key={label}
                to={to}
              >
                <div className="flex items-start justify-between">
                  <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}>
                    <Icon aria-hidden="true" size={20} />
                  </span>
                  <span className="text-slate-300 transition group-hover:text-teal-700">
                    <ArrowRight aria-hidden="true" size={18} />
                  </span>
                </div>
                <p className="mt-5 text-sm font-medium text-slate-500">{label}</p>
                <p className="mt-1 text-3xl font-bold tracking-tight text-[#102a43]">{value}</p>
                <p className="mt-2 text-xs leading-5 text-slate-400">{description}</p>
              </Link>
            ))}
          </section>

          {/* Prominent Upcoming Appointment Card */}
          <section aria-label="Upcoming appointment" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.05)]">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Next Scheduled Visit</p>
                <h2 className="mt-1 text-lg font-bold text-[#102a43]">Upcoming Appointment</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link className="btn-secondary px-3.5 py-2 text-xs" to="/doctors">
                  Book another appointment
                </Link>
                <Link className="btn-secondary px-3.5 py-2 text-xs" to="/appointments">
                  View appointment history
                </Link>
              </div>
            </div>

            {nextUpcomingAppointment ? (
              <div className="mt-5 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-xl font-bold text-[#102a43]">{doctorLabel(nextUpcomingAppointment)}</h3>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusBadgeClass(
                        nextUpcomingAppointment.status
                      )}`}
                    >
                      {nextUpcomingAppointment.status.replace('_', ' ')}
                    </span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                      Consultation
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays aria-hidden="true" className="text-teal-700" size={16} />
                      {formatDate(nextUpcomingAppointment.bookingDetails?.slotStartTime)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 aria-hidden="true" className="text-teal-700" size={16} />
                      {formatTime(nextUpcomingAppointment.bookingDetails?.slotStartTime)}
                    </span>
                    {nextUpcomingAppointment.providerId?.name && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin aria-hidden="true" className="text-teal-700" size={16} />
                        {nextUpcomingAppointment.providerId.name}
                        {nextUpcomingAppointment.providerId.address?.city
                          ? `, ${nextUpcomingAppointment.providerId.address.city}`
                          : ''}
                      </span>
                    )}
                  </div>
                  {nextUpcomingAppointment.reasonForVisit && (
                    <p className="text-sm text-slate-500">
                      Reason: {nextUpcomingAppointment.reasonForVisit}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    className="btn-primary px-4 py-2.5 text-sm"
                    onClick={() => setSelectedAppointment(nextUpcomingAppointment)}
                    type="button"
                  >
                    View details
                  </button>
                  <button
                    className="btn-secondary border-rose-200 px-4 py-2.5 text-sm text-rose-700 hover:bg-rose-50"
                    disabled={cancellingId === nextUpcomingAppointment._id}
                    onClick={() => handleCancelUpcoming(nextUpcomingAppointment)}
                    type="button"
                  >
                    {cancellingId === nextUpcomingAppointment._id ? 'Cancelling...' : 'Cancel appointment'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5">
                <EmptyState
                  message="You have no upcoming appointments scheduled right now. Browse verified doctors to book a consultation."
                  title="No upcoming appointments"
                />
              </div>
            )}
          </section>

          {/* Analytics Charts */}
          <section aria-label="Healthcare activity analytics" className="grid gap-5 lg:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.05)] lg:col-span-2">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-bold text-[#102a43]">Healthcare Activity Trends</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Monthly appointments and diagnostic lab bookings
                  </p>
                </div>
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                  {[3, 6].map((months) => (
                    <button
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        chartMonths === months
                          ? 'bg-white text-[#102a43] shadow-sm'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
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
                <div className="mt-5 h-64 w-full">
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
                <div className="mt-5">
                  <EmptyState
                    message="Your monthly appointment and lab booking trends will appear here once you have activity."
                    title="No activity in selected range"
                  />
                </div>
              )}
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.05)]">
              <h2 className="text-base font-bold text-[#102a43]">Appointment Status</h2>
              <p className="mt-0.5 text-xs text-slate-500">Distribution across your consultations</p>
              {statusDistribution.length > 0 ? (
                <>
                  <div className="mt-4 h-52 w-full">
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
                  <ul className="mt-2 space-y-1.5">
                    {statusDistribution.map((entry) => (
                      <li className="flex items-center justify-between text-xs text-slate-600" key={entry.status}>
                        <span className="flex items-center gap-2 capitalize">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                          {entry.name}
                        </span>
                        <span className="font-semibold text-[#102a43]">{entry.value}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="mt-5">
                  <EmptyState
                    message="Book an appointment to see your status breakdown."
                    title="No appointments yet"
                  />
                </div>
              )}
            </article>
          </section>

          {/* Care Journey & Notifications */}
          <section className="grid gap-5 lg:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.05)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Timeline</p>
                  <h2 className="mt-1 text-lg font-bold text-[#102a43]">Recent Care Journey</h2>
                </div>
                <Activity aria-hidden="true" className="text-teal-700" size={20} />
              </div>
              {overview.events.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    message="Appointment, lab booking, and report updates will appear here."
                    title="No care journey events yet"
                  />
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {overview.events.slice(0, 4).map((event) => (
                    <li className="py-3" key={event.dedupeKey || `${event.type}:${event.refId}:${event.timestamp}`}>
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-[#102a43]">{event.title}</p>
                        <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-teal-800">
                          {event.status?.replaceAll('_', ' ') || 'recorded'}
                        </span>
                      </div>
                      {event.timestamp && (
                        <p className="mt-1 text-xs text-slate-500">
                          {new Date(event.timestamp).toLocaleString()}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <Link className="quiet-link mt-4 inline-flex items-center gap-1.5 text-sm" to="/care-journey">
                View full care journey <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.05)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Updates</p>
                  <h2 className="mt-1 text-lg font-bold text-[#102a43]">
                    Notifications {overview.unreadCount > 0 && `(${overview.unreadCount} unread)`}
                  </h2>
                </div>
                <Bell aria-hidden="true" className="text-teal-700" size={20} />
              </div>
              {overview.notifications.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    message="You are all caught up on your healthcare updates."
                    title="No notifications"
                  />
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {overview.notifications.slice(0, 4).map((notification) => (
                    <li className="py-3" key={notification._id}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[#102a43]">{notification.title}</p>
                        {!notification.isRead && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-600" />
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{notification.message}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Link className="quiet-link mt-4 inline-flex items-center gap-1.5 text-sm" to="/notifications">
                View all notifications <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>
          </section>

          {/* Quick Explore */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.05)]">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Quick Actions</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link className="btn-secondary" to="/doctors">
                <Stethoscope aria-hidden="true" size={16} /> Find Doctors
              </Link>
              <Link className="btn-secondary" to="/lab-tests">
                <Microscope aria-hidden="true" size={16} /> Browse Lab Tests
              </Link>
              <Link className="btn-secondary" to="/medicines">
                <Pill aria-hidden="true" size={16} /> Search Medicines
              </Link>
              <Link className="btn-secondary" to="/medical-records">
                <FileCheck2 aria-hidden="true" size={16} /> Medical Records
              </Link>
              <Link className="btn-secondary" to="/consents">
                <CheckCircle2 aria-hidden="true" size={16} /> Manage Consent
              </Link>
            </div>
          </section>
        </>
      )}

      {/* Appointment Details Modal */}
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
                <h3 className="mt-1 text-lg font-bold text-[#102a43]">{doctorLabel(selectedAppointment)}</h3>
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
                <dt className="text-slate-500">Date</dt>
                <dd className="font-medium text-[#102a43]">
                  {formatDate(selectedAppointment.bookingDetails?.slotStartTime)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Time</dt>
                <dd className="font-medium text-[#102a43]">
                  {formatTime(selectedAppointment.bookingDetails?.slotStartTime)}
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
              {['booked', 'confirmed'].includes(selectedAppointment.status) && (
                <button
                  className="btn-secondary border-rose-200 px-4 py-2 text-xs text-rose-700 hover:bg-rose-50"
                  disabled={cancellingId === selectedAppointment._id}
                  onClick={() => handleCancelUpcoming(selectedAppointment)}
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
