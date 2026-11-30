import { useEffect, useState } from 'react';
import {
  Activity, ArrowLeft, ArrowRight, BadgeCheck, Bell, Building2, CalendarDays,
  ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, LayoutDashboard, LogOut, Menu, Pill,
  RefreshCw, Search, Settings, ShieldCheck, Stethoscope, Users, X,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ErrorState, LoadingState } from '../components/PageStates.jsx';
import { LabReportVerificationPanel } from '../components/LabReportVerificationPanel.jsx';
import { AdminClinicManagementSection } from '../components/AdminClinicManagementSection.jsx';
import { ThemeToggle } from '../components/ThemeToggle.jsx';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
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
  ['clinics', 'Clinic & Hospital Management', Building2],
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

function adminFullName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Admin';
}

export function AdminDashboardPage({ theme, onToggleTheme }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(initialData);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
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
  const adminName = adminFullName(user);
  const adminInitials = adminName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();

  async function handleLogout() {
    try {
      await logout();
      navigate('/', { replace: true });
    } catch {
      setActionError('We could not log you out. Please try again.');
    }
  }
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
    <div className="cs-portal-root">
      {mobileMenuOpen && (
        <button aria-label="Close navigation overlay" className="cs-portal-overlay" onClick={() => setMobileMenuOpen(false)} type="button" />
      )}
      <aside className={`cs-sidebar cs-sidebar--narrow ${sidebarCollapsed ? 'cs-sidebar--collapsed' : ''} ${mobileMenuOpen ? 'cs-sidebar--open' : ''}`}>
        <div className="cs-sidebar-brand-row">
          <button className="cs-sidebar-brand-link cs-admin-brand-btn" onClick={() => { setSection('overview'); setMobileMenuOpen(false); }} type="button">
            <span className="cs-sidebar-logo"><ShieldCheck size={21} /></span>
            {!sidebarCollapsed && <span><span className="cs-sidebar-brand-title">MediMitra</span><span className="cs-sidebar-brand-sub">Healthcare Administration</span></span>}
          </button>
          <button className="cs-sidebar-close-btn" onClick={() => setMobileMenuOpen(false)} type="button"><X size={20} /></button>
        </div>
        <nav aria-label="Admin dashboard" className="cs-sidebar-nav">
          {adminSections.map(([id, label, Icon]) => (
            <button
              aria-current={section === id ? 'page' : undefined}
              className={`cs-sidebar-link cs-sidebar-link--roomy cs-admin-nav-btn ${sidebarCollapsed ? 'cs-sidebar-link--collapsed' : ''} ${section === id ? 'cs-sidebar-link--active' : ''}`}
              key={id}
              onClick={() => { setSection(id); setMobileMenuOpen(false); }}
              title={sidebarCollapsed ? label : undefined}
              type="button"
            >
              <Icon aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
              {!sidebarCollapsed && <span className="cs-sidebar-link-label">{label}</span>}
            </button>
          ))}
          <button
            className={`cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''}`}
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
            {!sidebarCollapsed && <span className="cs-sidebar-link-label">Log out</span>}
          </button>
        </nav>
        <button
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="cs-sidebar-collapse-btn"
          onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          type="button"
        >
          {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </aside>

      <div className={`cs-portal-content-wrap cs-portal-content-wrap--narrow ${sidebarCollapsed ? 'cs-portal-content-wrap--collapsed' : ''}`}>
        <header className="cs-portal-header">
          <div className="cs-portal-header-left">
            <button aria-label="Open navigation" className="cs-portal-menu-btn" onClick={() => setMobileMenuOpen(true)} type="button"><Menu size={20} /></button>
            <div className="cs-portal-heading-wrap">
              <p className="cs-portal-welcome">Welcome back, {adminName}</p>
              <p className="cs-portal-subline">{currentDate} <span aria-hidden="true">·</span> MediMitra Healthcare Administration</p>
            </div>
          </div>
          <div className="cs-portal-header-right">
            <button aria-label="Search" className="cs-admin-header-search" onClick={() => setSection('users')} type="button"><Search size={16} /><span>Search users</span></button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <Link aria-label="Notifications" className="cs-portal-bell" to="/notifications">
              <Bell aria-hidden="true" size={18} />
            </Link>
            <div className="cs-portal-profile-wrap">
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open admin profile menu"
                className="cs-portal-profile-btn"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <span className="cs-portal-avatar">{adminInitials}</span>
                <span className="cs-portal-profile-name">{adminName}</span>
                <ChevronDown aria-hidden="true" size={15} />
              </button>
              {profileMenuOpen && (
                <div className="cs-portal-dropdown cs-portal-dropdown--narrow" role="menu">
                  <div className="cs-portal-dropdown-head">
                    <p className="cs-portal-dropdown-name">{adminName}</p>
                    <p className="cs-portal-dropdown-role">Administrator</p>
                  </div>
                  <Link className="cs-portal-dropdown-link cs-portal-dropdown-link--first" onClick={() => setProfileMenuOpen(false)} role="menuitem" to="/profile">My profile</Link>
                  <button className="cs-portal-dropdown-btn" onClick={() => { setSection('settings'); setProfileMenuOpen(false); }} role="menuitem" type="button">Platform settings</button>
                  <button className="cs-portal-dropdown-logout" onClick={() => { setProfileMenuOpen(false); handleLogout(); }} role="menuitem" type="button">Log out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="cs-portal-main">
          <div className="cs-portal-intro">
            <p className="cs-page-kicker">{adminSections.find(([id]) => id === section)?.[1]}</p>
            <p className="cs-page-desc">Monitor MediMitra operations and platform activity.</p>
          </div>
      {actionError && <p className="cs-error-inline cs-mb-5" role="alert">{actionError}</p>}
      {actionNotice && <p className="cs-notice-inline cs-mb-5" role="status">{actionNotice}</p>}
      {loading && <LoadingState label="Loading administrator data" />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => { setError(''); setLoading(true); setReloadKey((key) => key + 1); }} />
      )}
      {!loading && !error && (
        <div className="cs-min-w-0">
            {section === 'overview' && (
              <>
                <div className="cs-stat-grid-4">
                  {[
                    ['Total Patients', data.analytics.patients, Users, 'Registered patient accounts', 'users', 'cs-tone-teal'],
                    ['Total Doctors', data.analytics.doctors, Stethoscope, 'Doctors on the platform', 'doctors', 'cs-tone-blue'],
                    ['Total Appointments', data.analytics.appointments, CalendarDays, 'All appointment records', 'appointments', 'cs-tone-indigo'],
                    ['Pending Verifications', data.analytics.pendingDoctors, BadgeCheck, 'Doctor applications awaiting review', 'doctors', 'cs-tone-amber'],
                    ['Lab Bookings', data.analytics.labBookings, ClipboardCheck, 'All diagnostic bookings', 'labs', 'cs-tone-emerald'],
                    ['Registered Labs', data.analytics.registeredLabs || 0, Building2, 'Laboratories in the directory', 'providers', 'cs-tone-cyan'],
                    ['Registered Pharmacies', data.analytics.pharmacies, Building2, 'Pharmacy providers', 'providers', 'cs-tone-teal'],
                    ['Active Users', data.analytics.activeUsers || 0, Activity, 'Currently active accounts', 'users', 'cs-tone-blue'],
                  ].map(([label, count, Icon, description, target, tone]) => (
                    <button className="cs-stat-card" key={label} onClick={() => setSection(target)} type="button">
                      <div className="cs-stat-card-top">
                        <span className={`cs-stat-tile ${tone}`}><Icon aria-hidden="true" size={20} /></span>
                        <span className="cs-stat-arrow"><ArrowRight aria-hidden="true" size={18} /></span>
                      </div>
                      <p className="cs-stat-label">{label}</p>
                      <p className="cs-stat-value">{count}</p>
                      <p className="cs-stat-desc">{description}</p>
                    </button>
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
                    <section className="cs-split-2 cs-mt-6">
                      <article className="cs-panel-sm cs-min-w-0">
                        <div className="cs-admin-card-head"><div><h3 className="cs-card-title-navy">Appointment Analytics</h3><p className="cs-subcopy-xs">Last 30 days</p></div></div>
                        {appointmentTrend.length === 0 ? <div className="cs-admin-chart-empty">No appointments in the last 30 days.</div> :
                          <div className="cs-chart-wrap-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={appointmentTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="appointments" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3, fill: '#0f766e' }} /></LineChart></ResponsiveContainer></div>}
                      </article>
                      <article className="cs-panel-sm cs-min-w-0">
                        <div><h3 className="cs-card-title-navy">User Growth</h3><p className="cs-subcopy-xs">Patient and doctor registrations</p></div>
                        {growthTrend.length === 0 ? <div className="cs-admin-chart-empty">No registrations in the last 30 days.</div> :
                          <div className="cs-chart-wrap-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={growthTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="patients" fill="#2563eb" radius={[4, 4, 0, 0]} /><Bar dataKey="doctors" fill="#14b8a6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>}
                      </article>
                      <article className="cs-panel-sm cs-min-w-0">
                        <div><h3 className="cs-card-title-navy">Appointment Status</h3><p className="cs-subcopy-xs">Current distribution</p></div>
                        {appointmentStatusData.length === 0 ? <div className="cs-admin-chart-empty">No appointment status data.</div> :
                          <div className="cs-admin-pie-wrap"><div className="cs-admin-pie-box"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={appointmentStatusData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2}>{appointmentStatusData.map((item, index) => <Cell fill={pieColors[index]} key={item.name} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div><ul className="cs-admin-pie-legend">{appointmentStatusData.map((item, index) => <li className="cs-admin-pie-item" key={item.name}><span className="cs-admin-pie-label"><span className="cs-admin-pie-dot" style={{ background: pieColors[index] }} />{item.name}</span><strong className="cs-admin-pie-val">{item.value}</strong></li>)}</ul></div>}
                      </article>
                      <article className="cs-panel-sm cs-min-w-0">
                        <div><h3 className="cs-card-title-navy">Lab Booking Analytics</h3><p className="cs-subcopy-xs">Last 30 days</p></div>
                        {labTrend.length === 0 ? <div className="cs-admin-chart-empty">No lab bookings in the last 30 days.</div> :
                          <div className="cs-chart-wrap-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={labTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="bookings" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3, fill: '#2563eb' }} /></LineChart></ResponsiveContainer></div>}
                      </article>
                    </section>
                  );
                })()}
                <section className="cs-admin-tasks-split cs-mt-6">
                  <article className="cs-panel-sm">
                    <div className="cs-admin-card-head"><h3 className="cs-card-title-navy">Pending Tasks</h3><ClipboardCheck className="cs-admin-muted-icon" size={18} /></div>
                    <div className="cs-admin-divide-list">
                      {[
                        ['Doctor verifications', data.analytics.pendingDoctors, 'Review professional applications', 'doctors'],
                        ['Pending appointments', data.analytics.pendingAppointments || 0, 'Appointments requiring monitoring', 'appointments'],
                        ['Pending lab bookings', (data.labBookings || []).filter((booking) => booking.status === 'requested').length, 'Requested diagnostic bookings', 'labs'],
                        ['Low-stock medicines', data.analytics.lowStockItems, 'Inventory records at or below threshold', 'medicines'],
                      ].map(([label, count, description, target]) => (
                        <button className="cs-admin-task-btn" key={label} onClick={() => setSection(target)} type="button">
                          <span><span className="cs-admin-task-title">{label}</span><span className="cs-admin-task-desc">{description}</span></span>
                          <span className="cs-admin-task-count">{count}</span>
                        </button>
                      ))}
                    </div>
                  </article>
                  <article className="cs-panel-sm cs-min-w-0">
                    <div className="cs-admin-card-head"><div><h3 className="cs-card-title-navy">Recent Appointments</h3><p className="cs-subcopy-xs">Latest platform appointments</p></div><button className="cs-admin-text-link" onClick={() => setSection('appointments')} type="button">View all</button></div>
                    <div className="cs-admin-table-wrap">
                      <table className="cs-admin-table-sm">
                        <thead><tr><th>Patient</th><th>Doctor</th><th>Date</th><th>Status</th><th></th></tr></thead>
                        <tbody>
                          {data.appointments.slice(0, 5).map((appointment) => (
                            <tr key={appointment._id}>
                              <td className="cs-admin-td-patient">{appointment.patientId?.firstName} {appointment.patientId?.lastName}</td>
                              <td className="cs-admin-td-muted">Dr. {appointment.doctorId?.firstName} {appointment.doctorId?.lastName}</td>
                              <td className="cs-admin-td-muted">{appointment.bookingDetails?.slotStartTime ? new Date(appointment.bookingDetails.slotStartTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Unavailable'}</td>
                              <td><span className="cs-pill cs-pill--lg cs-tone-slate-700">{String(appointment.status).replaceAll('_', ' ')}</span></td>
                              <td className="cs-admin-td-right"><button aria-label="View appointments" className="cs-admin-arrow-btn" onClick={() => setSection('appointments')} type="button"><ArrowRight size={16} /></button></td>
                            </tr>
                          ))}
                          {data.appointments.length === 0 && <tr><td className="cs-admin-table-empty" colSpan="5">No appointments available.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </article>
                </section>
                <section className="cs-panel-sm cs-mt-6">
                  <h2 className="cs-heading-lg-ink">Recent administrative activity</h2>
                  {data.logs.length === 0 ? <p className="cs-copy-slate cs-admin-mt-4">No administrative activity recorded.</p> : (
                    <ul className="cs-admin-log-list">
                      {data.logs.map((log) => (
                        <li className="cs-admin-log-item" key={log._id}>
                          <p className="cs-admin-item-title">{log.action.replaceAll('_', ' ')}</p>
                          <p className="cs-subcopy-xs">
                            {log.actorId ? `${log.actorId.firstName} ${log.actorId.lastName}` : 'System'} · {new Date(log.createdAt).toLocaleString()}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button className="btn-secondary cs-admin-mt-5" onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }} type="button">
                    <RefreshCw aria-hidden="true" size={16} /> Refresh dashboard
                  </button>
                </section>
              </>
            )}

            {section === 'clinics' && <AdminClinicManagementSection onProviderUpdated={() => setReloadKey((key) => key + 1)} />}
            {section === 'doctors' && (
              <section className="cs-panel-sm">
                <h2 className="cs-heading-lg-ink">Doctor applications</h2>
                <p className="cs-copy-slate">Review submitted professional details. Approval requires an active verified clinic or hospital assignment.</p>
                {data.doctors.length === 0 ? <p className="cs-copy-slate cs-admin-mt-5">No doctor accounts found.</p> : (
                  <ul className="cs-admin-divide-list">
                    {data.doctors.map((doctor) => {
                      let status = doctor.profile?.verificationStatus;
                      if (!status) {
                        status = 'pending';
                        if (doctor.isVerified) status = 'verified';
                      }
                      const eligibleProviders = data.verifiedProviders.filter((provider) => ['clinic', 'hospital'].includes(provider.type));
                      return (
                        <li className="cs-admin-doc-item" key={doctor._id}>
                          <div className="cs-admin-doc-row">
                            <div>
                              <p className="cs-title-semibold-ink">Dr. {doctor.firstName} {doctor.lastName}</p>
                              <p className="cs-copy-slate cs-m-0">{doctor.email} · {doctor.profile?.specialty || 'Profile not submitted'} · {status}</p>
                              {doctor.profile?.qualifications?.length > 0 && <p className="cs-subcopy-xs">{doctor.profile.qualifications.join(' · ')}</p>}
                            </div>
                            <div className="cs-admin-doc-controls">
                              <select
                                aria-label={`Assign provider to Dr. ${doctor.firstName} ${doctor.lastName}`}
                                className="form-control cs-admin-min-w-56"
                                disabled={!doctor.profile || status === 'verified'}
                                onChange={(event) => setDoctorProviderIds((current) => ({ ...current, [doctor._id]: event.target.value }))}
                                value={doctorProviderIds[doctor._id] || doctor.profile?.providerId?._id || ''}
                              >
                                <option value="">Select verified clinic / hospital</option>
                                {eligibleProviders.map((provider) => <option key={provider._id} value={provider._id}>{provider.name} · {provider.type}</option>)}
                              </select>
                              {status !== 'verified' && (
                                <button className="btn-primary cs-admin-btn-pad" disabled={Boolean(doctorSavingId) || !doctor.profile} onClick={() => setDoctorVerification(doctor, 'verified')} type="button">
                                  {doctorSavingId === doctor._id ? 'Saving…' : 'Verify doctor'}
                                </button>
                              )}
                              {status !== 'rejected' && (
                                <div className="cs-admin-reject-col">
                                  <input
                                    className="form-control"
                                    maxLength={500}
                                    onChange={(event) => setDoctorRejectionReasons((current) => ({ ...current, [doctor._id]: event.target.value }))}
                                    placeholder="Required rejection reason"
                                    value={doctorRejectionReasons[doctor._id] || ''}
                                  />
                                  <button className="btn-secondary cs-admin-btn-pad" disabled={Boolean(doctorSavingId) || !doctor.profile} onClick={() => setDoctorVerification(doctor, 'rejected')} type="button">Reject</button>
                                </div>
                              )}
                              <button className="btn-secondary cs-admin-btn-pad" disabled={Boolean(busyId)} onClick={() => setUserStatus(doctor)} type="button">
                                {doctor.isActive ? 'Deactivate' : 'Reactivate'}
                              </button>
                            </div>
                          </div>
                          {doctor.profile?.providerId && <p className="cs-subcopy-xs cs-mt-2">Assigned: {doctor.profile.providerId.name} · {doctor.profile.providerId.verificationStatus}</p>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {section === 'providers' && (
              <section className="cs-panel-sm">
                <div className="cs-admin-providers-head">
                  <div>
                    <h2 className="cs-heading-lg-ink">Provider verification</h2>
                    <p className="cs-copy-slate">Only verified active clinics and hospitals are available for doctor assignment.</p>
                  </div>
                  <label className="cs-admin-field-label" htmlFor="provider-status-filter">
                    Verification status
                    <select className="form-control cs-admin-status-select" id="provider-status-filter" onChange={(event) => { setProviderStatusFilter(event.target.value); setProviderPage(1); setLoading(true); }} value={providerStatus}>
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </label>
                </div>
                <form className="cs-admin-provider-form" onSubmit={createProvider}>
                  <label className="cs-admin-field-label">Provider name<input className="form-control cs-admin-field-control" maxLength={100} onChange={(event) => setProviderDraft((current) => ({ ...current, name: event.target.value }))} required value={providerDraft.name} /></label>
                  <label className="cs-admin-field-label">Type<select className="form-control cs-admin-field-control" onChange={(event) => setProviderDraft((current) => ({ ...current, type: event.target.value, managedBy: '' }))} value={providerDraft.type}>{['clinic', 'hospital', 'laboratory', 'pharmacy'].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
                  {['laboratory', 'pharmacy'].includes(providerDraft.type) && (
                    <label className="cs-admin-field-label">{providerDraft.type === 'laboratory' ? 'Lab staff manager' : 'Pharmacy Staff manager'}
                      <select className="form-control cs-admin-field-control" onChange={(event) => setProviderDraft((current) => ({ ...current, managedBy: event.target.value }))} value={providerDraft.managedBy}>
                        <option value="">Assign later</option>
                        {(providerDraft.type === 'laboratory' ? data.labStaff : data.pharmacyStaff).map((staff) => <option key={staff._id} value={staff._id}>{staff.firstName} {staff.lastName} · {staff.email}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="cs-admin-field-label">Street (optional)<input className="form-control cs-admin-field-control" onChange={(event) => setProviderDraft((current) => ({ ...current, street: event.target.value }))} value={providerDraft.street} /></label>
                  <label className="cs-admin-field-label">City<input className="form-control cs-admin-field-control" maxLength={100} onChange={(event) => setProviderDraft((current) => ({ ...current, city: event.target.value }))} required value={providerDraft.city} /></label>
                  <label className="cs-admin-field-label">State<input className="form-control cs-admin-field-control" maxLength={100} onChange={(event) => setProviderDraft((current) => ({ ...current, state: event.target.value }))} required value={providerDraft.state} /></label>
                  <label className="cs-admin-field-label">Postal code<input className="form-control cs-admin-field-control" maxLength={20} onChange={(event) => setProviderDraft((current) => ({ ...current, pincode: event.target.value }))} value={providerDraft.pincode} /></label>
                  <label className="cs-admin-field-label">Phone<input className="form-control cs-admin-field-control" maxLength={20} onChange={(event) => setProviderDraft((current) => ({ ...current, phone: event.target.value }))} value={providerDraft.phone} /></label>
                  <label className="cs-admin-field-label">Email<input className="form-control cs-admin-field-control" maxLength={150} onChange={(event) => setProviderDraft((current) => ({ ...current, email: event.target.value }))} type="email" value={providerDraft.email} /></label>
                  <label className="cs-admin-field-label cs-admin-col-span-2-sm">Description<input className="form-control cs-admin-field-control" maxLength={500} onChange={(event) => setProviderDraft((current) => ({ ...current, description: event.target.value }))} value={providerDraft.description} /></label>
                  <div className="cs-admin-form-actions"><button className="btn-primary" disabled={catalogSaving} type="submit">{catalogSaving ? 'Saving…' : 'Add pending provider'}</button></div>
                </form>
                {editingProvider && (
                  <form className="cs-admin-provider-edit-form" onSubmit={saveProviderEdit}>
                    <p className="cs-admin-edit-title">Edit {editingProvider.name}</p>
                    <label className="cs-admin-field-label">Provider name<input className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, name: event.target.value }))} required value={editingProvider.name} /></label>
                    <label className="cs-admin-field-label">Type<select className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, type: event.target.value, managedBy: '' }))} value={editingProvider.type}>{['clinic', 'hospital', 'laboratory', 'pharmacy'].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
                    {['laboratory', 'pharmacy'].includes(editingProvider.type) && (
                      <label className="cs-admin-field-label">{editingProvider.type === 'laboratory' ? 'Lab staff manager' : 'Pharmacy Staff manager'}
                        <select className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, managedBy: event.target.value }))} value={editingProvider.managedBy}>
                          <option value="">Unassigned</option>
                          {(editingProvider.type === 'laboratory' ? data.labStaff : data.pharmacyStaff).map((staff) => <option key={staff._id} value={staff._id}>{staff.firstName} {staff.lastName} · {staff.email}</option>)}
                        </select>
                      </label>
                    )}
                    <label className="cs-admin-field-label">Street<input className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, street: event.target.value }))} value={editingProvider.street} /></label>
                    <label className="cs-admin-field-label">City<input className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, city: event.target.value }))} required value={editingProvider.city} /></label>
                    <label className="cs-admin-field-label">State<input className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, state: event.target.value }))} required value={editingProvider.state} /></label>
                    <label className="cs-admin-field-label">Postal code<input className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, pincode: event.target.value }))} value={editingProvider.pincode} /></label>
                    <label className="cs-admin-field-label">Phone<input className="form-control cs-admin-field-control" onChange={(event) => setEditingProvider((current) => ({ ...current, phone: event.target.value }))} value={editingProvider.phone} /></label>
                    <div className="cs-admin-form-actions cs-admin-form-actions--gap"><button className="btn-primary" disabled={catalogSaving} type="submit">Save changes</button><button className="btn-secondary" onClick={() => setEditingProvider(null)} type="button">Cancel</button></div>
                  </form>
                )}
                {data.providers.length === 0 ? <p className="cs-copy-slate cs-admin-mt-4">No providers match this verification status.</p> : (
                  <ul className="cs-admin-divide-list">
                    {data.providers.map((provider) => (
                      <li className="cs-admin-provider-item" key={provider._id}>
                        <div>
                          <p className="cs-title-semibold-ink">{provider.name}</p>
                          <p className="cs-copy-slate cs-m-0 cs-admin-copy-caps">{provider.type} · {provider.verificationStatus} · {provider.isActive ? 'active' : 'inactive'} · {[provider.address?.city, provider.address?.state].filter(Boolean).join(', ')}</p>
                        </div>
                        <div className="cs-page-actions">
                          <button className="btn-secondary cs-admin-btn-pad" onClick={() => setEditingProvider({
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
                          <button className="btn-secondary cs-admin-btn-pad" disabled={Boolean(busyId)} onClick={() => setProviderActive(provider)} type="button">{provider.isActive ? 'Deactivate' : 'Reactivate'}</button>
                          {provider.verificationStatus !== 'verified' && <button className="btn-primary cs-admin-btn-pad" disabled={Boolean(busyId)} onClick={() => setProviderStatus(provider, 'verified')} type="button">{busyId === provider._id ? 'Saving…' : 'Verify'}</button>}
                          {provider.verificationStatus !== 'rejected' && <button className="btn-secondary cs-admin-btn-pad" disabled={Boolean(busyId)} onClick={() => setProviderStatus(provider, 'rejected')} type="button">Reject</button>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {data.providerPagination?.pages > 1 && (
                  <nav aria-label="Provider pages" className="cs-admin-pager-row cs-admin-border-pager">
                    <button className="btn-secondary cs-admin-btn-pad" disabled={providerPage <= 1} onClick={() => { setProviderPage((page) => page - 1); setLoading(true); }} type="button"><ArrowLeft aria-hidden="true" size={15} /> Previous</button>
                    <span className="cs-pagination-copy">Page {data.providerPagination.page} of {data.providerPagination.pages}</span>
                    <button className="btn-secondary cs-admin-btn-pad" disabled={providerPage >= data.providerPagination.pages} onClick={() => { setProviderPage((page) => page + 1); setLoading(true); }} type="button">Next <ArrowRight aria-hidden="true" size={15} /></button>
                  </nav>
                )}
              </section>
            )}

            {section === 'appointments' && (
              <section>
                <h2 className="cs-heading-lg-ink">Appointment monitoring</h2>
                <form className="cs-admin-appt-filters" onSubmit={(event) => { event.preventDefault(); setAppointmentPage(1); }}>
                  <label className="cs-admin-field-label">Status
                    <select className="form-control cs-admin-field-control" onChange={(event) => setAppointmentFilters((current) => ({ ...current, status: event.target.value }))} value={appointmentFilters.status}>
                      <option value="">All statuses</option>
                      {['booked', 'confirmed', 'completed', 'cancelled', 'no_show'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
                    </select>
                  </label>
                  <label className="cs-admin-field-label">Doctor
                    <select className="form-control cs-admin-field-control" onChange={(event) => setAppointmentFilters((current) => ({ ...current, doctorId: event.target.value }))} value={appointmentFilters.doctorId}>
                      <option value="">All doctors</option>
                      {data.doctors.map((doctor) => <option key={doctor._id} value={doctor._id}>Dr. {doctor.firstName} {doctor.lastName}</option>)}
                    </select>
                  </label>
                  <label className="cs-admin-field-label">Patient
                    <select className="form-control cs-admin-field-control" onChange={(event) => setAppointmentFilters((current) => ({ ...current, patientId: event.target.value }))} value={appointmentFilters.patientId}>
                      <option value="">All patients</option>
                      {data.patients.map((patient) => <option key={patient._id} value={patient._id}>{patient.firstName} {patient.lastName}</option>)}
                    </select>
                  </label>
                  <label className="cs-admin-field-label">From
                    <input className="form-control cs-admin-field-control" onChange={(event) => setAppointmentFilters((current) => ({ ...current, from: event.target.value }))} type="date" value={appointmentFilters.from} />
                  </label>
                  <label className="cs-admin-field-label">Through
                    <input className="form-control cs-admin-field-control" onChange={(event) => setAppointmentFilters((current) => ({ ...current, to: event.target.value }))} type="date" value={appointmentFilters.to} />
                  </label>
                  <button className="btn-secondary cs-admin-col-span-all-resp" type="submit"><Search aria-hidden="true" size={15} /> Apply filters</button>
                </form>
                <div className="cs-admin-table-card">
                  <table className="cs-admin-table-wide">
                    <thead><tr><th>Date</th><th>Doctor</th><th>Patient</th><th>Provider</th><th>Status</th></tr></thead>
                    <tbody>
                      {data.appointments.map((appointment) => (
                        <tr key={appointment._id}>
                          <td>{appointment.bookingDetails?.slotStartTime ? new Date(appointment.bookingDetails.slotStartTime).toLocaleString() : 'Unavailable'}</td>
                          <td>Dr. {appointment.doctorId?.firstName} {appointment.doctorId?.lastName}</td>
                          <td>{appointment.patientId?.firstName} {appointment.patientId?.lastName}</td>
                          <td>{appointment.providerId?.name || '—'}</td>
                          <td className="cs-admin-td-caps">{appointment.status.replaceAll('_', ' ')}</td>
                        </tr>
                      ))}
                      {data.appointments.length === 0 && <tr><td className="cs-admin-table-empty-pad" colSpan="5">No appointments match these filters.</td></tr>}
                    </tbody>
                  </table>
                </div>
                {data.appointmentPagination?.pages > 1 && <nav aria-label="Appointment pages" className="cs-admin-pager-row">
                  <button className="btn-secondary" disabled={appointmentPage <= 1} onClick={() => { setAppointmentPage((page) => page - 1); setLoading(true); }} type="button"><ArrowLeft aria-hidden="true" size={15} /> Previous</button>
                  <span className="cs-pagination-copy">Page {data.appointmentPagination.page} of {data.appointmentPagination.pages}</span>
                  <button className="btn-secondary" disabled={appointmentPage >= data.appointmentPagination.pages} onClick={() => { setAppointmentPage((page) => page + 1); setLoading(true); }} type="button">Next <ArrowRight aria-hidden="true" size={15} /></button>
                </nav>}
              </section>
            )}

            {(section === 'labs' || section === 'labbookings') && (
              <section>
                <h2 className="cs-heading-lg-ink">{section === 'labs' ? 'Lab management' : 'Lab bookings'}</h2>
                {section === 'labs' && (
                  <>
                    <p className="cs-copy-slate">View registered laboratories and their active test offerings. Test details are read-only for administrators.</p>
                    {data.labProviders.length === 0 ? <p className="cs-copy-slate cs-admin-mt-4">No laboratories are registered.</p> : (
                      <div className="cs-admin-lab-stack">
                        {data.labProviders.map((lab) => {
                          const tests = data.testCatalog.filter((test) => test.labId === lab._id);
                          return (
                            <article className="cs-panel-sm" key={lab._id}>
                              <div className="cs-admin-lab-head">
                                <div><h3 className="cs-title-bold-ink">{lab.name}</h3><p className="cs-subcopy-xs cs-admin-copy-caps">{lab.verificationStatus} · {lab.isActive ? 'active' : 'inactive'} · {[lab.address?.city, lab.address?.state].filter(Boolean).join(', ')}</p></div>
                                <span className="cs-pill cs-pill--lg cs-tone-slate-700">{tests.length} active tests</span>
                              </div>
                              {tests.length === 0 ? <p className="cs-copy-slate cs-admin-mt-4">No active tests listed.</p> : (
                                <ul className="cs-admin-divide-list cs-mt-3">
                                  {tests.map((test) => <li className="cs-admin-test-item" key={test._id}>
                                    <p className="cs-admin-item-title--base">{test.name}</p>
                                    <p className="cs-subcopy-xs cs-admin-copy-caps">{test.category} · {test.sampleType || 'Sample unspecified'} · {test.reportTurnaround || 'Turnaround unspecified'}</p>
                                    {test.description && <p className="cs-copy-slate">{test.description}</p>}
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
                {section === 'labbookings' && data.labBookings.length === 0 ? <p className="cs-copy-slate cs-admin-mt-4">No lab bookings found.</p> : section === 'labbookings' && <ul className="cs-admin-booking-list">
                  {data.labBookings.map((booking) => {
                    return <li className="cs-admin-booking-row" key={booking._id}>
                      <div><p className="cs-title-semibold-ink">{booking.testId?.name || booking.bookingDetails?.testName} · {booking.patientId?.firstName} {booking.patientId?.lastName}</p><p className="cs-subcopy-xs cs-m-0">{booking.labId?.name} · {booking.status.replaceAll('_', ' ')}</p></div>
                      <span className="cs-admin-monitor-note">Monitoring only</span>
                    </li>;
                  })}
                </ul>}
              </section>
            )}

            {section === 'labreports' && <LabReportVerificationPanel />}

            {section === 'medicines' && (
              <section>
                <h2 className="cs-heading-lg-ink">Medicine catalog and pharmacy inventory</h2>
                <p className="cs-copy-slate">Read-only monitoring across registered pharmacies. Pharmacy Staff manage catalog details, prices, and stock for their assigned location.</p>
                <div className="cs-stat-grid-4 cs-admin-mt-4">
                  {[
                    ['Active catalog entries', data.medicines.length],
                    ['Inventory records', data.inventory.length],
                    ['Low-stock items', data.inventory.filter((item) => item.availableQuantity > 0 && item.availableQuantity <= item.lowStockThreshold).length],
                    ['Out-of-stock items', data.inventory.filter((item) => item.availableQuantity <= 0).length],
                  ].map(([label, value]) => <div className="cs-admin-mini-stat" key={label}><p className="cs-admin-mini-stat-label">{label}</p><p className="cs-admin-mini-stat-value">{value}</p></div>)}
                </div>
                <h3 className="cs-title-bold-ink cs-mt-6">Active medicines</h3>
                {data.medicines.length === 0 ? <p className="cs-copy-slate cs-mt-3">No active medicines.</p> : <ul className="cs-admin-med-grid">
                  {data.medicines.map((medicine) => <li className="cs-admin-mini-stat" key={medicine._id}>
                    <p className="cs-title-semibold-ink">{medicine.brandName} · {medicine.genericName}</p>
                    <p className="cs-subcopy-xs cs-admin-copy-caps">{medicine.strength || 'No strength'} · {medicine.form} · {medicine.requiresPrescription ? 'Prescription required' : 'Non-prescription'}</p>
                    <p className="cs-subcopy-xs">{medicine.pharmacyId?.name || 'Shared catalog entry'}</p>
                  </li>)}
                </ul>}
                <h3 className="cs-title-bold-ink cs-mt-8">Pharmacy inventory overview</h3>
                {pharmacyInventorySummary.length > 0 && (
                  <div className="cs-admin-ph-grid">
                    {pharmacyInventorySummary.map((summary) => (
                      <article className="cs-admin-mini-stat" key={summary.id}>
                        <h4 className="cs-title-semibold-ink">{summary.name}</h4>
                        <p className="cs-subcopy-xs">{summary.inventoryCount} inventory items · {summary.reservedQuantity} units reserved</p>
                        <p className="cs-subcopy-xs">{summary.lowStockCount} low stock · {summary.outOfStockCount} out of stock</p>
                      </article>
                    ))}
                  </div>
                )}
                {data.inventory.length === 0 ? <p className="cs-copy-slate cs-mt-3">No pharmacy inventory records are available.</p> : (
                  <div className="cs-admin-table-card cs-admin-table-card--mt3">
                    <table className="cs-admin-table-wide">
                      <thead><tr><th>Medicine</th><th>Pharmacy</th><th>Available</th><th>Reserved</th><th>Status</th></tr></thead>
                      <tbody>
                        {data.inventory.map((item) => (
                          <tr key={item._id}>
                            <td>{item.medicineId?.brandName || 'Unknown'}</td>
                            <td>{item.pharmacyId?.name || 'Unknown pharmacy'}</td>
                            <td>{item.availableQuantity}</td>
                            <td>{item.reservedQuantity}</td>
                            <td className="cs-admin-td-caps">{item.availableQuantity <= 0 ? 'Out of stock' : item.availableQuantity <= item.lowStockThreshold ? 'Low stock' : item.isStale ? 'Confirmation needed' : 'In stock'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="cs-admin-callout">
                  <h3 className="cs-title-bold-ink">Inventory and reservations</h3>
                  <p className="cs-admin-callout-copy">Review inventory history and reservation activity across registered pharmacies. Only Pharmacy Staff can modify stock or respond to reservations.</p>
                  <Link className="btn-primary cs-admin-mt-4" to="/pharmacy/inventory">Open monitoring workspace</Link>
                </div>
                <h3 className="cs-title-bold-ink cs-mt-8">Pharmacy purchase requests</h3>
                {data.purchaseRequests.length === 0 ? <p className="cs-copy-slate cs-mt-3">No pharmacy purchase requests submitted yet.</p> : (
                  <ul className="cs-admin-request-list">
                    {data.purchaseRequests.map((reqItem) => (
                      <li className="cs-admin-booking-row" key={reqItem._id}>
                        <div>
                          <p className="cs-title-semibold-ink">{reqItem.pharmacyId?.name || 'Pharmacy'} · {reqItem.items?.length || 0} item(s) · <span className="cs-admin-copy-caps">{reqItem.status}</span></p>
                          <p className="cs-subcopy-xs cs-m-0">{(reqItem.items || []).map((i) => `${i.medicineName} (${i.requestedQuantity})`).join(', ')}</p>
                          {reqItem.notes && <p className="cs-subcopy-xs">Note: {reqItem.notes}</p>}
                        </div>
                        {reqItem.status === 'pending' && (
                          <div className="cs-page-actions">
                            <button className="btn-primary cs-admin-btn-xs" disabled={busyId === reqItem._id} onClick={() => reviewPurchaseRequest(reqItem._id, 'approved')} type="button">Approve</button>
                            <button className="btn-secondary cs-admin-btn-xs cs-btn-danger-outline--soft" disabled={busyId === reqItem._id} onClick={() => reviewPurchaseRequest(reqItem._id, 'rejected')} type="button">Reject</button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {section === 'audit' && (
              <section className="cs-panel-sm">
                <h2 className="cs-heading-lg-ink">Audit logs</h2>
                <p className="cs-copy-slate">Backend-recorded administrative activity. Records are read-only.</p>
                {data.logs.length === 0 ? <p className="cs-copy-slate cs-admin-mt-5">No audit records found.</p> : (
                  <div className="cs-admin-table-wrap">
                    <table className="cs-admin-table-wide">
                      <thead><tr><th>Timestamp</th><th>Admin</th><th>Action</th><th>Resource</th><th>Status</th></tr></thead>
                      <tbody>
                        {data.logs.map((log) => (
                          <tr key={log._id}>
                            <td>{new Date(log.createdAt).toLocaleString()}</td>
                            <td>{log.actorId ? `${log.actorId.firstName} ${log.actorId.lastName}` : 'System'}</td>
                            <td>{log.action}</td>
                            <td>{log.resourceType || '—'}{log.resourceId ? ` · ${String(log.resourceId).slice(-8)}` : ''}</td>
                            <td>{log.success ? 'Success' : 'Failure'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {section === 'reports' && (
              <section className="cs-panel-sm">
                <h2 className="cs-heading-lg-ink">Reports and analytics</h2>
                <p className="cs-copy-slate">Operational summaries generated from live MongoDB records.</p>
                <div className="cs-admin-reports-grid">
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
                    <article className="cs-admin-report-card" key={label}>
                      <p className="cs-admin-mini-stat-label">{label}</p>
                      <p className="cs-admin-report-value">{value}</p>
                    </article>
                  ))}
                </div>
                <button
                  className="btn-primary cs-admin-mt-5"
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
                    anchor.download = 'medimitra-admin-report.csv';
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
              <section className="cs-admin-settings-panel">
                <h2 className="cs-heading-lg-ink">Admin Settings</h2>
                <p className="cs-copy-slate">Manage your own account profile and notification preferences.</p>
                <div className="cs-admin-settings-grid">
                  <Link className="cs-admin-setting-link" to="/profile"><strong className="cs-admin-setting-title">Account profile</strong><span className="cs-subcopy-xs">Update your personal profile details.</span></Link>
                  <Link className="cs-admin-setting-link" to="/notifications"><strong className="cs-admin-setting-title">Notifications</strong><span className="cs-subcopy-xs">Review platform notifications.</span></Link>
                </div>
              </section>
            )}

            {section === 'users' && (
              <section className="cs-panel-sm">
                <h2 className="cs-heading-lg-ink">User account status</h2>
                <form className="cs-admin-user-filter-form" onSubmit={(event) => { event.preventDefault(); setUserPage(1); setUserFilters((current) => ({ ...current, q: userSearch.trim() })); }}>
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
                <ul className="cs-admin-divide-list">
                  {data.users.map((user) => {
                    let actionLabel = 'Reactivate';
                    if (user.isActive) actionLabel = 'Deactivate';
                    if (busyId === user._id) actionLabel = 'Saving…';

                    return (
                      <li className="cs-admin-user-row" key={user._id}>
                        <div>
                          <p className="cs-title-semibold-ink">{user.firstName} {user.lastName}</p>
                          <p className="cs-copy-slate cs-m-0">{user.email} · {user.role.replaceAll('_', ' ')} · {user.isActive ? 'Active' : 'Inactive'}</p>
                        </div>
                        <button className="btn-secondary cs-admin-btn-pad" disabled={Boolean(busyId)} onClick={() => setUserStatus(user)} type="button">{actionLabel}</button>
                      </li>
                    );
                  })}
                  {data.users.length === 0 && <li className="cs-admin-user-empty">No users match these filters.</li>}
                </ul>
                {data.userPagination?.pages > 1 && (
                  <nav aria-label="User pages" className="cs-admin-pager-row cs-admin-border-pager">
                    <button className="btn-secondary cs-admin-btn-pad" disabled={userPage <= 1} onClick={() => { setUserPage((page) => page - 1); setLoading(true); }} type="button"><ArrowLeft aria-hidden="true" size={15} /> Previous</button>
                    <span className="cs-pagination-copy">Page {data.userPagination.page} of {data.userPagination.pages}</span>
                    <button className="btn-secondary cs-admin-btn-pad" disabled={userPage >= data.userPagination.pages} onClick={() => { setUserPage((page) => page + 1); setLoading(true); }} type="button">Next <ArrowRight aria-hidden="true" size={15} /></button>
                  </nav>
                )}
              </section>
            )}

            <button className="btn-secondary cs-mt-6" onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }} type="button">
              <RefreshCw aria-hidden="true" size={16} /> Refresh dashboard
            </button>
        </div>
      )}
        </main>
      </div>
    </div>
  );
}
