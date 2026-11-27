import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, BadgeCheck, Building2, CalendarDays, Pill, RefreshCw, Search, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import { ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { Link } from 'react-router-dom';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const initialData = {
  analytics: null,
  providers: [],
  providerPagination: null,
  labStaff: [],
  users: [],
  userPagination: null,
  logs: [],
  doctors: [],
  verifiedProviders: [],
  appointments: [],
  appointmentPagination: null,
  labBookings: [],
  testCatalog: [],
  medicines: [],
  patients: [],
};

const adminSections = [
  ['overview', 'Overview', Activity],
  ['doctors', 'Doctors', Stethoscope],
  ['appointments', 'Appointments', CalendarDays],
  ['labs', 'Lab management', Building2],
  ['medicines', 'Medicines & inventory', Pill],
  ['users', 'Users', Users],
  ['providers', 'Provider verification', BadgeCheck],
];

export function AdminDashboardPage() {
  const [data, setData] = useState(initialData);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [providerStatus, setProviderStatusFilter] = useState('pending');
  const [providerPage, setProviderPage] = useState(1);
  const [userPage, setUserPage] = useState(1);
  const [userSearch, setUserSearch] = useState('');
  const [userFilters, setUserFilters] = useState({ q: '', role: '', isActive: '' });
  const [section, setSection] = useState('overview');
  const [doctorProviderIds, setDoctorProviderIds] = useState({});
  const [doctorSavingId, setDoctorSavingId] = useState('');
  const [appointmentPage, setAppointmentPage] = useState(1);
  const [appointmentFilters, setAppointmentFilters] = useState({ status: '', doctorId: '', patientId: '', from: '', to: '' });
  const [testDraft, setTestDraft] = useState({ name: '', category: 'blood', description: '', sampleType: '', preparations: '', reportTurnaround: '' });
  const [medicineDraft, setMedicineDraft] = useState({ brandName: '', genericName: '', strength: '', form: 'tablet', manufacturer: '', category: '', requiresPrescription: false });
  const [providerDraft, setProviderDraft] = useState({ name: '', type: 'clinic', street: '', city: '', state: '', pincode: '', phone: '', email: '', description: '', managedBy: '' });
  const [editingProvider, setEditingProvider] = useState(null);
  const [catalogSaving, setCatalogSaving] = useState(false);
  const [labStatusBusyId, setLabStatusBusyId] = useState('');

  useEffect(() => {
    let active = true;
    const appointmentQuery = { page: appointmentPage, limit: 10 };
    if (appointmentFilters.status) appointmentQuery.status = appointmentFilters.status;
    if (appointmentFilters.doctorId) appointmentQuery.doctorId = appointmentFilters.doctorId;
    if (appointmentFilters.patientId) appointmentQuery.patientId = appointmentFilters.patientId;
    if (appointmentFilters.from) {
      appointmentQuery.from = new Date(`${appointmentFilters.from}T00:00:00`).toISOString();
    }
    if (appointmentFilters.to) {
      const endDate = new Date(`${appointmentFilters.to}T00:00:00`);
      const dayAfterEndDate = new Date(endDate.getTime() + 24 * 60 * 60 * 1000);
      appointmentQuery.to = dayAfterEndDate.toISOString();
    }

    const userQuery = { page: userPage, limit: 10 };
    if (userFilters.q) userQuery.q = userFilters.q;
    if (userFilters.role) userQuery.role = userFilters.role;
    if (userFilters.isActive) userQuery.isActive = userFilters.isActive;

    async function loadDashboardData() {
      try {
        const [
          analyticsResponse,
          providersResponse,
          usersResponse,
          labStaffResponse,
          auditResponse,
          doctorsResponse,
          verifiedProvidersResponse,
          appointmentsResponse,
          patientsResponse,
          labBookingsResponse,
          testsResponse,
          medicinesResponse,
        ] = await Promise.all([
          withAuthRefresh(() => api.get('/admin/analytics')),
          withAuthRefresh(() => api.get('/admin/providers', {
            params: { verificationStatus: providerStatus, page: providerPage, limit: 10 },
          })),
          withAuthRefresh(() => api.get('/admin/users', { params: userQuery })),
          withAuthRefresh(() => api.get('/admin/users', {
            params: { role: 'lab_staff', isActive: 'true', page: 1, limit: 100 },
          })),
          withAuthRefresh(() => api.get('/admin/audit-logs', { params: { page: 1, limit: 10 } })),
          withAuthRefresh(() => api.get('/admin/doctors', { params: { page: 1, limit: 100 } })),
          withAuthRefresh(() => api.get('/admin/providers', {
            params: { verificationStatus: 'verified', page: 1, limit: 100 },
          })),
          withAuthRefresh(() => api.get('/admin/appointments', { params: appointmentQuery })),
          withAuthRefresh(() => api.get('/admin/users', {
            params: { role: 'patient', page: 1, limit: 100 },
          })),
          withAuthRefresh(() => api.get('/lab-bookings/lab-queue', { params: { page: 1, limit: 50 } })),
          api.get('/labs/tests', { params: { page: 1, limit: 100 } }),
          api.get('/medicines/search', { params: { page: 1, limit: 100 } }),
        ]);

        if (!active) return;

        setData({
          analytics: analyticsResponse.data.data,
          providers: providersResponse.data.data.providers,
          providerPagination: providersResponse.data.data.pagination,
          labStaff: labStaffResponse.data.data.users,
          users: usersResponse.data.data.users,
          userPagination: usersResponse.data.data.pagination,
          logs: auditResponse.data.data.logs,
          doctors: doctorsResponse.data.data.doctors,
          verifiedProviders: verifiedProvidersResponse.data.data.providers,
          appointments: appointmentsResponse.data.data.appointments,
          appointmentPagination: appointmentsResponse.data.data.pagination,
          labBookings: labBookingsResponse.data.data.bookings,
          testCatalog: testsResponse.data.data.tests,
          medicines: medicinesResponse.data.data.medicines,
          patients: patientsResponse.data.data.users,
        });
        setError('');
      } catch (requestError) {
        if (active) {
          setError(getApiErrorMessage(requestError, 'The administrator dashboard could not be loaded.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboardData();
    return () => {
      active = false;
    };
  }, [appointmentFilters, appointmentPage, providerPage, providerStatus, reloadKey, userFilters, userPage]);

  async function setProviderStatus(provider, status) {
    setBusyId(provider._id);
    setLoading(true);
    setActionError('');
    try {
      await withAuthRefresh(() => api.patch(`/admin/providers/${provider._id}/verification`, { status }));
      setProviderPage(1);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Provider status could not be updated.'));
      setLoading(false);
    } finally {
      setBusyId('');
    }
  }

  async function setDoctorVerification(doctor, status) {
    const providerId = doctorProviderIds[doctor._id] || doctor.profile?.providerId?._id;
    if (status === 'verified' && !providerId) {
      setActionError('Assign a verified clinic or hospital before approving this doctor.');
      return;
    }
    setDoctorSavingId(doctor._id);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/admin/doctors/${doctor._id}/verification`, {
        status,
        ...(status === 'verified' ? { providerId } : {}),
      }));
      setActionNotice(status === 'verified' ? 'Doctor verified and linked to the selected provider.' : 'Doctor application rejected.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Doctor verification could not be updated.'));
    } finally {
      setDoctorSavingId('');
    }
  }

  async function createProvider(event) {
    event.preventDefault();
    setCatalogSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.post('/admin/providers', {
        name: providerDraft.name,
        type: providerDraft.type,
        address: {
          street: providerDraft.street || undefined,
          city: providerDraft.city,
          state: providerDraft.state,
          pincode: providerDraft.pincode || undefined,
        },
        phone: providerDraft.phone || undefined,
        email: providerDraft.email || undefined,
        description: providerDraft.description || undefined,
        managedBy: providerDraft.type === 'laboratory' && providerDraft.managedBy ? providerDraft.managedBy : undefined,
      }));
      setProviderDraft({ name: '', type: 'clinic', street: '', city: '', state: '', pincode: '', phone: '', email: '', description: '', managedBy: '' });
      setProviderStatusFilter('pending');
      setProviderPage(1);
      setActionNotice('Provider created with pending verification status.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Provider could not be created.'));
    } finally {
      setCatalogSaving(false);
    }
  }

  async function saveProviderEdit(event) {
    event.preventDefault();
    if (!editingProvider) return;
    setCatalogSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.put(`/admin/providers/${editingProvider._id}`, {
        name: editingProvider.name,
        type: editingProvider.type,
        address: {
          street: editingProvider.street || undefined,
          city: editingProvider.city,
          state: editingProvider.state,
          pincode: editingProvider.pincode || undefined,
        },
        phone: editingProvider.phone || undefined,
        email: editingProvider.email || undefined,
        description: editingProvider.description || undefined,
        managedBy: editingProvider.type === 'laboratory' && editingProvider.managedBy ? editingProvider.managedBy : null,
      }));
      setEditingProvider(null);
      setActionNotice('Provider details updated.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Provider details could not be updated.'));
    } finally {
      setCatalogSaving(false);
    }
  }

  async function setProviderActive(provider) {
    setBusyId(provider._id);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.put(`/admin/providers/${provider._id}`, { isActive: !provider.isActive }));
      setActionNotice(provider.isActive ? 'Provider deactivated.' : 'Provider reactivated.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Provider status could not be changed.'));
    } finally {
      setBusyId('');
    }
  }

  async function setUserStatus(user) {
    setBusyId(user._id);
    setLoading(true);
    setActionError('');
    try {
      await withAuthRefresh(() => api.patch(`/admin/users/${user._id}/status`, { isActive: !user.isActive }));
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'User status could not be updated.'));
      setLoading(false);
    } finally {
      setBusyId('');
    }
  }

  async function setLabBookingStatus(booking, status) {
    setLabStatusBusyId(booking._id);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/lab-bookings/${booking._id}/status`, { status }));
      setActionNotice('Lab booking status updated.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Lab booking status could not be updated.'));
    } finally {
      setLabStatusBusyId('');
    }
  }

  async function createLabTest(event) {
    event.preventDefault();
    setCatalogSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.post('/labs/tests', testDraft));
      setTestDraft({ name: '', category: 'blood', description: '', sampleType: '', preparations: '', reportTurnaround: '' });
      setActionNotice('Lab test added to the catalog.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Lab test could not be added.'));
    } finally {
      setCatalogSaving(false);
    }
  }

  async function setLabTestActive(test, isActive) {
    setCatalogSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.put(`/labs/tests/${test._id}`, { isActive }));
      setActionNotice(isActive ? 'Lab test reactivated.' : 'Lab test removed from the active catalog.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Lab test could not be updated.'));
    } finally {
      setCatalogSaving(false);
    }
  }

  async function createMedicine(event) {
    event.preventDefault();
    setCatalogSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.post('/medicines', medicineDraft));
      setMedicineDraft({ brandName: '', genericName: '', strength: '', form: 'tablet', manufacturer: '', category: '', requiresPrescription: false });
      setActionNotice('Medicine added to the catalog.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Medicine could not be added.'));
    } finally {
      setCatalogSaving(false);
    }
  }

  async function setMedicineActive(medicine, isActive) {
    setCatalogSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.put(`/medicines/${medicine._id}`, { isActive }));
      setActionNotice(isActive ? 'Medicine reactivated.' : 'Medicine removed from the active catalog.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Medicine could not be updated.'));
    } finally {
      setCatalogSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
      <SearchPageHeader
        description="Review applications, monitor appointments, manage care catalogs, and monitor platform activity."
        eyebrow="Administration"
        icon={ShieldCheck}
        title="Admin dashboard"
      />
      {actionError && <p className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
      {actionNotice && <p className="mb-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">{actionNotice}</p>}
      {loading && <LoadingState label="Loading administrator data" />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setError(''); setLoading(true); setReloadKey((key) => key + 1); }} />
      )}
      {!loading && !error && (
        <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-3 shadow-sm lg:sticky lg:top-24">
            <p className="hidden px-3 py-3 font-bold text-ink lg:block">Administration</p>
            <nav aria-label="Admin dashboard" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
              {adminSections.map(([id, label, Icon]) => (
                <button
                  aria-current={section === id ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold lg:w-full ${section === id ? 'bg-teal-50 text-teal-900' : 'text-slate-600 hover:bg-slate-50'}`}
                  key={id}
                  onClick={() => setSection(id)}
                  type="button"
                >
                  <Icon aria-hidden="true" size={17} /> {label}
                </button>
              ))}
            </nav>
          </aside>
          <main className="min-w-0">
            {section === 'overview' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Registered users', data.analytics.users, Users],
                    ['Patients', data.analytics.patients, Users],
                    ['Doctors', data.analytics.doctors, Stethoscope],
                    ['Pending doctors', data.analytics.pendingDoctors, ShieldCheck],
                    ['Verified doctors', data.analytics.verifiedDoctors, BadgeCheck],
                    ['Appointments', data.analytics.appointments, CalendarDays],
                    ['Lab bookings', data.analytics.labBookings, Building2],
                    ['Pharmacies', data.analytics.pharmacies, Building2],
                    ['Inventory / low stock', `${data.analytics.inventoryItems} / ${data.analytics.lowStockItems}`, Pill],
                  ].map(([label, count, Icon]) => (
                    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={label}>
                      <Icon aria-hidden="true" className="text-teal-800" size={20} />
                      <p className="mt-4 text-sm text-slate-600">{label}</p>
                      <p className="mt-1 text-2xl font-bold text-ink">{count}</p>
                    </article>
                  ))}
                </div>
                <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h2 className="text-lg font-bold text-ink">Recent administrative activity</h2>
                  {data.logs.length === 0 ? <p className="mt-4 text-sm text-slate-600">No administrative activity recorded.</p> : (
                    <ul className="mt-4 space-y-3">
                      {data.logs.map((log) => (
                        <li className="border-b border-slate-100 pb-3 last:border-0" key={log._id}>
                          <p className="text-sm font-semibold text-slate-800">{log.action.replaceAll('_', ' ')}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {log.actorId ? `${log.actorId.firstName} ${log.actorId.lastName}` : 'System'} · {new Date(log.createdAt).toLocaleString()}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button className="btn-secondary mt-5" onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }} type="button">
                    <RefreshCw aria-hidden="true" size={16} /> Refresh dashboard
                  </button>
                </section>
              </>
            )}

            {section === 'doctors' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-bold text-ink">Doctor applications</h2>
                <p className="mt-1 text-sm text-slate-600">Review submitted professional details. Approval requires an active verified clinic or hospital assignment.</p>
                {data.doctors.length === 0 ? <p className="mt-5 text-sm text-slate-600">No doctor accounts found.</p> : (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {data.doctors.map((doctor) => {
                      let status = doctor.profile?.verificationStatus;
                      if (!status) {
                        status = 'pending';
                        if (doctor.isVerified) status = 'verified';
                      }
                      const eligibleProviders = data.verifiedProviders.filter((provider) => ['clinic', 'hospital'].includes(provider.type));
                      return (
                        <li className="py-4 first:pt-0 last:pb-0" key={doctor._id}>
                          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                            <div>
                              <p className="font-semibold text-ink">Dr. {doctor.firstName} {doctor.lastName}</p>
                              <p className="text-sm text-slate-600">{doctor.email} · {doctor.profile?.specialty || 'Profile not submitted'} · {status}</p>
                              {doctor.profile?.qualifications?.length > 0 && <p className="mt-1 text-xs text-slate-500">{doctor.profile.qualifications.join(' · ')}</p>}
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <select
                                aria-label={`Assign provider to Dr. ${doctor.firstName} ${doctor.lastName}`}
                                className="form-control min-w-56"
                                disabled={!doctor.profile || status === 'verified'}
                                onChange={(event) => setDoctorProviderIds((current) => ({ ...current, [doctor._id]: event.target.value }))}
                                value={doctorProviderIds[doctor._id] || doctor.profile?.providerId?._id || ''}
                              >
                                <option value="">Select verified clinic / hospital</option>
                                {eligibleProviders.map((provider) => <option key={provider._id} value={provider._id}>{provider.name} · {provider.type}</option>)}
                              </select>
                              {status !== 'verified' && (
                                <button className="btn-primary px-3 py-2" disabled={Boolean(doctorSavingId) || !doctor.profile} onClick={() => setDoctorVerification(doctor, 'verified')} type="button">
                                  {doctorSavingId === doctor._id ? 'Saving…' : 'Verify doctor'}
                                </button>
                              )}
                              {status !== 'rejected' && (
                                <button className="btn-secondary px-3 py-2" disabled={Boolean(doctorSavingId) || !doctor.profile} onClick={() => setDoctorVerification(doctor, 'rejected')} type="button">Reject</button>
                              )}
                              <button className="btn-secondary px-3 py-2" disabled={Boolean(busyId)} onClick={() => setUserStatus(doctor)} type="button">
                                {doctor.isActive ? 'Deactivate' : 'Reactivate'}
                              </button>
                            </div>
                          </div>
                          {doctor.profile?.providerId && <p className="mt-2 text-xs text-slate-500">Assigned: {doctor.profile.providerId.name} · {doctor.profile.providerId.verificationStatus}</p>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {section === 'providers' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-ink">Provider verification</h2>
                    <p className="mt-1 text-sm text-slate-600">Only verified active clinics and hospitals are available for doctor assignment.</p>
                  </div>
                  <label className="text-sm font-semibold text-slate-700" htmlFor="provider-status-filter">
                    Verification status
                    <select className="form-control mt-1 min-h-10" id="provider-status-filter" onChange={(event) => { setProviderStatusFilter(event.target.value); setProviderPage(1); setLoading(true); }} value={providerStatus}>
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </label>
                </div>
                <form className="mt-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={createProvider}>
                  <label className="text-sm font-semibold text-slate-700">Provider name<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setProviderDraft((current) => ({ ...current, name: event.target.value }))} required value={providerDraft.name} /></label>
                  <label className="text-sm font-semibold text-slate-700">Type<select className="form-control mt-1.5" onChange={(event) => setProviderDraft((current) => ({ ...current, type: event.target.value, managedBy: event.target.value === 'laboratory' ? current.managedBy : '' }))} value={providerDraft.type}>{['clinic', 'hospital', 'laboratory', 'pharmacy'].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
                  {providerDraft.type === 'laboratory' && (
                    <label className="text-sm font-semibold text-slate-700">Lab staff manager
                      <select className="form-control mt-1.5" onChange={(event) => setProviderDraft((current) => ({ ...current, managedBy: event.target.value }))} value={providerDraft.managedBy}>
                        <option value="">Assign later</option>
                        {data.labStaff.map((staff) => <option key={staff._id} value={staff._id}>{staff.firstName} {staff.lastName} · {staff.email}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="text-sm font-semibold text-slate-700">Street (optional)<input className="form-control mt-1.5" onChange={(event) => setProviderDraft((current) => ({ ...current, street: event.target.value }))} value={providerDraft.street} /></label>
                  <label className="text-sm font-semibold text-slate-700">City<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setProviderDraft((current) => ({ ...current, city: event.target.value }))} required value={providerDraft.city} /></label>
                  <label className="text-sm font-semibold text-slate-700">State<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setProviderDraft((current) => ({ ...current, state: event.target.value }))} required value={providerDraft.state} /></label>
                  <label className="text-sm font-semibold text-slate-700">Postal code<input className="form-control mt-1.5" maxLength={20} onChange={(event) => setProviderDraft((current) => ({ ...current, pincode: event.target.value }))} value={providerDraft.pincode} /></label>
                  <label className="text-sm font-semibold text-slate-700">Phone<input className="form-control mt-1.5" maxLength={20} onChange={(event) => setProviderDraft((current) => ({ ...current, phone: event.target.value }))} value={providerDraft.phone} /></label>
                  <label className="text-sm font-semibold text-slate-700">Email<input className="form-control mt-1.5" maxLength={150} onChange={(event) => setProviderDraft((current) => ({ ...current, email: event.target.value }))} type="email" value={providerDraft.email} /></label>
                  <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Description<input className="form-control mt-1.5" maxLength={500} onChange={(event) => setProviderDraft((current) => ({ ...current, description: event.target.value }))} value={providerDraft.description} /></label>
                  <div className="flex items-end"><button className="btn-primary" disabled={catalogSaving} type="submit">{catalogSaving ? 'Saving…' : 'Add pending provider'}</button></div>
                </form>
                {editingProvider && (
                  <form className="mt-4 grid gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={saveProviderEdit}>
                    <p className="font-bold text-ink sm:col-span-2 xl:col-span-4">Edit {editingProvider.name}</p>
                    <label className="text-sm font-semibold text-slate-700">Provider name<input className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, name: event.target.value }))} required value={editingProvider.name} /></label>
                    <label className="text-sm font-semibold text-slate-700">Type<select className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, type: event.target.value, managedBy: event.target.value === 'laboratory' ? current.managedBy : '' }))} value={editingProvider.type}>{['clinic', 'hospital', 'laboratory', 'pharmacy'].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
                    {editingProvider.type === 'laboratory' && (
                      <label className="text-sm font-semibold text-slate-700">Lab staff manager
                        <select className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, managedBy: event.target.value }))} value={editingProvider.managedBy}>
                          <option value="">Unassigned</option>
                          {data.labStaff.map((staff) => <option key={staff._id} value={staff._id}>{staff.firstName} {staff.lastName} · {staff.email}</option>)}
                        </select>
                      </label>
                    )}
                    <label className="text-sm font-semibold text-slate-700">Street<input className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, street: event.target.value }))} value={editingProvider.street} /></label>
                    <label className="text-sm font-semibold text-slate-700">City<input className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, city: event.target.value }))} required value={editingProvider.city} /></label>
                    <label className="text-sm font-semibold text-slate-700">State<input className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, state: event.target.value }))} required value={editingProvider.state} /></label>
                    <label className="text-sm font-semibold text-slate-700">Postal code<input className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, pincode: event.target.value }))} value={editingProvider.pincode} /></label>
                    <label className="text-sm font-semibold text-slate-700">Phone<input className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, phone: event.target.value }))} value={editingProvider.phone} /></label>
                    <div className="flex items-end gap-2"><button className="btn-primary" disabled={catalogSaving} type="submit">Save changes</button><button className="btn-secondary" onClick={() => setEditingProvider(null)} type="button">Cancel</button></div>
                  </form>
                )}
                {data.providers.length === 0 ? <p className="mt-4 text-sm text-slate-600">No providers match this verification status.</p> : (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {data.providers.map((provider) => (
                      <li className="flex flex-col gap-3 py-4 xl:flex-row xl:items-center xl:justify-between" key={provider._id}>
                        <div>
                          <p className="font-semibold text-ink">{provider.name}</p>
                          <p className="text-sm capitalize text-slate-600">{provider.type} · {provider.verificationStatus} · {provider.isActive ? 'active' : 'inactive'} · {[provider.address?.city, provider.address?.state].filter(Boolean).join(', ')}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button className="btn-secondary px-3 py-2" onClick={() => setEditingProvider({
                            _id: provider._id,
                            name: provider.name,
                            type: provider.type,
                            street: provider.address?.street || '',
                            city: provider.address?.city || '',
                            state: provider.address?.state || '',
                            pincode: provider.address?.pincode || '',
                            phone: provider.phone || '',
                            email: provider.email || '',
                            description: provider.description || '',
                            managedBy: provider.managedBy ? String(provider.managedBy._id || provider.managedBy) : '',
                          })} type="button">Edit</button>
                          <button className="btn-secondary px-3 py-2" disabled={Boolean(busyId)} onClick={() => setProviderActive(provider)} type="button">{provider.isActive ? 'Deactivate' : 'Reactivate'}</button>
                          {provider.verificationStatus !== 'verified' && <button className="btn-primary px-3 py-2" disabled={Boolean(busyId)} onClick={() => setProviderStatus(provider, 'verified')} type="button">{busyId === provider._id ? 'Saving…' : 'Verify'}</button>}
                          {provider.verificationStatus !== 'rejected' && <button className="btn-secondary px-3 py-2" disabled={Boolean(busyId)} onClick={() => setProviderStatus(provider, 'rejected')} type="button">Reject</button>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {data.providerPagination?.pages > 1 && (
                  <nav aria-label="Provider pages" className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    <button className="btn-secondary px-3 py-2" disabled={providerPage <= 1} onClick={() => { setProviderPage((page) => page - 1); setLoading(true); }} type="button"><ArrowLeft aria-hidden="true" size={15} /> Previous</button>
                    <span className="text-sm text-slate-600">Page {data.providerPagination.page} of {data.providerPagination.pages}</span>
                    <button className="btn-secondary px-3 py-2" disabled={providerPage >= data.providerPagination.pages} onClick={() => { setProviderPage((page) => page + 1); setLoading(true); }} type="button">Next <ArrowRight aria-hidden="true" size={15} /></button>
                  </nav>
                )}
              </section>
            )}

            {section === 'appointments' && (
              <section>
                <h2 className="text-lg font-bold text-ink">Appointment monitoring</h2>
                <form className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-5" onSubmit={(event) => { event.preventDefault(); setAppointmentPage(1); }}>
                  <label className="text-sm font-semibold text-slate-700">Status
                    <select className="form-control mt-1.5" onChange={(event) => setAppointmentFilters((current) => ({ ...current, status: event.target.value }))} value={appointmentFilters.status}>
                      <option value="">All statuses</option>
                      {['booked', 'confirmed', 'completed', 'cancelled', 'no_show'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold text-slate-700">Doctor
                    <select className="form-control mt-1.5" onChange={(event) => setAppointmentFilters((current) => ({ ...current, doctorId: event.target.value }))} value={appointmentFilters.doctorId}>
                      <option value="">All doctors</option>
                      {data.doctors.map((doctor) => <option key={doctor._id} value={doctor._id}>Dr. {doctor.firstName} {doctor.lastName}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold text-slate-700">Patient
                    <select className="form-control mt-1.5" onChange={(event) => setAppointmentFilters((current) => ({ ...current, patientId: event.target.value }))} value={appointmentFilters.patientId}>
                      <option value="">All patients</option>
                      {data.patients.map((patient) => <option key={patient._id} value={patient._id}>{patient.firstName} {patient.lastName}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold text-slate-700">From
                    <input className="form-control mt-1.5" onChange={(event) => setAppointmentFilters((current) => ({ ...current, from: event.target.value }))} type="date" value={appointmentFilters.from} />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">Through
                    <input className="form-control mt-1.5" onChange={(event) => setAppointmentFilters((current) => ({ ...current, to: event.target.value }))} type="date" value={appointmentFilters.to} />
                  </label>
                  <button className="btn-secondary sm:col-span-2 xl:col-span-5" type="submit"><Search aria-hidden="true" size={15} /> Apply filters</button>
                </form>
                <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Doctor</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Provider</th><th className="px-4 py-3">Status</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.appointments.map((appointment) => (
                        <tr key={appointment._id}>
                          <td className="px-4 py-3">{appointment.bookingDetails?.slotStartTime ? new Date(appointment.bookingDetails.slotStartTime).toLocaleString() : 'Unavailable'}</td>
                          <td className="px-4 py-3">Dr. {appointment.doctorId?.firstName} {appointment.doctorId?.lastName}</td>
                          <td className="px-4 py-3">{appointment.patientId?.firstName} {appointment.patientId?.lastName}</td>
                          <td className="px-4 py-3">{appointment.providerId?.name || '—'}</td>
                          <td className="px-4 py-3 capitalize">{appointment.status.replaceAll('_', ' ')}</td>
                        </tr>
                      ))}
                      {data.appointments.length === 0 && <tr><td className="px-4 py-6 text-slate-500" colSpan="5">No appointments match these filters.</td></tr>}
                    </tbody>
                  </table>
                </div>
                {data.appointmentPagination?.pages > 1 && <nav aria-label="Appointment pages" className="mt-4 flex items-center justify-between">
                  <button className="btn-secondary" disabled={appointmentPage <= 1} onClick={() => { setAppointmentPage((page) => page - 1); setLoading(true); }} type="button"><ArrowLeft aria-hidden="true" size={15} /> Previous</button>
                  <span className="text-sm text-slate-600">Page {data.appointmentPagination.page} of {data.appointmentPagination.pages}</span>
                  <button className="btn-secondary" disabled={appointmentPage >= data.appointmentPagination.pages} onClick={() => { setAppointmentPage((page) => page + 1); setLoading(true); }} type="button">Next <ArrowRight aria-hidden="true" size={15} /></button>
                </nav>}
              </section>
            )}

            {section === 'labs' && (
              <section>
                <h2 className="text-lg font-bold text-ink">Lab management</h2>
                <form className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3" onSubmit={createLabTest}>
                  <label className="text-sm font-semibold text-slate-700">Test name<input className="form-control mt-1.5" maxLength={120} onChange={(event) => setTestDraft((current) => ({ ...current, name: event.target.value }))} required value={testDraft.name} /></label>
                  <label className="text-sm font-semibold text-slate-700">Category<select className="form-control mt-1.5" onChange={(event) => setTestDraft((current) => ({ ...current, category: event.target.value }))} value={testDraft.category}>{['blood', 'urine', 'imaging', 'pathology', 'cardiology', 'neurology', 'other'].map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
                  <label className="text-sm font-semibold text-slate-700">Sample type<input className="form-control mt-1.5" onChange={(event) => setTestDraft((current) => ({ ...current, sampleType: event.target.value }))} value={testDraft.sampleType} /></label>
                  <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Description<input className="form-control mt-1.5" maxLength={1000} onChange={(event) => setTestDraft((current) => ({ ...current, description: event.target.value }))} value={testDraft.description} /></label>
                  <label className="text-sm font-semibold text-slate-700">Preparations<input className="form-control mt-1.5" maxLength={500} onChange={(event) => setTestDraft((current) => ({ ...current, preparations: event.target.value }))} value={testDraft.preparations} /></label>
                  <label className="text-sm font-semibold text-slate-700">Report turnaround<input className="form-control mt-1.5" onChange={(event) => setTestDraft((current) => ({ ...current, reportTurnaround: event.target.value }))} value={testDraft.reportTurnaround} /></label>
                  <div className="flex items-end"><button className="btn-primary" disabled={catalogSaving} type="submit">Add lab test</button></div>
                </form>
                <h3 className="mt-6 font-bold text-ink">Active test catalog</h3>
                {data.testCatalog.length === 0 ? <p className="mt-3 text-sm text-slate-600">No active lab tests.</p> : <ul className="mt-3 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white px-4">
                  {data.testCatalog.map((test) => <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" key={test._id}>
                    <div><p className="font-semibold text-ink">{test.name}</p><p className="text-xs capitalize text-slate-500">{test.category} · {test.sampleType || 'sample unspecified'}</p></div>
                    <button className="btn-secondary px-3 py-2 text-xs" disabled={catalogSaving} onClick={() => setLabTestActive(test, false)} type="button">Deactivate</button>
                  </li>)}
                </ul>}
                <h3 className="mt-8 font-bold text-ink">Lab bookings</h3>
                {data.labBookings.length === 0 ? <p className="mt-3 text-sm text-slate-600">No lab bookings found.</p> : <ul className="mt-3 space-y-2">
                  {data.labBookings.map((booking) => {
                    const nextStatuses = {
                      requested: ['confirmed', 'cancelled'],
                      confirmed: ['sample_collected', 'cancelled'],
                      sample_collected: ['processing'],
                      processing: ['report_ready'],
                    }[booking.status] || [];
                    return <li className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between" key={booking._id}>
                      <div><p className="font-semibold text-ink">{booking.testId?.name || booking.bookingDetails?.testName} · {booking.patientId?.firstName} {booking.patientId?.lastName}</p><p className="text-xs text-slate-500">{booking.labId?.name} · {booking.status.replaceAll('_', ' ')}</p></div>
                      {nextStatuses.length > 0 && <div className="flex gap-2">{nextStatuses.map((status) => <button className={status === 'cancelled' ? 'btn-secondary px-3 py-2 text-xs' : 'btn-primary px-3 py-2 text-xs'} disabled={Boolean(labStatusBusyId)} key={status} onClick={() => setLabBookingStatus(booking, status)} type="button">{labStatusBusyId === booking._id ? 'Saving…' : status.replaceAll('_', ' ')}</button>)}</div>}
                    </li>;
                  })}
                </ul>}
              </section>
            )}

            {section === 'medicines' && (
              <section>
                <h2 className="text-lg font-bold text-ink">Medicine catalog and pharmacy stock</h2>
                <form className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3" onSubmit={createMedicine}>
                  <label className="text-sm font-semibold text-slate-700">Brand name<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, brandName: event.target.value }))} required value={medicineDraft.brandName} /></label>
                  <label className="text-sm font-semibold text-slate-700">Generic name<input className="form-control mt-1.5" maxLength={100} onChange={(event) => setMedicineDraft((current) => ({ ...current, genericName: event.target.value }))} required value={medicineDraft.genericName} /></label>
                  <label className="text-sm font-semibold text-slate-700">Strength<input className="form-control mt-1.5" onChange={(event) => setMedicineDraft((current) => ({ ...current, strength: event.target.value }))} value={medicineDraft.strength} /></label>
                  <label className="text-sm font-semibold text-slate-700">Form<select className="form-control mt-1.5" onChange={(event) => setMedicineDraft((current) => ({ ...current, form: event.target.value }))} value={medicineDraft.form}>{['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'].map((form) => <option key={form} value={form}>{form}</option>)}</select></label>
                  <label className="text-sm font-semibold text-slate-700">Manufacturer<input className="form-control mt-1.5" onChange={(event) => setMedicineDraft((current) => ({ ...current, manufacturer: event.target.value }))} value={medicineDraft.manufacturer} /></label>
                  <label className="text-sm font-semibold text-slate-700">Category<input className="form-control mt-1.5" onChange={(event) => setMedicineDraft((current) => ({ ...current, category: event.target.value }))} value={medicineDraft.category} /></label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input checked={medicineDraft.requiresPrescription} onChange={(event) => setMedicineDraft((current) => ({ ...current, requiresPrescription: event.target.checked }))} type="checkbox" /> Prescription required</label>
                  <div className="flex items-end"><button className="btn-primary" disabled={catalogSaving} type="submit">Add medicine</button></div>
                </form>
                <h3 className="mt-6 font-bold text-ink">Active medicines</h3>
                {data.medicines.length === 0 ? <p className="mt-3 text-sm text-slate-600">No active medicines.</p> : <ul className="mt-3 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white px-4">
                  {data.medicines.map((medicine) => <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" key={medicine._id}>
                    <div><p className="font-semibold text-ink">{medicine.brandName} · {medicine.genericName}</p><p className="text-xs text-slate-500">{medicine.strength} · {medicine.form} · {medicine.requiresPrescription ? 'Prescription required' : 'Non-prescription'}</p></div>
                    <button className="btn-secondary px-3 py-2 text-xs" disabled={catalogSaving} onClick={() => setMedicineActive(medicine, false)} type="button">Deactivate</button>
                  </li>)}
                </ul>}
                <div className="mt-8 rounded-2xl border border-teal-200 bg-teal-50 p-5">
                  <h3 className="font-bold text-ink">Inventory and reservations</h3>
                  <p className="mt-1 text-sm text-slate-700">Current live inventory counts are included in overview analytics. Manage pharmacy-specific stock and reservation responses in the inventory workspace.</p>
                  <Link className="btn-primary mt-4" to="/pharmacy/inventory">Open inventory workspace</Link>
                </div>
              </section>
            )}

            {section === 'users' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-bold text-ink">User account status</h2>
                <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_180px_auto]" onSubmit={(event) => { event.preventDefault(); setUserPage(1); setUserFilters((current) => ({ ...current, q: userSearch.trim() })); }}>
                  <label className="sr-only" htmlFor="admin-user-search">Search users</label>
                  <input className="form-control" id="admin-user-search" onChange={(event) => setUserSearch(event.target.value)} placeholder="Search name or email" type="search" value={userSearch} />
                  <label className="sr-only" htmlFor="admin-user-role">Filter by role</label>
                  <select className="form-control" id="admin-user-role" onChange={(event) => { setUserPage(1); setUserFilters((current) => ({ ...current, role: event.target.value })); }} value={userFilters.role}>
                    <option value="">All roles</option>
                    {['patient', 'doctor', 'lab_staff', 'pharmacist', 'admin'].map((role) => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}
                  </select>
                  <label className="sr-only" htmlFor="admin-user-active">Filter by status</label>
                  <select className="form-control" id="admin-user-active" onChange={(event) => { setUserPage(1); setUserFilters((current) => ({ ...current, isActive: event.target.value })); }} value={userFilters.isActive}>
                    <option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option>
                  </select>
                  <button className="btn-secondary" type="submit"><Search aria-hidden="true" size={15} /> Search</button>
                </form>
                <ul className="mt-4 divide-y divide-slate-100">
                  {data.users.map((user) => {
                    let actionLabel = 'Reactivate';
                    if (user.isActive) actionLabel = 'Deactivate';
                    if (busyId === user._id) actionLabel = 'Saving…';

                    return (
                      <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" key={user._id}>
                        <div>
                          <p className="font-semibold text-ink">{user.firstName} {user.lastName}</p>
                          <p className="text-sm text-slate-600">{user.email} · {user.role.replaceAll('_', ' ')} · {user.isActive ? 'Active' : 'Inactive'}</p>
                        </div>
                        <button className="btn-secondary px-3 py-2" disabled={Boolean(busyId)} onClick={() => setUserStatus(user)} type="button">{actionLabel}</button>
                      </li>
                    );
                  })}
                  {data.users.length === 0 && <li className="py-6 text-sm text-slate-500">No users match these filters.</li>}
                </ul>
                {data.userPagination?.pages > 1 && (
                  <nav aria-label="User pages" className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    <button className="btn-secondary px-3 py-2" disabled={userPage <= 1} onClick={() => { setUserPage((page) => page - 1); setLoading(true); }} type="button"><ArrowLeft aria-hidden="true" size={15} /> Previous</button>
                    <span className="text-sm text-slate-600">Page {data.userPagination.page} of {data.userPagination.pages}</span>
                    <button className="btn-secondary px-3 py-2" disabled={userPage >= data.userPagination.pages} onClick={() => { setUserPage((page) => page + 1); setLoading(true); }} type="button">Next <ArrowRight aria-hidden="true" size={15} /></button>
                  </nav>
                )}
              </section>
            )}

            <button className="btn-secondary mt-6" onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }} type="button">
              <RefreshCw aria-hidden="true" size={16} /> Refresh dashboard
            </button>
          </main>
        </div>
      )}
    </div>
  );
}
