import { useEffect, useState } from 'react';
import {
  Activity, ArrowLeft, ArrowRight, BadgeCheck, Bell, Building2, CalendarDays,
  ChevronLeft, ChevronRight, ClipboardCheck, LayoutDashboard, Menu, Pill,
  RefreshCw, Search, Settings, ShieldCheck, Stethoscope, Users, X,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ErrorState, LoadingState } from '../components/PageStates.jsx';
import { LabReportVerificationPanel } from '../components/LabReportVerificationPanel.jsx';
import { Link } from 'react-router-dom';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

const initialData = {
  analytics: null,
  providers: [],
  labProviders: [],
  providerPagination: null,
  labStaff: [],
  pharmacyStaff: [],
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
  inventory: [],
  patients: [],
  purchaseRequests: [],
};

const adminSections = [
  ['overview', 'Overview', LayoutDashboard],
  ['users', 'User Management', Users],
  ['doctors', 'Doctor Verification', Stethoscope],
  ['appointments', 'Appointments', CalendarDays],
  ['labs', 'Lab Management', Building2],
  ['labbookings', 'Lab Bookings', ClipboardCheck],
  ['labreports', 'Lab Report Verification', BadgeCheck],
  ['providers', 'Pharmacy Management', Building2],
  ['medicines', 'Medicine Inventory', Pill],
  ['reports', 'Reports & Analytics', Activity],
  ['audit', 'Audit Logs', ShieldCheck],
  ['settings', 'Settings', Settings],
];

async function loadAllAdminPharmacyInventory() {
  const firstProviderResponse = await withAuthRefresh(() => api.get('/admin/providers', {
    params: { type: 'pharmacy', page: 1, limit: 100 },
  }));
  const firstProviderData = firstProviderResponse.data.data;
  const providerPages = await Promise.all(
    Array.from({ length: Math.max(0, firstProviderData.pagination.pages - 1) }, (_, index) =>
      withAuthRefresh(() => api.get('/admin/providers', {
        params: { type: 'pharmacy', page: index + 2, limit: 100 },
      }))
    )
  );
  const pharmacies = [
    ...firstProviderData.providers,
    ...providerPages.flatMap((response) => response.data.data.providers),
  ];

  const inventoryByPharmacy = await Promise.all(pharmacies.map(async (pharmacy) => {
    const firstInventoryResponse = await withAuthRefresh(() => api.get('/inventory/pharmacy', {
      params: { pharmacyId: pharmacy._id, page: 1, limit: 100 },
    }));
    const firstInventoryData = firstInventoryResponse.data.data;
    const inventoryPages = await Promise.all(
      Array.from({ length: Math.max(0, firstInventoryData.pagination.pages - 1) }, (_, index) =>
        withAuthRefresh(() => api.get('/inventory/pharmacy', {
          params: { pharmacyId: pharmacy._id, page: index + 2, limit: 100 },
        }))
      )
    );
    return [
      ...firstInventoryData.items,
      ...inventoryPages.flatMap((response) => response.data.data.items),
    ].map((item) => ({
      ...item,
      pharmacyId: { _id: pharmacy._id, name: pharmacy.name },
    }));
  }));
  return inventoryByPharmacy.flat();
}

async function loadAllMedicines() {
  const firstResponse = await withAuthRefresh(() => api.get('/medicines/search', { params: { page: 1, limit: 100 } }));
  const firstData = firstResponse.data.data;
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, firstData.pagination.pages - 1) }, (_, index) =>
      withAuthRefresh(() => api.get('/medicines/search', { params: { page: index + 2, limit: 100 } }))
    )
  );
  return [
    ...firstData.medicines,
    ...remainingPages.flatMap((response) => response.data.data.medicines),
  ];
}

