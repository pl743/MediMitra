import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Bell, CheckCircle2, ClipboardList, Clock3, Microscope, Pencil, Plus, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const nextStatus = {
  requested: 'confirmed',
  confirmed: 'sample_collected',
  sample_collected: 'processing',
  processing: 'report_ready',
};

const statusLabels = {
  requested: 'Pending confirmation',
  confirmed: 'Confirmed',
  sample_collected: 'Sample collected',
  processing: 'Processing',
  report_ready: 'Completed',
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
  });
  const [editingTest, setEditingTest] = useState(null);
  const [testSaving, setTestSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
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

  async function updateBookingStatus(booking, status) {
    setBusyId(booking._id);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/lab-bookings/${booking._id}/status`, { status }));
      setNotice(`Booking status updated to ${statusLabels[status].toLowerCase()}.`);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The booking status could not be updated.'));
    } finally {
      setBusyId('');
    }
  }

  async function uploadReport(event, booking) {
    event.preventDefault();
    const file = event.currentTarget.elements.report.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('report', file);
    setBusyId(booking._id);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.post(`/reports/upload/${booking._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }));
      setNotice('The report was uploaded securely. Review it and publish it when ready.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'The report could not be uploaded.'));
    } finally {
      setBusyId('');
    }
  }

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
      setTestDraft({ name: '', category: 'blood', description: '', sampleType: '', preparations: '', reportTurnaround: '' });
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
    const next = nextStatus[status];
    const reportId = booking.reportId?._id || booking.reportId;
    let nextActionLabel = '';
    if (next === 'report_ready') {
      nextActionLabel = 'Publish report';
    } else if (next) {
      nextActionLabel = `Mark ${statusLabels[next].toLowerCase()}`;
    }

    return (
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" key={booking._id}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="font-bold text-ink">{booking.testId?.name || booking.bookingDetails?.testName || 'Diagnostic test'}</h3>
            <p className="mt-1 text-sm text-slate-600">
              {[booking.patientId?.firstName, booking.patientId?.lastName].filter(Boolean).join(' ') || 'Patient'} · {booking.labId?.name || booking.bookingDetails?.labName}
            </p>
            <p className="mt-1 text-sm text-slate-600">{formatDate(booking.scheduledAt)}</p>
            <p className="mt-1 text-xs capitalize text-slate-500">{booking.collectionType?.replaceAll('_', ' ')}</p>
          </div>
          <span className="self-start rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">{statusLabels[status] || status}</span>
        </div>

        {status === 'processing' && !reportId && (
          <form className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end" onSubmit={(event) => uploadReport(event, booking)}>
            <label className="flex-1 text-sm font-semibold text-slate-700">
              Upload report (PDF)
              <input accept="application/pdf,.pdf" className="form-control mt-1.5" name="report" required type="file" />
            </label>
            <button className="btn-primary" disabled={busyId === booking._id} type="submit">
              <Upload aria-hidden="true" size={16} /> {busyId === booking._id ? 'Uploading…' : 'Upload report'}
            </button>
          </form>
        )}

        <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
          {reportId && (
            <button className="quiet-link inline-flex items-center gap-1.5 text-sm" onClick={() => {
              withAuthRefresh(() => api.get(`/reports/${reportId}/download`, { responseType: 'blob' }))
                .then(({ data }) => {
                  const fileUrl = URL.createObjectURL(data);
                  const anchor = document.createElement('a');
                  anchor.href = fileUrl;
                  anchor.download = `lab-report-${reportId}.pdf`;
                  anchor.click();
                  window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
                })
                .catch((requestError) => {
                  if (requestError.response?.status === 401) setUser(null);
                  setActionError(getApiErrorMessage(requestError, 'The report could not be downloaded.'));
                });
            }} type="button">
              View uploaded report <ArrowRight aria-hidden="true" size={14} />
            </button>
          )}
          {next && (
            <button
              className="btn-secondary"
              disabled={busyId === booking._id || (next === 'report_ready' && !reportId)}
              onClick={() => updateBookingStatus(booking, next)}
              type="button"
            >
              {busyId === booking._id ? 'Updating…' : nextActionLabel}
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Laboratory workspace</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Lab staff dashboard</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
            Manage bookings and reports only for laboratories assigned to your staff account.
          </p>
        </div>
        <Link className="btn-secondary" to="/notifications"><Bell aria-hidden="true" size={16} /> Notifications</Link>
      </div>

      {actionError && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
      {notice && <p className="mt-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900" role="status">{notice}</p>}

      {loading && (
        <div className="mt-8"><LoadingState label="Loading laboratory bookings" /></div>
      )}
      {!loading && error && (
        <div className="mt-8"><ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} /></div>
      )}
      {!loading && !error && !dashboard.labs.length && (
        <section className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="font-bold text-amber-950">No laboratory is assigned to this account</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">Ask an administrator to assign your account as the manager of a laboratory before managing bookings or reports.</p>
        </section>
      )}
      {!loading && !error && dashboard.labs.length > 0 && (
        <>
          <section aria-label="Lab booking statistics" className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['All bookings', statistics.total, ClipboardList],
              ['Pending tests', statistics.pending, Clock3],
              ['Completed tests', statistics.completed, CheckCircle2],
              ["Today's bookings", statistics.today, Microscope],
            ].map(([label, value, Icon]) => (
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={label}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-600">{label}</p>
                  <Icon aria-hidden="true" className="text-teal-800" size={18} />
                </div>
                <p className="mt-3 text-3xl font-bold text-ink">{value}</p>
              </article>
            ))}
          </section>

          <section aria-label="Lab test catalog" className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="eyebrow">Assigned laboratory</p>
                <h2 className="mt-2 text-xl font-bold text-ink">Test catalog</h2>
                <p className="mt-1 text-sm text-slate-600">Manage diagnostic tests offered by your assigned lab.</p>
              </div>
              {dashboard.labs.length > 1 && (
                <label className="text-sm font-semibold text-slate-700">
                  Laboratory
                  <select className="form-control mt-1.5 min-w-56" onChange={(event) => setSelectedLabId(event.target.value)} value={selectedLabId}>
                    {dashboard.labs.map((lab) => <option key={lab._id} value={lab._id}>{lab.name}</option>)}
                  </select>
                </label>
              )}
            </div>
            <form className="mt-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 xl:grid-cols-3" onSubmit={saveTest}>
              <label className="text-sm font-semibold text-slate-700">Test name
                <input className="form-control mt-1.5" maxLength={120} minLength={2} onChange={(event) => setTestDraft((current) => ({ ...current, name: event.target.value }))} required value={testDraft.name} />
              </label>
              <label className="text-sm font-semibold text-slate-700">Category
                <select className="form-control mt-1.5" onChange={(event) => setTestDraft((current) => ({ ...current, category: event.target.value }))} value={testDraft.category}>
                  {['blood', 'urine', 'imaging', 'pathology', 'cardiology', 'neurology', 'other'].map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Sample type
                <input className="form-control mt-1.5" maxLength={100} onChange={(event) => setTestDraft((current) => ({ ...current, sampleType: event.target.value }))} value={testDraft.sampleType} />
              </label>
              <label className="text-sm font-semibold text-slate-700">Description
                <input className="form-control mt-1.5" maxLength={1000} onChange={(event) => setTestDraft((current) => ({ ...current, description: event.target.value }))} value={testDraft.description} />
              </label>
              <label className="text-sm font-semibold text-slate-700">Preparation instructions
                <input className="form-control mt-1.5" maxLength={500} onChange={(event) => setTestDraft((current) => ({ ...current, preparations: event.target.value }))} value={testDraft.preparations} />
              </label>
              <label className="text-sm font-semibold text-slate-700">Report turnaround
                <input className="form-control mt-1.5" maxLength={100} onChange={(event) => setTestDraft((current) => ({ ...current, reportTurnaround: event.target.value }))} value={testDraft.reportTurnaround} />
              </label>
              <div className="flex flex-wrap items-end gap-2 sm:col-span-2 xl:col-span-3">
                <button className="btn-primary" disabled={testSaving || testsLoading} type="submit">
                  <Plus aria-hidden="true" size={16} /> {testSaving ? 'Saving…' : editingTest ? 'Save test changes' : 'Add lab test'}
                </button>
                {editingTest && <button className="btn-secondary" onClick={() => { setEditingTest(null); setTestDraft({ name: '', category: 'blood', description: '', sampleType: '', preparations: '', reportTurnaround: '' }); }} type="button">Cancel edit</button>}
              </div>
            </form>
            <div className="mt-5">
              <h3 className="font-semibold text-ink">Your lab tests</h3>
              {testsLoading ? <p className="mt-3 text-sm text-slate-500">Loading lab tests…</p> : testsError ? (
                <div className="mt-3"><ErrorState message={testsError} onRetry={() => setReloadKey((key) => key + 1)} /></div>
              ) : labTests.length === 0 ? (
                <div className="mt-3"><EmptyState title="No lab tests yet" message="Add the tests offered by this laboratory using the form above." /></div>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
                  {labTests.map((test) => (
                    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between" key={test._id}>
                      <div>
                        <div className="flex items-center gap-2"><p className="font-semibold text-slate-800">{test.name}</p><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${test.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{test.isActive ? 'Active' : 'Inactive'}</span></div>
                        <p className="mt-1 text-xs capitalize text-slate-500">{test.category} · {test.sampleType || 'Sample unspecified'} · {test.reportTurnaround || 'Turnaround unspecified'}</p>
                        {test.description && <p className="mt-1 text-sm text-slate-600">{test.description}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button className="btn-secondary px-3 py-2 text-xs" disabled={testSaving} onClick={() => editTest(test)} type="button"><Pencil size={14} /> Edit</button>
                        <button className="btn-secondary px-3 py-2 text-xs" disabled={testSaving} onClick={() => setTestActive(test, !test.isActive)} type="button">{test.isActive ? 'Deactivate' : 'Activate'}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="mt-8" id="bookings">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Scheduled today</p>
                <h2 className="mt-2 text-xl font-bold text-ink">Today’s bookings</h2>
              </div>
              <p className="text-sm text-slate-600">Showing {bookings.length} of {statistics.today} bookings</p>
            </div>

            {bookings.length === 0 && (
              <div className="mt-4"><EmptyState title="No bookings scheduled today" message="New bookings for your assigned lab will appear here." /></div>
            )}
            {bookings.length > 0 && (
              <div className="mt-4 space-y-4">{bookings.map(renderBooking)}</div>
            )}
          </section>

          <section aria-label="All managed lab bookings" className="mt-10">
            <p className="eyebrow">Manage bookings</p>
            <h2 className="mt-2 text-xl font-bold text-ink">Booking management</h2>
            {managedBookings.length === 0 && (
              <div className="mt-4"><EmptyState title="No lab bookings" message="Bookings assigned to your laboratory will appear here." /></div>
            )}
            {managedBookings.length > 0 && (
              <div className="mt-4 space-y-4">{managedBookings.map(renderBooking)}</div>
            )}
            {bookingPagination?.pages > 1 && (
              <nav aria-label="Lab booking pages" className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4">
                <button className="btn-secondary" disabled={bookingPage <= 1} onClick={() => setBookingPage((page) => page - 1)} type="button">
                  <ArrowLeft aria-hidden="true" size={16} /> Previous
                </button>
                <p className="text-sm text-slate-600">Page {bookingPagination.page} of {bookingPagination.pages} · {bookingPagination.total} bookings</p>
                <button className="btn-secondary" disabled={bookingPage >= bookingPagination.pages} onClick={() => setBookingPage((page) => page + 1)} type="button">
                  Next <ArrowRight aria-hidden="true" size={16} />
                </button>
              </nav>
            )}
          </section>

          {profileDraft && (
            <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div>
                <p className="eyebrow">Laboratory details</p>
                <h2 className="mt-2 text-xl font-bold text-ink">{dashboard.labs[0].name} profile</h2>
              </div>
              <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={saveLabProfile}>
                <label className="text-sm font-semibold text-slate-700">
                  Laboratory name
                  <input className="form-control mt-1.5" maxLength={100} minLength={2} onChange={(event) => setProfileDraft((current) => ({ ...current, name: event.target.value }))} required value={profileDraft.name} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Phone
                  <input className="form-control mt-1.5" maxLength={20} onChange={(event) => setProfileDraft((current) => ({ ...current, phone: event.target.value }))} value={profileDraft.phone} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Email
                  <input className="form-control mt-1.5" onChange={(event) => setProfileDraft((current) => ({ ...current, email: event.target.value }))} type="email" value={profileDraft.email} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Website
                  <input className="form-control mt-1.5" onChange={(event) => setProfileDraft((current) => ({ ...current, website: event.target.value }))} type="url" value={profileDraft.website} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  City
                  <input className="form-control mt-1.5" maxLength={100} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, city: event.target.value } }))} required value={profileDraft.address.city} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  State
                  <input className="form-control mt-1.5" maxLength={100} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, state: event.target.value } }))} required value={profileDraft.address.state} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Street
                  <input className="form-control mt-1.5" maxLength={150} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, street: event.target.value } }))} value={profileDraft.address.street} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Postal code
                  <input className="form-control mt-1.5" maxLength={20} onChange={(event) => setProfileDraft((current) => ({ ...current, address: { ...current.address, pincode: event.target.value } }))} value={profileDraft.address.pincode} />
                </label>
                <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Description
                  <textarea className="form-control mt-1.5" maxLength={500} onChange={(event) => setProfileDraft((current) => ({ ...current, description: event.target.value }))} rows={3} value={profileDraft.description} />
                </label>
                <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Operating hours
                  <input className="form-control mt-1.5" maxLength={200} onChange={(event) => setProfileDraft((current) => ({ ...current, operatingHours: event.target.value }))} value={profileDraft.operatingHours} />
                </label>
                <div className="sm:col-span-2">
                  <button className="btn-primary" disabled={busyId === 'profile'} type="submit">{busyId === 'profile' ? 'Saving…' : 'Save laboratory profile'}</button>
                </div>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}
