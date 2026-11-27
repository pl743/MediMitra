import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarDays,
  ClipboardList,
  Microscope,
  Pill,
  Stethoscope,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

export function DashboardPage() {
  const { user, authNotice, setUser } = useAuth();
  const [result, setResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loading = result?.requestKey !== reloadKey;
  const overview = loading ? null : result.overview;
  const error = loading ? '' : result.error;

  useEffect(() => {
    let active = true;
    Promise.all([
      withAuthRefresh(() => api.get('/appointments/patient-summary')),
      withAuthRefresh(() => api.get('/lab-bookings/my', { params: { page: 1, limit: 5 } })),
      withAuthRefresh(() => api.get('/prescriptions/my', { params: { page: 1, limit: 5 } })),
      withAuthRefresh(() => api.get('/care-journey/my')),
      withAuthRefresh(() => api.get('/notifications', { params: { page: 1, limit: 5 } })),
    ])
      .then(([appointmentsResponse, bookingsResponse, prescriptionsResponse, journeyResponse, notificationsResponse]) => {
        if (!active) return;
        setResult({
          requestKey: reloadKey,
          overview: {
            appointments: appointmentsResponse.data.data,
            bookings: bookingsResponse.data.data,
            prescriptions: prescriptionsResponse.data.data,
            events: journeyResponse.data.data.events || [],
            notifications: notificationsResponse.data.data,
          },
          error: '',
        });
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) setUser(null);
        setResult({
          requestKey: reloadKey,
          overview: null,
          error: getApiErrorMessage(requestError, 'Your care overview could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [reloadKey, setUser]);

  const cards = overview ? [
    { label: 'Upcoming appointments', value: overview.appointments.upcoming, icon: CalendarDays, to: '/appointments' },
    { label: 'Lab bookings', value: overview.bookings.pagination.total, icon: Microscope, to: '/lab-bookings' },
    { label: 'Prescriptions', value: overview.prescriptions.pagination.total, icon: Pill, to: '/prescriptions' },
    { label: 'Unread notifications', value: overview.notifications.unreadCount, icon: Bell, to: '/notifications' },
  ] : [];

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-12">
      {authNotice && (
        <p className="mb-6 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-950" role="status">
          {authNotice}
        </p>
      )}
      <p className="eyebrow">Patient overview</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Welcome, {user.firstName}</h1>
      {user.isDemoAccount && (
        <p className="mt-2 text-sm text-slate-600">
          {user.age} years · {user.gender?.replaceAll('_', ' ')} · {user.city}, {user.state}
        </p>
      )}
      <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">
        Review your appointments, diagnostic tests, prescriptions, care history, and notifications.
      </p>

      {loading && (
        <div className="mt-8"><LoadingState label="Loading your care overview" /></div>
      )}
      {!loading && error && (
        <div className="mt-8"><ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} /></div>
      )}
      {!loading && !error && (
        <>
          <section aria-label="Care statistics" className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(({ label, value, icon: Icon, to }) => (
              <Link className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-200" key={label} to={to}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-600">{label}</p>
                  <Icon aria-hidden="true" className="text-teal-800" size={18} />
                </div>
                <p className="mt-3 text-3xl font-bold text-ink">{value}</p>
              </Link>
            ))}
          </section>

          <section className="mt-8 grid gap-5 lg:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Appointments</p>
                  <h2 className="mt-2 text-lg font-bold text-ink">Your care schedule</h2>
                </div>
                <CalendarDays aria-hidden="true" className="text-teal-800" size={20} />
              </div>
              <p className="mt-3 text-sm text-slate-600">
                {overview.appointments.total} total · {overview.appointments.pending} pending · {overview.appointments.completed} completed
              </p>
              <Link className="quiet-link mt-4 inline-flex items-center gap-1.5 text-sm" to="/appointments">
                Review appointments <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Diagnostics & prescriptions</p>
                  <h2 className="mt-2 text-lg font-bold text-ink">Recent care items</h2>
                </div>
                <ClipboardList aria-hidden="true" className="text-teal-800" size={20} />
              </div>
              <p className="mt-3 text-sm text-slate-600">
                {overview.bookings.bookings.length} recent lab bookings · {overview.prescriptions.prescriptions.length} recent prescriptions
              </p>
              <div className="mt-4 flex flex-wrap gap-4 text-sm">
                <Link className="quiet-link" to="/lab-bookings">Lab bookings</Link>
                <Link className="quiet-link" to="/prescriptions">Prescriptions</Link>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Medical records</p>
                  <h2 className="mt-2 text-lg font-bold text-ink">Care journey</h2>
                </div>
                <Activity aria-hidden="true" className="text-teal-800" size={20} />
              </div>
              {overview.events.length === 0 ? (
                <div className="mt-3"><EmptyState title="No recent care activity" message="Appointment and lab booking updates will appear here." /></div>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {overview.events.slice(0, 3).map((event) => (
                    <li className="py-2.5" key={event.dedupeKey || `${event.type}:${event.refId}`}>
                      <p className="text-sm font-semibold text-slate-800">{event.title}</p>
                      <p className="mt-1 text-xs capitalize text-slate-500">{event.status?.replaceAll('_', ' ')}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Link className="quiet-link mt-3 inline-flex items-center gap-1.5 text-sm" to="/care-journey">
                Review care history <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Care updates</p>
                  <h2 className="mt-2 text-lg font-bold text-ink">Notifications</h2>
                </div>
                <Bell aria-hidden="true" className="text-teal-800" size={20} />
              </div>
              {overview.notifications.notifications.length === 0 ? (
                <p className="mt-3 text-sm text-slate-600">You have no notifications.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {overview.notifications.notifications.slice(0, 3).map((notification) => (
                    <li className="py-2.5" key={notification._id}>
                      <p className="text-sm font-semibold text-slate-800">{notification.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{notification.message}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Link className="quiet-link mt-3 inline-flex items-center gap-1.5 text-sm" to="/notifications">
                View notifications <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>
          </section>

          <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <p className="eyebrow">Explore CareSync</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link className="btn-secondary" to="/doctors"><Stethoscope aria-hidden="true" size={16} /> Browse doctors</Link>
              <Link className="btn-secondary" to="/lab-tests"><Microscope aria-hidden="true" size={16} /> Browse lab tests</Link>
              <Link className="btn-secondary" to="/medicines"><Pill aria-hidden="true" size={16} /> Search medicines</Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
