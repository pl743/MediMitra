import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, Clock3, MapPin, Stethoscope } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function formatSlotTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(value));
}

export function DoctorProfilePage() {
  const { doctorId } = useParams();
  const { user, setUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [profileResult, setProfileResult] = useState(null);
  const [slotsResult, setSlotsResult] = useState(null);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [reason, setReason] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [booking, setBooking] = useState(null);
  const [isBooking, setIsBooking] = useState(false);
  const [waitlistStart, setWaitlistStart] = useState('');
  const [waitlistEnd, setWaitlistEnd] = useState('');
  const [waitlistError, setWaitlistError] = useState('');
  const [waitlistNotice, setWaitlistNotice] = useState('');
  const [isJoiningWaitlist, setIsJoiningWaitlist] = useState(false);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [slotsAttempt, setSlotsAttempt] = useState(0);
  const [now, setNow] = useState(0);
  const [failedImageUrl, setFailedImageUrl] = useState('');

  const profileLoading = profileResult?.doctorId !== doctorId || profileResult?.attempt !== profileAttempt;
  const doctor = profileLoading ? null : profileResult.doctor;
  const approvedProviders = profileLoading ? [] : (profileResult.approvedProviders?.length ? profileResult.approvedProviders : (doctor?.providerId ? [doctor.providerId] : []));
  const profileError = profileLoading ? '' : profileResult.error;
  const slotsLoading = slotsResult?.doctorId !== doctorId || slotsResult?.attempt !== slotsAttempt;
  const slots = slotsLoading ? [] : slotsResult.slots;
  const slotsError = slotsLoading ? '' : slotsResult.error;

  useEffect(() => {
    let active = true;
    api
      .get(`/doctors/${doctorId}`)
      .then(({ data }) => {
        if (active) {
          setProfileResult({ doctorId, attempt: profileAttempt, doctor: data.data.doctor, approvedProviders: data.data.approvedProviders || [], error: '' });
        }
      })
      .catch((requestError) => {
        if (active) {
          setProfileResult({
            doctorId,
            attempt: profileAttempt,
            doctor: null,
            error: getApiErrorMessage(requestError, 'This doctor profile is not available right now.'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [doctorId, profileAttempt]);

  useEffect(() => {
    let active = true;
    api
      .get(`/doctors/${doctorId}/slots`)
      .then(({ data }) => {
        if (active) {
          setSlotsResult({
            doctorId,
            attempt: slotsAttempt,
            slots: data.data.slots.filter((slot) => new Date(slot.startTime).getTime() > Date.now()),
            error: '',
            checkedAt: Date.now(),
          });
          setSelectedSlotId('');
        }
      })
      .catch((requestError) => {
        if (active) {
          setSlotsResult({
            doctorId,
            attempt: slotsAttempt,
            slots: [],
            error: getApiErrorMessage(requestError, 'Availability could not be loaded. Please try again.'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [doctorId, slotsAttempt]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  async function submitBooking(event) {
    event.preventDefault();
    if (!selectedSlotId || isBooking) return;

    const chosenSlot = slots.find((slot) => slot._id === selectedSlotId);
    if (!chosenSlot || new Date(chosenSlot.startTime).getTime() <= Date.now()) {
      setBookingError('That time has passed or is no longer available. Refresh availability and choose another slot.');
      setSelectedSlotId('');
      setSlotsAttempt((attempt) => attempt + 1);
      return;
    }

    setIsBooking(true);
    setBookingError('');
    setBooking(null);
    try {
      const { data } = await withAuthRefresh(() =>
        api.post('/appointments', {
          slotId: selectedSlotId,
          reasonForVisit: reason.trim() || undefined,
        })
      );
      setBooking(data.data.appointment);
      setSelectedSlotId('');
      setSlotsResult(null);
      setSlotsAttempt((attempt) => attempt + 1);
    } catch (requestError) {
      const status = requestError.response?.status;
      if (status === 401) {
        setUser(null);
        navigate('/login', { state: { from: location }, replace: true });
        return;
      }
      setBookingError(
        getApiErrorMessage(
          requestError,
          'We could not confirm the appointment. Check your connection and try again.'
        )
      );
      if (status === 409) {
        setSlotsResult(null);
        setSlotsAttempt((attempt) => attempt + 1);
      }
    } finally {
      setIsBooking(false);
    }
  }

  async function joinWaitlist(event) {
    event.preventDefault();
    if (isJoiningWaitlist || !waitlistStart || !waitlistEnd) return;
    setIsJoiningWaitlist(true);
    setWaitlistError('');
    setWaitlistNotice('');
    try {
      await withAuthRefresh(() => api.post('/waitlists', {
        doctorId,
        preferredDateStart: new Date(waitlistStart).toISOString(),
        preferredDateEnd: new Date(waitlistEnd).toISOString(),
      }));
      setWaitlistNotice('Your waitlist request was saved. You will be notified if a matching slot is offered.');
      setWaitlistStart('');
      setWaitlistEnd('');
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        setUser(null);
        navigate('/login', { state: { from: location }, replace: true });
        return;
      }
      setWaitlistError(getApiErrorMessage(requestError, 'Your waitlist request could not be saved.'));
    } finally {
      setIsJoiningWaitlist(false);
    }
  }

  if (profileLoading) {
    return <div className="container-page"><LoadingState label="Loading doctor profile" /></div>;
  }

  if (profileError || !doctor) {
    return (
      <div className="container-page">
        <ErrorState
          message={profileError || 'This doctor profile is not available.'}
          onRetry={() => setProfileAttempt((attempt) => attempt + 1)}
        />
        <Link className="quiet-link cs-back-link cs-back-link--spaced" to="/doctors">
          <ArrowLeft aria-hidden="true" size={15} /> Back to doctors
        </Link>
      </div>
    );
  }

  const fullName = `Dr. ${doctor.userId?.firstName || ''} ${doctor.userId?.lastName || ''}`.trim();
  const isPatient = user?.role === 'patient';

  return (
    <div className="container-page">
      <Link className="quiet-link cs-back-link" to="/doctors">
        <ArrowLeft aria-hidden="true" size={15} /> Back to doctors
      </Link>

      <section className="cs-profile-grid">
        <article className="cs-detail-card">
          <div className="cs-card-head">
            <span className="cs-icon-tile-lg">
              {doctor.profileImage && failedImageUrl !== doctor.profileImage ? (
                <img
                  alt={fullName}
                  onError={() => setFailedImageUrl(doctor.profileImage)}
                  src={doctor.profileImage}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '1rem', display: 'block' }}
                />
              ) : (
                <Stethoscope aria-hidden="true" size={26} />
              )}
            </span>
            <div className="cs-card-title-wrap">
              <p className="eyebrow">Doctor profile</p>
              <h1 className="cs-detail-title">{fullName}</h1>
              <p className="cs-detail-specialty">{doctor.specialty}</p>
            </div>
          </div>
          {doctor.qualifications?.length > 0 && (
            <div className="cs-detail-subblock">
              <h2 className="cs-detail-subhead">Qualifications</h2>
              <p className="cs-detail-copy">{doctor.qualifications.join(' · ')}</p>
            </div>
          )}
          {doctor.bio && <p className="cs-detail-bio">{doctor.bio}</p>}
          <dl className="cs-detail-dl">
            {typeof doctor.consultationFee === 'number' && (
              <div>
                <dt>Consultation fee</dt>
                <dd className="cs-detail-dd-strong">{doctor.consultationFee}</dd>
              </div>
            )}
            {typeof doctor.experience === 'number' && (
              <div>
                <dt>Experience</dt>
                <dd className="cs-detail-dd-strong">{doctor.experience} years</dd>
              </div>
            )}
            {approvedProviders.length > 0 && (
              <div className="cs-detail-span-2">
                <dt>Approved Clinics &amp; Hospitals</dt>
                <dd className="cs-stack-sm cs-mt-2">
                  {approvedProviders.map((wp) => (
                    <div className="cs-panel-sm" key={wp._id || wp.name}>
                      <div className="cs-detail-dd-strong">
                        {wp.name}{' '}
                        {wp.type && (
                          <span className="cs-pill cs-tone-teal cs-caps">{wp.type}</span>
                        )}
                      </div>
                      {wp.department && (
                        <div className="cs-copy-slate">
                          {wp.department}{wp.designation ? ` · ${wp.designation}` : ''}
                        </div>
                      )}
                      {wp.address && (
                        <div className="cs-detail-dd-location">
                          <MapPin aria-hidden="true" size={14} />
                          {[wp.address.street, wp.address.city, wp.address.state, wp.address.pincode].filter(Boolean).join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </dd>
              </div>
            )}
            {doctor.languages?.length > 0 && (
              <div className="cs-detail-span-2">
                <dt>Languages</dt>
                <dd className="cs-detail-dd-text">{doctor.languages.join(', ')}</dd>
              </div>
            )}
          </dl>
        </article>

        <section aria-labelledby="availability-heading" className="cs-detail-card">
          <div className="cs-avail-head">
            <span className="cs-avail-icon">
              <CalendarDays aria-hidden="true" size={20} />
            </span>
            <div>
              <h2 className="cs-avail-title" id="availability-heading">Available appointments</h2>
              <p className="cs-detail-copy">Open times for the next seven days. Times are shown in your local timezone.</p>
            </div>
          </div>

          <div className="cs-mt-5">
            {slotsLoading && (
              <LoadingState label="Checking availability" />
            )}
            {!slotsLoading && slotsError && (
              <ErrorState
                message={slotsError}
                onRetry={() => {
                  setSlotsResult(null);
                  setSlotsAttempt((attempt) => attempt + 1);
                }}
              />
            )}
            {!slotsLoading && !slotsError && slots.length === 0 && (
              <EmptyState title="No upcoming times available" message="Please check back later or explore another doctor." />
            )}
            {!slotsLoading && !slotsError && slots.length > 0 && (
              <fieldset className="cs-fieldset">
                <legend className="cs-fieldset-legend">Choose an available time</legend>
                <div className="cs-slot-list">
                  {slots.map((slot) => {
                    const isPast = new Date(slot.startTime).getTime() <= now;
                    return (
                      <label
                        className={`cs-slot-option${selectedSlotId === slot._id ? ' cs-slot-option--selected' : ''}${isPast ? ' cs-slot-option--past' : ''}`}
                        key={slot._id}
                      >
                        <input
                          checked={selectedSlotId === slot._id}
                          className="cs-slot-radio"
                          disabled={isPast || !isPatient}
                          name="appointment-slot"
                          onChange={() => {
                            if (new Date(slot.startTime).getTime() <= Date.now()) {
                              setBookingError('That time has passed. Refresh availability and choose another slot.');
                              setSlotsResult(null);
                              setSlotsAttempt((attempt) => attempt + 1);
                              return;
                            }
                            setSelectedSlotId(slot._id);
                            setBooking(null);
                            setBookingError('');
                          }}
                          type="radio"
                          value={slot._id}
                        />
                        <Clock3 aria-hidden="true" className="cs-slot-clock" size={16} />
                        <span>{formatSlotTime(slot.startTime)}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </div>

          {!slotsLoading && !slotsError && slots.length > 0 && (
            isPatient ? (
              <form className="cs-form-divider" onSubmit={submitBooking}>
                <label className="cs-dir-label" htmlFor="visit-reason">
                  Reason for visit <span className="cs-field-optional">(optional)</span>
                  <textarea
                    className="form-control cs-field-control cs-textarea"
                    id="visit-reason"
                    maxLength={500}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Share a brief note for the care team"
                    value={reason}
                  />
                </label>
                {bookingError && <p className="cs-alert-error" role="alert">{bookingError}</p>}
                <button
                  className="btn-primary cs-submit-full"
                  disabled={!selectedSlotId || isBooking}
                  type="submit"
                >
                  {isBooking ? 'Booking appointment…' : 'Book this appointment'}
                </button>
                <p className="cs-helper-text">Availability is checked again by the server when you book.</p>
              </form>
            ) : user ? (
              <p className="cs-alert-muted">
                Appointment booking is available to patient accounts.
              </p>
            ) : (
              <p className="cs-alert-muted">
                <Link className="quiet-link" state={{ from: location }} to="/login">Sign in</Link> with a patient account to book an appointment.
              </p>
            )
          )}
          {isPatient && (
            <form className="cs-form-divider" onSubmit={joinWaitlist}>
              <h3 className="cs-detail-subhead">Request another date range</h3>
              <p className="cs-detail-copy">If no current time works, join one active waitlist for a preferred date range. An offer is not an appointment until you accept it.</p>
              <div className="cs-waitlist-grid">
                <label className="cs-dir-label" htmlFor="waitlist-start">
                  From
                  <input className="form-control cs-field-control" id="waitlist-start" onChange={(event) => setWaitlistStart(event.target.value)} type="datetime-local" value={waitlistStart} />
                </label>
                <label className="cs-dir-label" htmlFor="waitlist-end">
                  Through
                  <input className="form-control cs-field-control" id="waitlist-end" onChange={(event) => setWaitlistEnd(event.target.value)} type="datetime-local" value={waitlistEnd} />
                </label>
              </div>
              {waitlistError && <p className="cs-alert-error" role="alert">{waitlistError}</p>}
              {waitlistNotice && <p className="cs-alert-success" role="status">{waitlistNotice}</p>}
              <button className="btn-secondary cs-submit-secondary" disabled={isJoiningWaitlist || !waitlistStart || !waitlistEnd} type="submit">
                {isJoiningWaitlist ? 'Joining waitlist…' : 'Join doctor waitlist'}
              </button>
            </form>
          )}
        </section>
      </section>
      {booking && (
        <div className="cs-alert-success cs-mt-5" role="status">
          <p className="cs-alert-title">Appointment booked</p>
          <p className="cs-alert-body">
            Your appointment with {booking.bookingDetails?.doctorName || fullName} is confirmed for{' '}
            {formatSlotTime(booking.bookingDetails?.slotStartTime)}.
          </p>
          <Link className="quiet-link cs-alert-link" to="/appointments">View my appointments</Link>
        </div>
      )}
    </div>
  );
}