function getPharmacyInventorySummary(inventory) {
  const summaries = new Map();
  inventory.forEach((item) => {
    const pharmacyId = item.pharmacyId?._id || 'unknown';
    const summary = summaries.get(pharmacyId) || {
      id: pharmacyId,
      name: item.pharmacyId?.name || 'Unknown pharmacy',
      inventoryCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      reservedQuantity: 0,
    };
    summary.inventoryCount += 1;
    summary.reservedQuantity += item.reservedQuantity || 0;
    if (item.availableQuantity <= 0) summary.outOfStockCount += 1;
    else if (item.availableQuantity <= item.lowStockThreshold) summary.lowStockCount += 1;
    summaries.set(pharmacyId, summary);
  });
  return [...summaries.values()].sort((first, second) => first.name.localeCompare(second.name));
}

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentDate] = useState(() => new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }));
  const [doctorProviderIds, setDoctorProviderIds] = useState({});
  const [doctorRejectionReasons, setDoctorRejectionReasons] = useState({});
  const [doctorSavingId, setDoctorSavingId] = useState('');
  const [appointmentPage, setAppointmentPage] = useState(1);
  const [appointmentFilters, setAppointmentFilters] = useState({ status: '', doctorId: '', patientId: '', from: '', to: '' });
  const [providerDraft, setProviderDraft] = useState({ name: '', type: 'clinic', street: '', city: '', state: '', pincode: '', phone: '', email: '', description: '', managedBy: '' });
  const [editingProvider, setEditingProvider] = useState(null);
  const [catalogSaving, setCatalogSaving] = useState(false);
  const pharmacyInventorySummary = getPharmacyInventorySummary(data.inventory);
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
          pharmacyStaffResponse,
          auditResponse,
          doctorsResponse,
          verifiedProvidersResponse,
          appointmentsResponse,
          patientsResponse,
          labBookingsResponse,
          medicines,
          inventory,
          labProvidersResponse,
          purchaseRequestsResponse,
        ] = await Promise.all([
          withAuthRefresh(() => api.get('/admin/analytics')),
          withAuthRefresh(() => api.get('/admin/providers', {
            params: { verificationStatus: providerStatus, page: providerPage, limit: 10 },
          })),
          withAuthRefresh(() => api.get('/admin/users', { params: userQuery })),
          withAuthRefresh(() => api.get('/admin/users', {
            params: { role: 'lab_staff', isActive: 'true', page: 1, limit: 100 },
          })),
          withAuthRefresh(() => api.get('/admin/users', {
            params: { role: 'pharmacist', isActive: 'true', page: 1, limit: 100 },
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
          loadAllMedicines(),
          loadAllAdminPharmacyInventory(),
          withAuthRefresh(() => api.get('/admin/providers', {
            params: { type: 'laboratory', page: 1, limit: 100 },
          })),
          withAuthRefresh(() => api.get('/admin/purchase-requests', { params: { page: 1, limit: 50 } })),
        ]);

        if (!active) return;
        const labProviders = labProvidersResponse.data.data.providers;
        const labTestResponses = await Promise.all(labProviders.map((lab) =>
          api.get('/labs/tests', { params: { labId: lab._id, page: 1, limit: 100 } })
        ));
        if (!active) return;
        const testCatalog = labTestResponses.flatMap((response, index) =>
          response.data.data.tests.map((test) => ({
            ...test,
            labId: labProviders[index]._id,
            labName: labProviders[index].name,
          }))
        );

        setData({
          analytics: analyticsResponse.data.data,
          providers: providersResponse.data.data.providers,
          providerPagination: providersResponse.data.data.pagination,
          labStaff: labStaffResponse.data.data.users,
          pharmacyStaff: pharmacyStaffResponse.data.data.users,
          users: usersResponse.data.data.users,
          userPagination: usersResponse.data.data.pagination,
          logs: auditResponse.data.data.logs,
          doctors: doctorsResponse.data.data.doctors,
          verifiedProviders: verifiedProvidersResponse.data.data.providers,
          appointments: appointmentsResponse.data.data.appointments,
          appointmentPagination: appointmentsResponse.data.data.pagination,
          labBookings: labBookingsResponse.data.data.bookings,
          testCatalog,
          labProviders,
          medicines,
          inventory,
          patients: patientsResponse.data.data.users,
          purchaseRequests: purchaseRequestsResponse.data.data.requests || [],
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

  async function reviewPurchaseRequest(requestId, status) {
    setBusyId(requestId);
    setActionError('');
    setActionNotice('');
    try {
      const reviewNote = status === 'rejected'
        ? (window.prompt('Enter rejection note for pharmacy staff:') || '').trim()
        : 'Approved for replenishment';
      if (status === 'rejected' && reviewNote.length < 3) {
        setActionError('A rejection note of at least 3 characters is required.');
        setBusyId('');
        return;
      }
      await withAuthRefresh(() => api.patch(`/admin/purchase-requests/${requestId}/review`, { status, reviewNote }));
      setActionNotice(`Purchase request ${status}.`);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Could not review purchase request.'));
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
    const reason = doctorRejectionReasons[doctor._id]?.trim();
    if (status === 'rejected' && reason?.length < 3) {
      setActionError('Enter a rejection reason of at least 3 characters.');
      return;
    }
    setDoctorSavingId(doctor._id);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/admin/doctors/${doctor._id}/verification`, {
        status,
        ...(status === 'verified' ? { providerId } : {}),
        ...(status === 'rejected' ? { reason } : {}),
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
        managedBy: ['laboratory', 'pharmacy'].includes(providerDraft.type) && providerDraft.managedBy ? providerDraft.managedBy : undefined,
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
        managedBy: ['laboratory', 'pharmacy'].includes(editingProvider.type) && editingProvider.managedBy ? editingProvider.managedBy : null,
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

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileMenuOpen && (
        <button aria-label="Close navigation overlay" className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={() => setMobileMenuOpen(false)} type="button" />
      )}
      <aside className={`${sidebarCollapsed ? 'lg:w-[84px]' : 'lg:w-[248px]'} fixed bottom-0 left-0 top-0 z-50 flex w-[280px] -translate-x-full flex-col border-r border-slate-200 bg-[#102a43] text-white transition-all duration-200 lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : ''}`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <button className="flex items-center gap-3 text-left" onClick={() => setSection('overview')} type="button">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500 text-white"><ShieldCheck size={21} /></span>
            {!sidebarCollapsed && <span><span className="block text-lg font-bold leading-tight">CareSync</span><span className="block text-[11px] font-medium text-slate-300">Healthcare Administration</span></span>}
          </button>
          <button className="text-slate-300 lg:hidden" onClick={() => setMobileMenuOpen(false)} type="button"><X size={20} /></button>
        </div>
        <nav aria-label="Admin dashboard" className="flex-1 space-y-1 overflow-y-auto p-3">
          {adminSections.map(([id, label, Icon]) => (
            <button
              aria-current={section === id ? 'page' : undefined}
              className={`flex w-full items-center rounded-xl px-3 py-3 text-sm font-semibold transition ${sidebarCollapsed ? 'justify-center' : 'gap-3'} ${section === id ? 'bg-teal-500 text-white shadow-sm' : 'text-slate-300 hover:bg-white/8 hover:text-white'}`}
              key={id}
              onClick={() => { setSection(id); setMobileMenuOpen(false); }}
              title={sidebarCollapsed ? label : undefined}
              type="button"
            >
              <Icon aria-hidden="true" className="shrink-0" size={18} />
              {!sidebarCollapsed && <span>{label}</span>}
            </button>
          ))}
        </nav>
        <button
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-12 items-center justify-center border-t border-white/10 text-slate-300 hover:text-white lg:flex"
          onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          type="button"
        >
          {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </aside>

      <div className={`min-h-screen transition-[padding] ${sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[248px]'}`}>
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 xl:px-8">
          <div className="flex items-center gap-3">
            <button aria-label="Open navigation" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden" onClick={() => setMobileMenuOpen(true)} type="button"><Menu size={20} /></button>
            <div>
              <p className="text-lg font-bold text-[#102a43] sm:text-xl">Welcome back, Admin</p>
              <p className="hidden text-xs text-slate-500 sm:block">{currentDate}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button aria-label="Search" className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm text-slate-500 md:flex" onClick={() => setSection('users')} type="button"><Search size={16} /><span>Search users</span></button>
            <button aria-label="Notifications" className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600" type="button"><Bell size={18} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-rose-500" /></button>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
          <div className="mb-6">
            <p className="text-sm font-semibold text-teal-700">{adminSections.find(([id]) => id === section)?.[1]}</p>
            <p className="mt-1 text-sm text-slate-500">Monitor CareSync operations and platform activity.</p>
          </div>
      {actionError && <p className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
      {actionNotice && <p className="mb-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">{actionNotice}</p>}
      {loading && <LoadingState label="Loading administrator data" />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setError(''); setLoading(true); setReloadKey((key) => key + 1); }} />
      )}
      {!loading && !error && (
        <div className="min-w-0">
            {section === 'overview' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Total Patients', data.analytics.patients, Users, 'Registered patient accounts', 'users'],
                    ['Total Doctors', data.analytics.doctors, Stethoscope, 'Doctors on the platform', 'doctors'],
                    ['Total Appointments', data.analytics.appointments, CalendarDays, 'All appointment records', 'appointments'],
                    ['Pending Verifications', data.analytics.pendingDoctors, BadgeCheck, 'Doctor applications awaiting review', 'doctors'],
                    ['Lab Bookings', data.analytics.labBookings, ClipboardCheck, 'All diagnostic bookings', 'labs'],
                    ['Registered Labs', data.analytics.registeredLabs || 0, Building2, 'Laboratories in the directory', 'providers'],
                    ['Registered Pharmacies', data.analytics.pharmacies, Building2, 'Pharmacy providers', 'providers'],
                    ['Active Users', data.analytics.activeUsers || 0, Activity, 'Currently active accounts', 'users'],
                  ].map(([label, count, Icon, description, target]) => (
                    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.05)]" key={label}>
                      <div className="flex items-start justify-between">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-800"><Icon size={19} /></span>
                        <button aria-label={`View ${label}`} className="text-slate-400 hover:text-teal-700" onClick={() => setSection(target)} type="button"><ArrowRight size={17} /></button>
                      </div>
                      <p className="mt-5 text-sm font-medium text-slate-500">{label}</p>
                      <p className="mt-1 text-3xl font-bold tracking-tight text-[#102a43]">{count}</p>
                      <p className="mt-2 text-xs leading-5 text-slate-400">{description}</p>
                    </article>
                  ))}
                </div>
                {(() => {
                  const appointmentTrend = (data.analytics.appointmentTrends || []).map((point) => ({ date: point._id.slice(5), appointments: point.count }));
                  const patientMap = new Map((data.analytics.patientTrends || []).map((point) => [point._id, point.count]));
                  const doctorMap = new Map((data.analytics.doctorTrends || []).map((point) => [point._id, point.count]));
                  const growthDates = Array.from(new Set([
                    ...(data.analytics.patientTrends || []).map((point) => point._id),
                    ...(data.analytics.doctorTrends || []).map((point) => point._id),
                  ])).sort();
                  const growthTrend = growthDates.map((date) => ({ date: date.slice(5), patients: patientMap.get(date) || 0, doctors: doctorMap.get(date) || 0 }));
                  const labTrend = (data.analytics.labTrends || []).map((point) => ({ date: point._id.slice(5), bookings: point.count }));
                  const statusMap = data.analytics.appointmentStatuses || {};
                  const appointmentStatusData = [
                    ['booked', 'Pending'],
                    ['confirmed', 'Confirmed'],
                    ['completed', 'Completed'],
                    ['cancelled', 'Cancelled'],
                    ['no_show', 'Rejected'],
                  ].map(([key, name]) => ({ name, value: statusMap[key] || 0 })).filter((item) => item.value > 0);
                  const pieColors = ['#38bdf8', '#14b8a6', '#2563eb', '#f43f5e', '#94a3b8'];
                  return (
                    <section className="mt-6 grid gap-4 xl:grid-cols-2">
                      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between"><div><h3 className="font-bold text-[#102a43]">Appointment Analytics</h3><p className="mt-1 text-xs text-slate-500">Last 30 days</p></div></div>
                        {appointmentTrend.length === 0 ? <div className="mt-5 grid h-64 place-items-center text-sm text-slate-500">No appointments in the last 30 days.</div> :
                          <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={appointmentTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="appointments" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3, fill: '#0f766e' }} /></LineChart></ResponsiveContainer></div>}
                      </article>
                      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div><h3 className="font-bold text-[#102a43]">User Growth</h3><p className="mt-1 text-xs text-slate-500">Patient and doctor registrations</p></div>
                        {growthTrend.length === 0 ? <div className="mt-5 grid h-64 place-items-center text-sm text-slate-500">No registrations in the last 30 days.</div> :
                          <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={growthTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="patients" fill="#2563eb" radius={[4, 4, 0, 0]} /><Bar dataKey="doctors" fill="#14b8a6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>}
                      </article>
                      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div><h3 className="font-bold text-[#102a43]">Appointment Status</h3><p className="mt-1 text-xs text-slate-500">Current distribution</p></div>
                        {appointmentStatusData.length === 0 ? <div className="mt-5 grid h-64 place-items-center text-sm text-slate-500">No appointment status data.</div> :
                          <div className="mt-4 flex h-64 items-center"><div className="h-full w-1/2"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={appointmentStatusData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2}>{appointmentStatusData.map((item, index) => <Cell fill={pieColors[index]} key={item.name} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div><ul className="w-1/2 space-y-3">{appointmentStatusData.map((item, index) => <li className="flex items-center justify-between gap-3 text-sm" key={item.name}><span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ background: pieColors[index] }} />{item.name}</span><strong className="text-[#102a43]">{item.value}</strong></li>)}</ul></div>}
                      </article>
                      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div><h3 className="font-bold text-[#102a43]">Lab Booking Analytics</h3><p className="mt-1 text-xs text-slate-500">Last 30 days</p></div>
                        {labTrend.length === 0 ? <div className="mt-5 grid h-64 place-items-center text-sm text-slate-500">No lab bookings in the last 30 days.</div> :
                          <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={labTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="bookings" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3, fill: '#2563eb' }} /></LineChart></ResponsiveContainer></div>}
                      </article>
                    </section>
                  );
                })()}
                <section className="mt-6 grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
                  <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between"><h3 className="font-bold text-[#102a43]">Pending Tasks</h3><ClipboardCheck className="text-slate-400" size={18} /></div>
                    <div className="mt-4 divide-y divide-slate-100">
                      {[
                        ['Doctor verifications', data.analytics.pendingDoctors, 'Review professional applications', 'doctors'],
                        ['Pending appointments', data.analytics.pendingAppointments || 0, 'Appointments requiring monitoring', 'appointments'],
                        ['Pending lab bookings', (data.labBookings || []).filter((booking) => booking.status === 'requested').length, 'Requested diagnostic bookings', 'labs'],
                        ['Low-stock medicines', data.analytics.lowStockItems, 'Inventory records at or below threshold', 'medicines'],
                      ].map(([label, count, description, target]) => (
                        <button className="flex w-full items-center justify-between gap-4 py-3 text-left" key={label} onClick={() => setSection(target)} type="button">
                          <span><span className="block text-sm font-semibold text-slate-800">{label}</span><span className="mt-0.5 block text-xs text-slate-500">{description}</span></span>
                          <span className="grid h-8 min-w-8 place-items-center rounded-lg bg-slate-100 px-2 text-sm font-bold text-[#102a43]">{count}</span>
                        </button>
                      ))}
                    </div>
                  </article>
                  <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between"><div><h3 className="font-bold text-[#102a43]">Recent Appointments</h3><p className="mt-1 text-xs text-slate-500">Latest platform appointments</p></div><button className="text-sm font-semibold text-teal-700" onClick={() => setSection('appointments')} type="button">View all</button></div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[620px] text-left text-sm">
                        <thead className="text-xs uppercase text-slate-400"><tr><th className="pb-3">Patient</th><th className="pb-3">Doctor</th><th className="pb-3">Date</th><th className="pb-3">Status</th><th className="pb-3"></th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.appointments.slice(0, 5).map((appointment) => (
                            <tr key={appointment._id}>
                              <td className="py-3 font-semibold text-slate-800">{appointment.patientId?.firstName} {appointment.patientId?.lastName}</td>
                              <td className="py-3 text-slate-600">Dr. {appointment.doctorId?.firstName} {appointment.doctorId?.lastName}</td>
                              <td className="py-3 text-slate-600">{appointment.bookingDetails?.slotStartTime ? new Date(appointment.bookingDetails.slotStartTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Unavailable'}</td>
                              <td className="py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700">{String(appointment.status).replaceAll('_', ' ')}</span></td>
                              <td className="py-3 text-right"><button aria-label="View appointments" className="text-teal-700" onClick={() => setSection('appointments')} type="button"><ArrowRight size={16} /></button></td>
                            </tr>
                          ))}
                          {data.appointments.length === 0 && <tr><td className="py-8 text-center text-slate-500" colSpan="5">No appointments available.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </article>
                </section>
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
                                <div className="flex min-w-64 flex-col gap-2">
                                  <input
                                    className="form-control"
                                    maxLength={500}
                                    onChange={(event) => setDoctorRejectionReasons((current) => ({ ...current, [doctor._id]: event.target.value }))}
                                    placeholder="Required rejection reason"
                                    value={doctorRejectionReasons[doctor._id] || ''}
                                  />
                                  <button className="btn-secondary px-3 py-2" disabled={Boolean(doctorSavingId) || !doctor.profile} onClick={() => setDoctorVerification(doctor, 'rejected')} type="button">Reject</button>
                                </div>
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
                  <label className="text-sm font-semibold text-slate-700">Type<select className="form-control mt-1.5" onChange={(event) => setProviderDraft((current) => ({ ...current, type: event.target.value, managedBy: '' }))} value={providerDraft.type}>{['clinic', 'hospital', 'laboratory', 'pharmacy'].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
                  {['laboratory', 'pharmacy'].includes(providerDraft.type) && (
                    <label className="text-sm font-semibold text-slate-700">{providerDraft.type === 'laboratory' ? 'Lab staff manager' : 'Pharmacy Staff manager'}
                      <select className="form-control mt-1.5" onChange={(event) => setProviderDraft((current) => ({ ...current, managedBy: event.target.value }))} value={providerDraft.managedBy}>
                        <option value="">Assign later</option>
                        {(providerDraft.type === 'laboratory' ? data.labStaff : data.pharmacyStaff).map((staff) => <option key={staff._id} value={staff._id}>{staff.firstName} {staff.lastName} · {staff.email}</option>)}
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
                    <label className="text-sm font-semibold text-slate-700">Type<select className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, type: event.target.value, managedBy: '' }))} value={editingProvider.type}>{['clinic', 'hospital', 'laboratory', 'pharmacy'].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
                    {['laboratory', 'pharmacy'].includes(editingProvider.type) && (
                      <label className="text-sm font-semibold text-slate-700">{editingProvider.type === 'laboratory' ? 'Lab staff manager' : 'Pharmacy Staff manager'}
                        <select className="form-control mt-1.5" onChange={(event) => setEditingProvider((current) => ({ ...current, managedBy: event.target.value }))} value={editingProvider.managedBy}>
                          <option value="">Unassigned</option>
                          {(editingProvider.type === 'laboratory' ? data.labStaff : data.pharmacyStaff).map((staff) => <option key={staff._id} value={staff._id}>{staff.firstName} {staff.lastName} · {staff.email}</option>)}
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

            {(section === 'labs' || section === 'labbookings') && (
              <section>
                <h2 className="text-lg font-bold text-ink">{section === 'labs' ? 'Lab management' : 'Lab bookings'}</h2>
                {section === 'labs' && (
                  <>
                    <p className="mt-1 text-sm text-slate-600">View registered laboratories and their active test offerings. Test details are read-only for administrators.</p>
                    {data.labProviders.length === 0 ? <p className="mt-4 text-sm text-slate-600">No laboratories are registered.</p> : (
                      <div className="mt-4 space-y-4">
                        {data.labProviders.map((lab) => {
                          const tests = data.testCatalog.filter((test) => test.labId === lab._id);
                          return (
                            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={lab._id}>
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div><h3 className="font-bold text-ink">{lab.name}</h3><p className="mt-1 text-xs capitalize text-slate-500">{lab.verificationStatus} · {lab.isActive ? 'active' : 'inactive'} · {[lab.address?.city, lab.address?.state].filter(Boolean).join(', ')}</p></div>
                                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{tests.length} active tests</span>
                              </div>
                              {tests.length === 0 ? <p className="mt-4 text-sm text-slate-500">No active tests listed.</p> : (
                                <ul className="mt-3 divide-y divide-slate-100">
                                  {tests.map((test) => <li className="py-3" key={test._id}>
                                    <p className="font-semibold text-slate-800">{test.name}</p>
                                    <p className="mt-1 text-xs capitalize text-slate-500">{test.category} · {test.sampleType || 'Sample unspecified'} · {test.reportTurnaround || 'Turnaround unspecified'}</p>
                                    {test.description && <p className="mt-1 text-sm text-slate-600">{test.description}</p>}
                                  </li>)}
                                </ul>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
                {section === 'labbookings' && data.labBookings.length === 0 ? <p className="mt-4 text-sm text-slate-600">No lab bookings found.</p> : section === 'labbookings' && <ul className="mt-4 space-y-2">
                  {data.labBookings.map((booking) => {
                    return <li className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between" key={booking._id}>
                      <div><p className="font-semibold text-ink">{booking.testId?.name || booking.bookingDetails?.testName} · {booking.patientId?.firstName} {booking.patientId?.lastName}</p><p className="text-xs text-slate-500">{booking.labId?.name} · {booking.status.replaceAll('_', ' ')}</p></div>
                      <span className="text-xs font-semibold capitalize text-slate-500">Monitoring only</span>
                    </li>;
                  })}
                </ul>}
              </section>
            )}

            {section === 'labreports' && <LabReportVerificationPanel />}

            {section === 'medicines' && (
              <section>
                <h2 className="text-lg font-bold text-ink">Medicine catalog and pharmacy inventory</h2>
                <p className="mt-1 text-sm text-slate-600">Read-only monitoring across registered pharmacies. Pharmacy Staff manage catalog details, prices, and stock for their assigned location.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Active catalog entries', data.medicines.length],
                    ['Inventory records', data.inventory.length],
                    ['Low-stock items', data.inventory.filter((item) => item.availableQuantity > 0 && item.availableQuantity <= item.lowStockThreshold).length],
                    ['Out-of-stock items', data.inventory.filter((item) => item.availableQuantity <= 0).length],
                  ].map(([label, value]) => <div className="rounded-xl border border-slate-200 bg-white p-4" key={label}><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-bold text-ink">{value}</p></div>)}
                </div>
                <h3 className="mt-6 font-bold text-ink">Active medicines</h3>
                {data.medicines.length === 0 ? <p className="mt-3 text-sm text-slate-600">No active medicines.</p> : <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {data.medicines.map((medicine) => <li className="rounded-xl border border-slate-200 bg-white p-4" key={medicine._id}>
                    <p className="font-semibold text-ink">{medicine.brandName} · {medicine.genericName}</p>
                    <p className="mt-1 text-xs capitalize text-slate-500">{medicine.strength || 'No strength'} · {medicine.form} · {medicine.requiresPrescription ? 'Prescription required' : 'Non-prescription'}</p>
                    <p className="mt-1 text-xs text-slate-500">{medicine.pharmacyId?.name || 'Shared catalog entry'}</p>
                  </li>)}
                </ul>}
                <h3 className="mt-8 font-bold text-ink">Pharmacy inventory overview</h3>
                {pharmacyInventorySummary.length > 0 && (
                  <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {pharmacyInventorySummary.map((summary) => (
                      <article className="rounded-xl border border-slate-200 bg-white p-4" key={summary.id}>
                        <h4 className="font-semibold text-ink">{summary.name}</h4>
                        <p className="mt-1 text-xs text-slate-600">{summary.inventoryCount} inventory items · {summary.reservedQuantity} units reserved</p>
                        <p className="mt-1 text-xs text-slate-600">{summary.lowStockCount} low stock · {summary.outOfStockCount} out of stock</p>
                      </article>
                    ))}
                  </div>
                )}
                {data.inventory.length === 0 ? <p className="mt-3 text-sm text-slate-600">No pharmacy inventory records are available.</p> : (
                  <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                    <table className="w-full min-w-[700px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Medicine</th><th className="px-4 py-3">Pharmacy</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Reserved</th><th className="px-4 py-3">Status</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.inventory.map((item) => (
                          <tr key={item._id}>
                            <td className="px-4 py-3">{item.medicineId?.brandName || 'Unknown'}</td>
                            <td className="px-4 py-3">{item.pharmacyId?.name || 'Unknown pharmacy'}</td>
                            <td className="px-4 py-3">{item.availableQuantity}</td>
                            <td className="px-4 py-3">{item.reservedQuantity}</td>
                            <td className="px-4 py-3 capitalize">{item.availableQuantity <= 0 ? 'Out of stock' : item.availableQuantity <= item.lowStockThreshold ? 'Low stock' : item.isStale ? 'Confirmation needed' : 'In stock'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="mt-8 rounded-2xl border border-teal-200 bg-teal-50 p-5">
                  <h3 className="font-bold text-ink">Inventory and reservations</h3>
                  <p className="mt-1 text-sm text-slate-700">Review inventory history and reservation activity across registered pharmacies. Only Pharmacy Staff can modify stock or respond to reservations.</p>
                  <Link className="btn-primary mt-4" to="/pharmacy/inventory">Open monitoring workspace</Link>
                </div>
                <h3 className="mt-8 font-bold text-ink">Pharmacy purchase requests</h3>
                {data.purchaseRequests.length === 0 ? <p className="mt-3 text-sm text-slate-600">No pharmacy purchase requests submitted yet.</p> : (
                  <ul className="mt-3 space-y-3">
                    {data.purchaseRequests.map((reqItem) => (
                      <li className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between" key={reqItem._id}>
                        <div>
                          <p className="font-semibold text-ink">{reqItem.pharmacyId?.name || 'Pharmacy'} · {reqItem.items?.length || 0} item(s) · <span className="capitalize">{reqItem.status}</span></p>
                          <p className="text-xs text-slate-600">{(reqItem.items || []).map((i) => `${i.medicineName} (${i.requestedQuantity})`).join(', ')}</p>
                          {reqItem.notes && <p className="mt-1 text-xs text-slate-500">Note: {reqItem.notes}</p>}
                        </div>
                        {reqItem.status === 'pending' && (
                          <div className="flex flex-wrap gap-2">
                            <button className="btn-primary px-3 py-1.5 text-xs" disabled={busyId === reqItem._id} onClick={() => reviewPurchaseRequest(reqItem._id, 'approved')} type="button">Approve</button>
                            <button className="btn-secondary border-rose-200 px-3 py-1.5 text-xs text-rose-800" disabled={busyId === reqItem._id} onClick={() => reviewPurchaseRequest(reqItem._id, 'rejected')} type="button">Reject</button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {section === 'audit' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-bold text-ink">Audit logs</h2>
                <p className="mt-1 text-sm text-slate-600">Backend-recorded administrative activity. Records are read-only.</p>
                {data.logs.length === 0 ? <p className="mt-5 text-sm text-slate-600">No audit records found.</p> : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[700px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Timestamp</th><th className="px-4 py-3">Admin</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Resource</th><th className="px-4 py-3">Status</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.logs.map((log) => (
                          <tr key={log._id}>
                            <td className="px-4 py-3">{new Date(log.createdAt).toLocaleString()}</td>
                            <td className="px-4 py-3">{log.actorId ? `${log.actorId.firstName} ${log.actorId.lastName}` : 'System'}</td>
                            <td className="px-4 py-3">{log.action}</td>
                            <td className="px-4 py-3">{log.resourceType || '—'}{log.resourceId ? ` · ${String(log.resourceId).slice(-8)}` : ''}</td>
                            <td className="px-4 py-3">{log.success ? 'Success' : 'Failure'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {section === 'reports' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-bold text-ink">Reports and analytics</h2>
                <p className="mt-1 text-sm text-slate-600">Operational summaries generated from live MongoDB records.</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    ['Users', data.analytics.users],
                    ['Appointments', data.analytics.appointments],
                    ['Lab bookings', data.analytics.labBookings],
                    ['Pending doctors', data.analytics.pendingDoctors],
                    ['Verified doctors', data.analytics.verifiedDoctors],
                    ['Pharmacies', data.analytics.pharmacies],
                    ['Inventory records', data.analytics.inventoryItems],
                    ['Low stock records', data.analytics.lowStockItems],
                  ].map(([label, value]) => (
                    <article className="rounded-xl border border-slate-200 bg-slate-50 p-4" key={label}>
                      <p className="text-sm text-slate-600">{label}</p>
                      <p className="mt-1 text-xl font-bold text-ink">{value}</p>
                    </article>
                  ))}
                </div>
                <button
                  className="btn-primary mt-5"
                  onClick={() => {
                    const rows = [
                      ['metric', 'value'],
                      ['users', data.analytics.users],
                      ['appointments', data.analytics.appointments],
                      ['labBookings', data.analytics.labBookings],
                      ['pendingDoctors', data.analytics.pendingDoctors],
                      ['verifiedDoctors', data.analytics.verifiedDoctors],
                      ['pharmacies', data.analytics.pharmacies],
                      ['inventoryItems', data.analytics.inventoryItems],
                      ['lowStockItems', data.analytics.lowStockItems],
                    ];
                    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');
                    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
                    const anchor = document.createElement('a');
                    anchor.href = url;
                    anchor.download = 'caresync-admin-report.csv';
                    anchor.click();
                    URL.revokeObjectURL(url);
                  }}
                  type="button"
                >
                  Export CSV
                </button>
              </section>
            )}

            {section === 'settings' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-ink">Admin Settings</h2>
                <p className="mt-1 text-sm text-slate-600">Manage your own account profile and notification preferences.</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <Link className="rounded-xl border border-slate-200 p-4 hover:border-teal-200 hover:bg-teal-50/40" to="/profile"><strong className="block text-sm text-ink">Account profile</strong><span className="mt-1 block text-xs text-slate-500">Update your personal profile details.</span></Link>
                  <Link className="rounded-xl border border-slate-200 p-4 hover:border-teal-200 hover:bg-teal-50/40" to="/notifications"><strong className="block text-sm text-ink">Notifications</strong><span className="mt-1 block text-xs text-slate-500">Review platform notifications.</span></Link>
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
        </div>
      )}
        </main>
      </div>
    </div>
  );
}
