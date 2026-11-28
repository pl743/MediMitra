import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function formatTime(value) {
  if (!value) return 'Unavailable';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(value));
}

export function MyWaitlistPage() {
  const { setUser } = useAuth();
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(0);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/waitlists/my'))
      .then(({ data }) => {
        if (active) {
          setEntries(data.data.waitlist);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) {
          if (requestError.response?.status === 401) setUser(null);
          setError(getApiErrorMessage(requestError, 'Your waitlist entries could not be loaded.'));
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey, setUser]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  async function performAction(entry, action) {
    if (busyId) return;
    setBusyId(entry._id);
    setActionError('');
    setNotice('');
    try {
      if (action === 'accept') {
        await withAuthRefresh(() => api.patch(`/waitlists/${entry._id}/accept`));
        setNotice('The server accepted the offer and created your appointment.');
      } else {
        await withAuthRefresh(() => api.patch(`/waitlists/${entry._id}/cancel`));
        setNotice('Your waitlist entry was cancelled.');
      }
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The waitlist action could not be completed.'));
      if (requestError.response?.status === 409) setReloadKey((key) => key + 1);
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="cs-container-narrow-5">
      <SearchPageHeader
        description="Review your active requests and any time-limited slot offers. An appointment is created only after you accept an offer."
        eyebrow="Appointments"
        icon={CalendarClock}
        title="My waitlist"
      />
      {actionError && <p className="cs-error-inline cs-mb-4" role="alert">{actionError}</p>}
      {notice && <p className="cs-notice-inline cs-mb-4" role="status">{notice}</p>}
      {loading && <LoadingState label="Loading your waitlist" />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setError(''); setLoading(true); setReloadKey((key) => key + 1); }} />
      )}
      {!loading && !error && entries.length === 0 && (
        <EmptyState title="No waitlist entries" message="Open a doctor profile and join a date range to request a slot if none suit you." />
      )}
      {!loading && !error && entries.length > 0 && (
        <div className="cs-stack-md">
          {entries.map((entry) => {
            const doctor = entry.doctorId;
            const offered = entry.status === 'offered' && new Date(entry.offerExpiresAt).getTime() > now;
            return (
              <article className="cs-timeline-item" key={entry._id}>
                <div className="cs-list-item-row">
                  <div>
                    <h2 className="cs-card-title--wrap">
                      {doctor ? `Dr. ${doctor.firstName} ${doctor.lastName}` : 'Doctor'}
                    </h2>
                    <p className="cs-card-text--tight">
                      Preferred dates: {formatTime(entry.preferredDateStart)} – {formatTime(entry.preferredDateEnd)}
                    </p>
                    {entry.offeredSlotId && (
                      <p className="cs-waitlist-slot">
                        Available slot: {formatTime(entry.offeredSlotId.startTime)}
                      </p>
                    )}
                    {offered && <p className="cs-waitlist-exp">Offer expires {formatTime(entry.offerExpiresAt)}.</p>}
                    {entry.acceptedAppointmentId && <p className="cs-waitlist-appt">Appointment status: {entry.acceptedAppointmentId.status}</p>}
                  </div>
                  <span className="cs-pill cs-pill--lg cs-pill--bold cs-tone-slate-dark">{entry.status}</span>
                </div>
                <div className="cs-page-actions cs-mt-4">
                  {offered && (
                    <button className="btn-primary" disabled={Boolean(busyId)} onClick={() => performAction(entry, 'accept')} type="button">
                      <CheckCircle2 aria-hidden="true" size={16} /> {busyId === entry._id ? 'Processing…' : 'Accept offer'}
                    </button>
                  )}
                  {['waiting', 'offered'].includes(entry.status) && (
                    <button className="btn-secondary cs-btn-danger-outline--soft" disabled={Boolean(busyId)} onClick={() => performAction(entry, 'cancel')} type="button">
                      Cancel waitlist entry
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
