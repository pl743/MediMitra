import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Bell, CheckCircle2, ClipboardList, Clock3, Eye, Microscope, Pencil, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { PdfPreviewModal } from '../components/PdfPreviewModal.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const statusLabels = {
  requested: 'Pending confirmation',
  confirmed: 'Confirmed',
  sample_collected: 'Sample collected',
  processing: 'Processing',
  completed: 'Completed',
  awaiting_verification: 'Legacy report pending',
  report_ready: 'Published',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

function formatDate(value) {
  if (!value) return 'Schedule unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function LabDashboardPage() {
  const { setUser } = useAuth();
  const [result, setResult] = useState(null);
  const [profileDraft, setProfileDraft] = useState(null);
  const [selectedLabId, setSelectedLabId] = useState('');
  const [testsResult, setTestsResult] = useState(null);
  const [testDraft, setTestDraft] = useState({
    name: '',
    category: 'blood',
    description: '',
    sampleType: '',
    preparations: '',
    reportTurnaround: '',
    resultType: 'text',
    resultUnit: '',
    referenceRange: '',
  });
  const [editingTest, setEditingTest] = useState(null);
  const [testSaving, setTestSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewReport, setPreviewReport] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [bookingPage, setBookingPage] = useState(1);
  const loading = result?.requestKey !== reloadKey;
  const dashboard = loading ? null : result.dashboard;
  const error = loading ? '' : result.error;
  const testsLoading = Boolean(selectedLabId) && testsResult?.labId !== selectedLabId;
  const labTests = testsResult?.labId === selectedLabId ? testsResult.tests : [];
  const testsError = testsResult?.labId === selectedLabId ? testsResult.error : '';

  useEffect(() => {
    let active = true;
    Promise.all([
      withAuthRefresh(() => api.get('/lab-bookings/dashboard', { params: { page: bookingPage, limit: 10 } })),
      withAuthRefresh(() => api.get('/labs/my')),
    ])
      .then(([dashboardResponse, labsResponse]) => {
        if (!active) return;
        const labs = labsResponse.data.data.labs;
        setSelectedLabId((current) => (
          labs.some((lab) => lab._id === current) ? current : (labs[0]?._id || '')
        ));
        setResult({
          requestKey: reloadKey,
          dashboard: {
            ...dashboardResponse.data.data,
            labs,
          },
          error: '',
        });
        setProfileDraft(labs[0] ? {
          _id: labs[0]._id,
          name: labs[0].name || '',
          phone: labs[0].phone || '',
          email: labs[0].email || '',
          website: labs[0].website || '',
          operatingHours: labs[0].operatingHours || '',
          description: labs[0].description || '',
          address: {
            street: labs[0].address?.street || '',
            city: labs[0].address?.city || '',
            state: labs[0].address?.state || '',
            pincode: labs[0].address?.pincode || '',
          },
        } : null);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) setUser(null);
        setResult({
          requestKey: reloadKey,
          dashboard: null,
          error: getApiErrorMessage(requestError, 'The laboratory dashboard could not be loaded.'),
        });
      });
    return () => {
      active = false;
    };
  }, [bookingPage, reloadKey, setUser]);

  useEffect(() => {
    if (!selectedLabId) return undefined;

    let active = true;
    withAuthRefresh(() => api.get(`/labs/my/${selectedLabId}/tests`, { params: { page: 1, limit: 100 } }))
      .then(({ data }) => {
        if (active) setTestsResult({ labId: selectedLabId, tests: data.data.tests });
      })
      .catch((requestError) => {
        if (active) {
          const message = getApiErrorMessage(requestError, 'The lab test catalog could not be loaded.');
          setTestsResult({ labId: selectedLabId, tests: [], error: message });
          setActionError(message);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedLabId, reloadKey]);

  async function saveLabProfile(event) {
    event.preventDefault();
    if (!profileDraft) return;
    setBusyId('profile');
    setActionError('');
    setNotice('');
    try {
      const { _id, ...profile } = profileDraft;
      await withAuthRefresh(() => api.put(`/labs/my/${_id}`, profile));
      setNotice('Laboratory profile saved.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The laboratory profile could not be saved.'));
    } finally {
      setBusyId('');
    }
  }

  async function saveTest(event) {
    event.preventDefault();
    if (!selectedLabId) return;
    setTestSaving(true);
    setActionError('');
    setNotice('');
    try {
      if (editingTest) {
        await withAuthRefresh(() => api.put(
          `/labs/my/${selectedLabId}/tests/${editingTest._id}`,
          testDraft
        ));
        setNotice('Lab test details updated.');
      } else {
        await withAuthRefresh(() => api.post(`/labs/my/${selectedLabId}/tests`, testDraft));
        setNotice('Lab test added to your laboratory catalog.');
      }
      setEditingTest(null);
      setTestDraft({ name: '', category: 'blood', description: '', sampleType: '', preparations: '', reportTurnaround: '', resultType: 'text', resultUnit: '', referenceRange: '' });
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'The lab test could not be saved.'));
    } finally {
      setTestSaving(false);
    }
  }

  function editTest(test) {
    setEditingTest(test);
    setTestDraft({
      name: test.name || '',
      category: test.category || 'blood',
      description: test.description || '',
      sampleType: test.sampleType || '',
      preparations: test.preparations || '',
      reportTurnaround: test.reportTurnaround || '',
      resultType: test.resultType || 'text',
      resultUnit: test.resultUnit || '',
      referenceRange: test.referenceRange || '',
    });
  }

  async function setTestActive(test, isActive) {
    if (!selectedLabId || (!isActive && !window.confirm(`Deactivate ${test.name}? Patients will no longer be able to book this test.`))) return;
    setTestSaving(true);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.put(
        `/labs/my/${selectedLabId}/tests/${test._id}`,
        { isActive }
      ));
      setNotice(isActive ? 'Lab test reactivated.' : 'Lab test deactivated.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'The lab test status could not be updated.'));
    } finally {
      setTestSaving(false);
    }
  }

  const bookings = dashboard?.todayBookings || [];
  const managedBookings = dashboard?.managedBookings || [];
  const statistics = dashboard?.statistics;
  const bookingPagination = dashboard?.pagination;

  function renderBooking(booking) {
    const status = booking.status;
    const reportId = booking.reportId?._id || booking.reportId;

    return (
      <article className="cs-panel-sm" key={booking._id}>
        <div className="cs-lab-booking-head">
          <div>
            <h3 className="cs-card-title-ink">{booking.testId?.name || booking.bookingDetails?.testName || 'Diagnostic test'}</h3>
            <p className="cs-copy-slate">
              {[booking.patientId?.firstName, booking.patientId?.lastName].filter(Boolean).join(' ') || 'Patient'} · {booking.labId?.name || booking.bookingDetails?.labName}
            </p>
            <p className="cs-copy-slate">{formatDate(booking.scheduledAt)}</p>
            <p className="cs-lab-test-meta">{booking.collectionType?.replaceAll('_', ' ')}</p>
          </div>
          <span className="cs-pill cs-pill--lg cs-tone-teal-dark cs-self-start">{statusLabels[status] || status}</span>
        </div>

        <div className="cs-lab-card-actions">
          {reportId && (
            <button className="quiet-link cs-lab-report-link" onClick={() => {
              setActionError('');
              setPreviewReport({
                id: reportId,
                filename: booking.reportId?.originalFilename || `lab-report-${reportId}.pdf`,
                details: `${booking.testId?.name || booking.bookingDetails?.testName || 'Diagnostic test'} · ${[booking.patientId?.firstName, booking.patientId?.lastName].filter(Boolean).join(' ') || 'Patient'} · ${formatDate(booking.scheduledAt)}`,
              });
            }} type="button">
              <Eye aria-hidden="true" size={14} /> Preview report
            </button>
          )}
          <Link className="btn-secondary" to="/lab-dashboard/requests">Open workflow</Link>
        </div>
      </article>
    );
  }

  return (
    <div className="cs-lab-dashboard-container">
      <div className="cs-flex-between-start">
        <div>
          <p className="eyebrow">Laboratory workspace</p>
          <h1 className="cs-lab-dashboard-h1">Lab staff dashboard</h1>
          <p className="cs-lab-dashboard-lead">
            Manage bookings and reports only for laboratories assigned to your staff account.
          </p>
        </div>
        <div className="cs-page-actions">
          <Link className="btn-primary" to="/lab-dashboard"><Microscope aria-hidden="true" size={16} /> Open lab workflow</Link>
          <Link className="btn-secondary" to="/notifications"><Bell aria-hidden="true" size={16} /> Notifications</Link>
        </div>
      </div>

      {actionError && <p className="cs-error-inline cs-mt-5" role="alert">{actionError}</p>}
      {notice && <p className="cs-notice-inline cs-mt-5" role="status">{notice}</p>}

      {loading && (
        <div className="cs-mt-8"><LoadingState label="Loading laboratory bookings" /></div>
      )}
      {!loading && error && (
        <div className="cs-mt-8"><ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} /></div>
      )}
      {!loading && !error && !dashboard.labs.length && (
        <section className="cs-alert-amber cs-mt-8">
          <h2 className="cs-alert-amber-title">No laboratory is assigned to this account</h2>
          <p className="cs-alert-amber-body">Ask an administrator to assign your account as the manager of a laboratory before managing bookings or reports.</p>
        </section>
      )}
      {!loading && !error && dashboard.labs.length > 0 && (
        <>
          <section aria-label="Lab booking statistics" className="cs-stat-grid-4 cs-mt-8">
            {[
              ['All bookings', statistics.total, ClipboardList],
              ['Pending tests', statistics.pending, Clock3],
              ['Completed tests', statistics.completed, CheckCircle2],
              ["Today's bookings", statistics.today, Microscope],
            ].map(([label, value, Icon]) => (
              <article className="cs-panel-sm" key={label}>
                <div className="cs-lab-stat-head">
                  <p className="cs-lab-stat-label">{label}</p>
                  <Icon aria-hidden="true" className="cs-lab-icon-teal" size={18} />
                </div>
                <p className="cs-lab-stat-value">{value}</p>
              </article>
            ))}
          </section>

          <section aria-label="Lab test catalog" className="cs-panel-sm cs-mt-8">
            <div className="cs-lab-catalog-head">
              <div>
                <p className="eyebrow">Assigned laboratory</p>
                <h2 className="cs-heading-xl-ink">Test catalog</h2>
                <p className="cs-copy-slate">Manage diagnostic tests offered by your assigned lab.</p>
              </div>
              {dashboard.labs.length > 1 && (
                <label className="cs-form-label">
                  Laboratory
                  <select className="form-control cs-form-control-mt cs-lab-catalog-select" onChange={(event) => setSelectedLabId(event.target.value)} value={selectedLabId}>
                    {dashboard.labs.map((lab) => <option key={lab._id} value={lab._id}>{lab.name}</option>)}
                  </select>
                </label>
              )}
            </div>
            <form className="cs-lab-catalog-form" onSubmit={saveTest}>
              <label className="cs-form-label">Test name
                <input className="form-control cs-form-control-mt" maxLength={120} minLength={2} onChange={(event) => setTestDraft((current) => ({ ...current, name: event.target.value }))} required value={testDraft.name} />
              </label>
              <label className="cs-form-label">Category
                <select className="form-control cs-form-control-mt" onChange={(event) => setTestDraft((current) => ({ ...current, category: event.target.value }))} value={testDraft.category}>
                  {['blood', 'urine', 'imaging', 'pathology', 'cardiology', 'neurology', 'other'].map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
              <label className="cs-form-label">Sample type
                <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setTestDraft((current) => ({ ...current, sampleType: event.target.value }))} value={testDraft.sampleType} />
              </label>
              <label className="cs-form-label">Description
                <input className="form-control cs-form-control-mt" maxLength={1000} onChange={(event) => setTestDraft((current) => ({ ...current, description: event.target.value }))} value={testDraft.description} />
              </label>
              <label className="cs-form-label">Preparation instructions
                <input className="form-control cs-form-control-mt" maxLength={500} onChange={(event) => setTestDraft((current) => ({ ...current, preparations: event.target.value }))} value={testDraft.preparations} />
              </label>
              <label className="cs-form-label">Report turnaround
                <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setTestDraft((current) => ({ ...current, reportTurnaround: event.target.value }))} value={testDraft.reportTurnaround} />
              </label>
              <label className="cs-form-label">Result format
                <select className="form-control cs-form-control-mt" onChange={(event) => setTestDraft((current) => ({ ...current, resultType: event.target.value }))} value={testDraft.resultType}>
                  <option value="text">Text</option>
                  <option value="numeric">Numeric</option>
                </select>
              </label>
              <label className="cs-form-label">Result unit
                <input className="form-control cs-form-control-mt" maxLength={50} onChange={(event) => setTestDraft((current) => ({ ...current, resultUnit: event.target.value }))} value={testDraft.resultUnit} />
              </label>
              <label className="cs-form-label">Reference range
                <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setTestDraft((current) => ({ ...current, referenceRange: event.target.value }))} value={testDraft.referenceRange} />
              </label>
              <div className="cs-lab-catalog-actions cs-col-span-full-sm cs-col-span-full-xl">
                <button className="btn-primary" disabled={testSaving || testsLoading} type="submit">
                  <Plus aria-hidden="true" size={16} /> {testSaving ? 'Saving…' : editingTest ? 'Save test changes' : 'Add lab test'}
                </button>
                {editingTest && <button className="btn-secondary" onClick={() => { setEditingTest(null); setTestDraft({ name: '', category: 'blood', description: '', sampleType: '', preparations: '', reportTurnaround: '', resultType: 'text', resultUnit: '', referenceRange: '' }); }} type="button">Cancel edit</button>}
              </div>
            </form>
            <div className="cs-mt-5">
              <h3 className="cs-title-semibold-ink">Your lab tests</h3>
              {testsLoading ? <p className="cs-lab-wait-note cs-mt-3">Loading lab tests…</p> : testsError ? (
                <div className="cs-mt-3"><ErrorState message={testsError} onRetry={() => setReloadKey((key) => key + 1)} /></div>
              ) : labTests.length === 0 ? (
                <div className="cs-mt-3"><EmptyState title="No lab tests yet" message="Add the tests offered by this laboratory using the form above." /></div>
              ) : (
                <ul className="cs-lab-catalog-list">
                  {labTests.map((test) => (
                    <li className="cs-lab-catalog-row" key={test._id}>
                      <div>
                        <div className="cs-consent-title-row"><p className="cs-lab-test-name">{test.name}</p><span className={`cs-pill cs-pill--xs ${test.isActive ? 'cs-tone-emerald-700' : 'cs-tone-slate'}`}>{test.isActive ? 'Active' : 'Inactive'}</span></div>
                        <p className="cs-lab-test-meta">{test.category} · {test.sampleType || 'Sample unspecified'} · {test.resultType || 'text'} result{test.resultUnit ? ` · ${test.resultUnit}` : ''}{test.referenceRange ? ` · Ref: ${test.referenceRange}` : ''} · {test.reportTurnaround || 'Turnaround unspecified'}</p>
                        {test.description && <p className="cs-copy-slate">{test.description}</p>}
                      </div>
                      <div className="cs-page-actions">
                        <button className="btn-secondary cs-btn-md-pad cs-btn-flush" disabled={testSaving} onClick={() => editTest(test)} type="button"><Pencil size={14} /> Edit</button>
                        <button className="btn-secondary cs-btn-md-pad cs-btn-flush" disabled={testSaving} onClick={() => setTestActive(test, !test.isActive)} type="button">{test.isActive ? 'Deactivate' : 'Activate'}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="cs-mt-8" id="bookings">
            <div className="cs-flex-between-end">
              <div>
                <p className="eyebrow">Scheduled today</p>
                <h2 className="cs-heading-xl-ink">Today’s bookings</h2>
              </div>
              <p className="cs-pagination-copy">Showing {bookings.length} of {statistics.today} bookings</p>
            </div>

            {bookings.length === 0 && (
              <div className="cs-mt-4"><EmptyState title="No bookings scheduled today" message="New bookings for your assigned lab will appear here." /></div>
            )}
            {bookings.length > 0 && (
              <div className="cs-stack-md cs-mt-4">{bookings.map(renderBooking)}</div>
            )}
          </section>

          <section aria-label="All managed lab bookings" className="cs-mt-10">
            <p className="eyebrow">Manage bookings</p>
            <h2 className="cs-heading-xl-ink">Booking management</h2>
            {managedBookings.length === 0 && (
              <div className="cs-mt-4"><EmptyState title="No lab bookings" message="Bookings assigned to your laboratory will appear here." /></div>
            )}
            {managedBookings.length > 0 && (
              <div className="cs-stack-md cs-mt-4">{managedBookings.map(renderBooking)}</div>
            )}
            {bookingPagination?.pages > 1 && (
              <nav aria-label="Lab booking pages" className="cs-border-pagination cs-border-pagination--mt5">
                <button className="btn-secondary" disabled={bookingPage <= 1} onClick={() => setBookingPage((page) => page - 1)} type="button">
                  <ArrowLeft aria-hidden="true" size={16} /> Previous
                </button>
                <p className="cs-pagination-copy">Page {bookingPagination.page} of {bookingPagination.pages} · {bookingPagination.total} bookings</p>
                <button className="btn-secondary" disabled={bookingPage >= bookingPagination.pages} onClick={() => setBookingPage((page) => page + 1)} type="button">
                  Next <ArrowRight aria-hidden="true" size={16} />
                </button>
              </nav>
            )}
          </section>

          {profileDraft && (
            <section className="cs-panel-sm cs-mt-10">
              <div>
                <p className="eyebrow">Laboratory details</p>
                <h2 className="cs-heading-xl-ink">{dashboard.labs[0].name} profile</h2>
              </div>
              <form className="cs-doctor-form-grid-2 cs-mt-5" onSubmit={saveLabProfile}>
                <label className="cs-form-label">
                  Laboratory name
                  <input className="form-control cs-form-control-mt" maxLength={100} minLength={2} onChange={(event) => setProfileDraft((current) => ({ ...current, name: event.target.value }))} required value={profileDraft.name} />
                </label>
                <label className="cs-form-label">
                  Phone
                  <input className="form-control cs-form-control-mt" maxLength={20} onChange={(event) => setProfileDraft((current) => ({ ...current, phone: event.target.value }))} value={profileDraft.phone} />
                </label>
                <label className="cs-form-label">
                  Email
                  <input className="form-control cs-form-control-mt" onChange={(event) => setProfileDraft((current) => ({ ...current, email: event.target.value }))} type="email" value={profileDraft.email} />
                </label>
                <label className="cs-form-label">
                  Website
                  <input className="form-control cs-form-control-mt" onChange={(event) => setProfileDraft((current) => ({ ...current, website: event.target.value }))} type="url" value={profileDraft.website} />
                </label>
                <label className="cs-form-label">
                  City
                  <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, city: event.target.value } }))} required value={profileDraft.address.city} />
                </label>
                <label className="cs-form-label">
                  State
                  <input className="form-control cs-form-control-mt" maxLength={100} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, state: event.target.value } }))} required value={profileDraft.address.state} />
                </label>
                <label className="cs-form-label">
                  Street
                  <input className="form-control cs-form-control-mt" maxLength={150} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, street: event.target.value } }))} value={profileDraft.address.street} />
                </label>
                <label className="cs-form-label">
                  Postal code
                  <input className="form-control cs-form-control-mt" maxLength={20} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, pincode: event.target.value } }))} value={profileDraft.address.pincode} />
                </label>
                <label className="cs-form-label cs-col-span-full-sm">
                  Description
                  <textarea className="form-control cs-form-control-mt" maxLength={500} onChange={(event) => setProfileDraft((current) => ({ ...current, description: event.target.value }))} rows={3} value={profileDraft.description} />
                </label>
                <label className="cs-form-label cs-col-span-full-sm">
                  Operating hours
                  <input className="form-control cs-form-control-mt" maxLength={200} onChange={(event) => setProfileDraft((current) => ({ ...current, operatingHours: event.target.value }))} value={profileDraft.operatingHours} />
                </label>
                <div className="cs-col-span-full-sm">
                  <button className="btn-primary" disabled={busyId === 'profile'} type="submit">{busyId === 'profile' ? 'Saving…' : 'Save laboratory profile'}</button>
                </div>
              </form>
            </section>
          )}
        </>
      )}
      {previewReport && (
        <PdfPreviewModal
          onClose={() => setPreviewReport(null)}
          onUnauthorized={setUser}
          report={previewReport}
        />
      )}
    </div>
  );
}
