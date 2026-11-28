import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, MapPin, Microscope } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function localDateTimeMinimum() {
  const localTime = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000);
  return localTime.toISOString().slice(0, 16);
}

export function LabDetailsPage() {
  const { labId } = useParams();
  const { user, setUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [labResult, setLabResult] = useState(null);
  const [testsResult, setTestsResult] = useState(null);
  const [testId, setTestId] = useState('');
  const [collectionType, setCollectionType] = useState('lab_visit');
  const [priority, setPriority] = useState('routine');
  const [collectionAddress, setCollectionAddress] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [booking, setBooking] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retry, setRetry] = useState(0);
  const labRequestKey = `${labId}:${retry}`;
  const labLoading = labResult?.key !== labRequestKey;
  const testsLoading = testsResult?.key !== retry;

  useEffect(() => {
    let active = true;
    api.get(`/labs/${labId}`)
      .then(({ data }) => {
        if (active) setLabResult({ key: labRequestKey, lab: data.data.lab, error: '' });
      })
      .catch((error) => {
        if (active) setLabResult({
          key: labRequestKey,
          lab: null,
          error: getApiErrorMessage(error, 'Laboratory details could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [labId, retry, labRequestKey]);

  useEffect(() => {
    let active = true;
    api.get('/labs/tests', { params: { labId, page: 1, limit: 100 } })
      .then(({ data }) => {
        if (active) setTestsResult({ key: retry, tests: data.data.tests, error: '' });
      })
      .catch((error) => {
        if (active) setTestsResult({
          key: retry,
          tests: [],
          error: getApiErrorMessage(error, 'The active diagnostic test catalog could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [labId, retry]);

  async function submitBooking(event) {
    event.preventDefault();
    if (isSubmitting || !testId || !scheduledAt) return;
    const scheduledDate = new Date(scheduledAt);
    if (Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      setBookingError('Choose a future date and time for your request.');
      return;
    }

    setIsSubmitting(true);
    setBookingError('');
    setBooking(null);
    try {
      const { data } = await withAuthRefresh(() => api.post('/lab-bookings', {
        labId,
        testId,
        collectionType,
        priority,
        scheduledAt: scheduledDate.toISOString(),
        ...(collectionType === 'home_collection' ? { collectionAddress: collectionAddress.trim() } : {}),
      }));
      setBooking(data.data.booking);
      setTestId('');
      setScheduledAt('');
      setCollectionAddress('');
    } catch (error) {
      if (error.response?.status === 401) {
        setUser(null);
        navigate('/login', { state: { from: location }, replace: true });
        return;
      }
      setBookingError(getApiErrorMessage(error, 'We could not submit your lab booking request. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  if (labLoading) {
    return <div className="container-page"><LoadingState label="Loading laboratory details" /></div>;
  }
  if (labResult.error) {
    return (
      <div className="container-page">
        <ErrorState message={labResult.error} onRetry={() => setRetry((value) => value + 1)} />
        <Link className="quiet-link cs-back-link cs-back-link--spaced" to="/lab-tests"><ArrowLeft aria-hidden="true" size={15} /> Back to labs</Link>
      </div>
    );
  }

  const lab = labResult.lab;
  const isPatient = user?.role === 'patient';
  return (
    <div className="cs-container-narrow-5">
      <Link className="quiet-link cs-back-link" to="/lab-tests"><ArrowLeft aria-hidden="true" size={15} /> Back to tests and labs</Link>
      <section className="cs-detail-card cs-detail-card--spaced">
        <span className="cs-icon-tile-teal"><Microscope aria-hidden="true" size={24} /></span>
        <p className="eyebrow cs-detail-eyebrow-mt">Verified laboratory</p>
        <h1 className="cs-detail-title--lg">{lab.name}</h1>
        {lab.description && <p className="cs-detail-lead">{lab.description}</p>}
        {lab.address && (
          <p className="cs-meta-line cs-meta-line--top">
            <MapPin aria-hidden="true" className="cs-meta-icon cs-meta-icon--top" size={16} />
            {[lab.address.street, lab.address.city, lab.address.state, lab.address.pincode].filter(Boolean).join(', ')}
          </p>
        )}
        <dl className="cs-detail-dl-inline">
          {lab.phone && <div><dt>Phone</dt><dd>{lab.phone}</dd></div>}
          {lab.operatingHours && <div><dt>Operating hours</dt><dd>{lab.operatingHours}</dd></div>}
        </dl>
      </section>

      <section className="cs-detail-card cs-detail-card--next">
        <h2 className="cs-section-heading">Request a diagnostic test</h2>
        <p className="cs-detail-copy">
          The current catalog is platform-wide and does not indicate which tests this lab offers or its available appointment slots. Your preferred test, collection method, and time are sent as a request; the lab must confirm them.
        </p>
        {!isPatient ? (
          <p className="cs-alert-muted">
            {user ? 'Booking requests are available to patient accounts.' : <><Link className="quiet-link" state={{ from: location }} to="/login">Sign in</Link> with a patient account to submit a booking request.</>}
          </p>
        ) : testsLoading ? (
          <div className="cs-mt-5"><LoadingState label="Loading active diagnostic tests" /></div>
        ) : testsResult.error ? (
          <div className="cs-mt-5"><ErrorState message={testsResult.error} onRetry={() => setRetry((value) => value + 1)} /></div>
        ) : testsResult.tests.length === 0 ? (
          <div className="cs-mt-5"><EmptyState title="No active tests in the catalog" message="A booking request cannot be submitted until an active test is available." /></div>
        ) : (
          <form className="cs-booking-form-stack" onSubmit={submitBooking}>
            <label className="cs-dir-label" htmlFor="lab-test">
              Diagnostic test
              <select className="form-control cs-dir-control" id="lab-test" onChange={(event) => setTestId(event.target.value)} required value={testId}>
                <option value="">Choose a catalog test</option>
                {testsResult.tests.map((test) => <option key={test._id} value={test._id}>{test.name} · {test.category}</option>)}
              </select>
            </label>
            <label className="cs-dir-label" htmlFor="collection-type">
              Preferred collection method
              <select className="form-control cs-dir-control" id="collection-type" onChange={(event) => setCollectionType(event.target.value)} value={collectionType}>
                <option value="lab_visit">Visit the laboratory</option>
                <option value="home_collection">Home collection request</option>
              </select>
            </label>
            <label className="cs-dir-label" htmlFor="request-priority">
              Request priority
              <select className="form-control cs-dir-control" id="request-priority" onChange={(event) => setPriority(event.target.value)} value={priority}>
                <option value="routine">Routine</option>
                <option value="urgent">Urgent</option>
              </select>
              <span className="cs-inline-note">Urgent requests are prioritized for lab review; this is not an emergency service.</span>
            </label>
            {collectionType === 'home_collection' && (
              <label className="cs-dir-label" htmlFor="collection-address">
                Collection address
                <textarea className="form-control cs-dir-control cs-textarea" id="collection-address" maxLength={500} onChange={(event) => setCollectionAddress(event.target.value)} required value={collectionAddress} />
              </label>
            )}
            <label className="cs-dir-label" htmlFor="scheduled-at">
              Preferred date and time
              <span className="cs-inline-note">This is a requested time, not live availability.</span>
              <input
                className="form-control cs-dir-control"
                id="scheduled-at"
                min={localDateTimeMinimum()}
                onChange={(event) => setScheduledAt(event.target.value)}
                required
                type="datetime-local"
                value={scheduledAt}
              />
            </label>
            {bookingError && <p className="cs-alert-error cs-alert-error--flush" role="alert">{bookingError}</p>}
            <button className="btn-primary cs-submit-responsive" disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Submitting request…' : <><CalendarDays aria-hidden="true" size={17} /> Submit booking request</>}
            </button>
          </form>
        )}
        {booking && (
          <div className="cs-alert-success cs-alert-success--lg" role="status">
            <p className="cs-alert-title">Booking request submitted</p>
            <p className="cs-alert-body">The request is pending lab confirmation; no availability has been reserved.</p>
            <Link className="quiet-link cs-alert-link" to="/lab-bookings">View my lab bookings</Link>
          </div>
        )}
      </section>
    </div>
  );
}
