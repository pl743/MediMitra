import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, Microscope } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function eventDate(value) {
  if (!value) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(value));
}

function eventStatus(event) {
  if (event.status === 'cancelled') return 'cs-tone-slate-dark';
  if (event.status === 'failed') return 'cs-tone-rose';
  if (event.type === 'report_ready' || event.type === 'consultation_completed') {
    return 'cs-tone-emerald';
  }
  return 'cs-tone-teal-dark';
}

function eventLink(event) {
  if (event.refModel === 'Appointment') return '/appointments';
  if (event.refModel === 'LabBooking') return '/lab-bookings';
  return null;
}

export function CareJourneyPage() {
  const { setUser } = useAuth();
  const [searchParams] = useSearchParams();
  const focusedRefId = searchParams.get('refId');
  const focusedRefModel = searchParams.get('refModel');
  const [result, setResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loading = result?.attempt !== reloadKey;
  const events = loading ? [] : result.events;
  const error = loading ? '' : result.error;

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/care-journey/my'))
      .then(({ data }) => {
        if (active) setResult({ attempt: reloadKey, events: data.data.events, error: '' });
      })
      .catch((requestError) => {
        if (active) {
          if (requestError.response?.status === 401) setUser(null);
          setResult({
            attempt: reloadKey,
            events: [],
            error: getApiErrorMessage(requestError, 'Your care journey could not be loaded.'),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [reloadKey, setUser]);

  return (
    <div className="cs-container-narrow-5">
      <SearchPageHeader
        description="A timeline built from your appointment and diagnostic booking records. Report-ready events appear only when a report is linked to the booking."
        eyebrow="Your care"
        icon={CheckCircle2}
        title="Care journey"
      />
      {loading && (
        <LoadingState label="Loading your care journey" />
      )}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      )}
      {!loading && !error && events.length === 0 && (
        <EmptyState title="Your timeline is empty" message="Appointments and lab booking activity linked to your account will appear here." />
      )}
      {!loading && !error && events.length > 0 && (
        <ol className="cs-timeline-list">
          {events.map((event) => {
            const href = eventLink(event);
            const Icon = event.refModel === 'LabBooking' ? Microscope : CalendarDays;
            const isFocused = String(event.refId) === focusedRefId && event.refModel === focusedRefModel;
            return (
              <li className={`cs-timeline-item${isFocused ? ' cs-timeline-item--focused' : ''}`} key={event.dedupeKey || `${event.type}:${event.refId}:${event.timestamp}`}>
                <div className="cs-timeline-row">
                  <span className="cs-timeline-icon">
                    <Icon aria-hidden="true" size={21} />
                  </span>
                  <div className="cs-timeline-content">
                    <div className="cs-timeline-top">
                      <div>
                        <h2 className="cs-timeline-title">{event.title}</h2>
                        <time className="cs-timeline-time" dateTime={event.timestamp}>
                          {eventDate(event.timestamp)}
                        </time>
                      </div>
                      <span className={`cs-pill cs-pill--lg ${eventStatus(event)}`}>
                        {event.type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    {event.description && <p className="cs-timeline-copy">{event.description}</p>}
                    {event.status === 'cancelled' && event.refModel === 'Appointment' && (
                      <p className="cs-timeline-copy">Choose another available time when you are ready.</p>
                    )}
                    {event.status === 'cancelled' && event.refModel === 'LabBooking' && (
                      <p className="cs-timeline-copy">You can review diagnostic services and submit a new request if needed.</p>
                    )}
                    {href && (
                      <Link className="quiet-link cs-timeline-link" to={href}>
                        View related booking <ArrowRight aria-hidden="true" size={14} />
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
