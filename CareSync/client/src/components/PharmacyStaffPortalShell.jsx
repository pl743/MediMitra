import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Boxes,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  ShoppingCart,
  UserRound,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { api, withAuthRefresh } from '../services/api.js';
import { connectSocket } from '../services/socket.js';

const navigation = [
  { to: '/pharmacy', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/pharmacy/orders', label: 'Prescription Orders', icon: FileSpreadsheet },
  { to: '/pharmacy/inventory', label: 'Medicine Inventory', icon: Pill },
  { to: '/pharmacy/stock', label: 'Stock Management', icon: Boxes },
  { to: '/pharmacy/batches', label: 'Batch & Expiry Management', icon: CalendarClock },
  { to: '/pharmacy/low-stock', label: 'Low Stock Alerts', icon: AlertTriangle },
  { to: '/pharmacy/dispensing', label: 'Dispensing History', icon: History },
  { to: '/pharmacy/purchase-requests', label: 'Purchase Requests', icon: ShoppingCart },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'My Profile', icon: UserRound },
];

const sectionMeta = {
  '/pharmacy': {
    label: 'Overview',
    description: 'Live pharmacy inventory metrics, prescription order status, low-stock & expiry alerts, and recent activity.',
  },
  '/pharmacy/orders': {
    label: 'Prescription Orders',
    description: 'Review authorized prescription orders, check stock availability, accept or reject, and dispense via FEFO.',
  },
  '/pharmacy/inventory': {
    label: 'Medicine Inventory',
    description: 'Search catalog medicines, inspect batch expiry & availability, and manage pharmacy medicine listings.',
  },
  '/pharmacy/stock': {
    label: 'Stock Management',
    description: 'Add stock, adjust quantities with reasons, manage batches, and update minimum stock thresholds.',
  },
  '/pharmacy/batches': {
    label: 'Batch & Expiry Management',
    description: 'Track multiple batches per medicine, monitor near-expiry stock, and quarantine expired batches.',
  },
  '/pharmacy/low-stock': {
    label: 'Low Stock Alerts',
    description: 'Medicines at or below minimum stock thresholds needing replenishment.',
  },
  '/pharmacy/dispensing': {
    label: 'Dispensing History',
    description: 'Immutable record of dispensed prescriptions, batch numbers, expiry dates, and authorized substitutions.',
  },
  '/pharmacy/purchase-requests': {
    label: 'Purchase Requests',
    description: 'Create stock replenishment requests and track approval status from administrators.',
  },
  '/pharmacy/activity': {
    label: 'Activity History',
    description: 'Read-only audit log of pharmacy inventory, batch, dispensing, and prescription order actions.',
  },
  '/notifications': {
    label: 'Notifications',
    description: 'Real-time updates for new prescription orders, low stock, expiry alerts, and purchase request decisions.',
  },
  '/profile': {
    label: 'My Profile',
    description: 'Manage your pharmacy staff account details and assigned pharmacy facility profile.',
  },
};

function fullName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Pharmacist';
}

export function PharmacyStaffPortalShell({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [pharmacyName, setPharmacyName] = useState('');
  const [liveAlert, setLiveAlert] = useState(null);
  const [currentDate] = useState(() =>
    new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  );

  const meta = sectionMeta[location.pathname] || {
    label: 'Pharmacy Workspace',
    description: 'Assigned pharmacy operations and inventory management.',
  };

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/pharmacy/profile'))
      .then(({ data }) => {
        if (active && data.data.pharmacy?.name) {
          setPharmacyName(data.data.pharmacy.name);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/notifications', { params: { unread: 'true', page: 1, limit: 1 } }))
      .then(({ data }) => {
        if (active) setUnreadCount(data.data.unreadCount || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return undefined;
    const socket = connectSocket();

    const handleNotification = (payload) => {
      setUnreadCount((count) => count + 1);
      if (payload?.notification?.title) {
        setLiveAlert({
          title: payload.notification.title,
          message: payload.notification.message,
        });
      }
    };

    const handlePharmacyEvent = (event) => {
      if (event?.kind === 'prescription_order_urgent') {
        setLiveAlert({
          title: 'Urgent prescription order',
          message: 'A new urgent prescription order arrived for your pharmacy.',
        });
      } else if (event?.kind === 'prescription_order_new') {
        setLiveAlert({
          title: 'New prescription order',
          message: 'A new prescription order is ready for review.',
        });
      }
    };

    socket.on('notification:new', handleNotification);
    socket.on('pharmacy:event', handlePharmacyEvent);

    return () => {
      socket.off('notification:new', handleNotification);
      socket.off('pharmacy:event', handlePharmacyEvent);
    };
  }, [user]);

  useEffect(() => {
    if (!liveAlert) return undefined;
    const timer = window.setTimeout(() => setLiveAlert(null), 6000);
    return () => window.clearTimeout(timer);
  }, [liveAlert]);

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
      navigate('/', { replace: true });
    } catch {
      setLogoutError('We could not log you out. Please try again.');
    }
  }

  const initials = fullName(user)
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        />
      )}

      <aside
        aria-label="Pharmacy staff navigation"
        className={`${sidebarCollapsed ? 'lg:w-[84px]' : 'lg:w-[248px]'} fixed bottom-0 left-0 top-0 z-50 flex w-[280px] -translate-x-full flex-col border-r border-slate-200 bg-[#102a43] text-white transition-all duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : ''
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <Link
            className="flex items-center gap-3 text-left"
            onClick={() => setMobileMenuOpen(false)}
            to="/pharmacy"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500 text-white">
              <Pill aria-hidden="true" size={21} />
            </span>
            {!sidebarCollapsed && (
              <span>
                <span className="block text-lg font-bold leading-tight">CareSync</span>
                <span className="block text-[11px] font-medium text-slate-300">Pharmacy Workspace</span>
              </span>
            )}
          </Link>
          <button
            aria-label="Close navigation"
            className="text-slate-300 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            type="button"
          >
            <X size={20} />
          </button>
        </div>

        <nav aria-label="Pharmacy dashboard" className="flex-1 space-y-1 overflow-y-auto p-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                className={({ isActive }) =>
                  `flex w-full items-center rounded-xl px-3 py-3 text-sm font-semibold transition ${
                    sidebarCollapsed ? 'justify-center' : 'gap-3'
                  } ${isActive ? 'bg-teal-500 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`
                }
                end={item.end}
                key={item.to}
                onClick={() => setMobileMenuOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                to={item.to}
              >
                <Icon aria-hidden="true" className="shrink-0" size={18} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
          <button
            className={`flex w-full items-center rounded-xl px-3 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white ${
              sidebarCollapsed ? 'justify-center' : 'gap-3'
            }`}
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="shrink-0" size={18} />
            {!sidebarCollapsed && <span>Log out</span>}
          </button>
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
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-label="Open navigation"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              type="button"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[#102a43] sm:text-xl">
                Welcome back, {fullName(user)}
              </p>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {currentDate} <span aria-hidden="true">·</span> Pharmacy Staff{' '}
                <span aria-hidden="true">·</span> {pharmacyName || 'CareSync Pharmacy Workspace'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              aria-label="Notifications"
              className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-900"
              to="/notifications"
            >
              <Bell aria-hidden="true" size={18} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-teal-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            <div className="relative">
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open pharmacy staff profile menu"
                className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-slate-700 transition hover:border-teal-200 hover:bg-slate-50"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-50 text-xs font-bold text-teal-900">
                  {initials}
                </span>
                <span className="hidden max-w-32 truncate text-sm font-semibold sm:block">{fullName(user)}</span>
                <ChevronDown aria-hidden="true" size={15} />
              </button>
              {profileMenuOpen && (
                <div
                  className="absolute right-0 top-12 z-40 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
                  role="menu"
                >
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-[#102a43]">{fullName(user)}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      Pharmacy Staff · {pharmacyName || 'Unassigned pharmacy'}
                    </p>
                  </div>
                  <Link
                    className="mt-1 block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/pharmacy"
                  >
                    Pharmacy overview
                  </Link>
                  <Link
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/profile"
                  >
                    My profile
                  </Link>
                  <button
                    className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      handleLogout();
                    }}
                    role="menuitem"
                    type="button"
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
          <div className="mb-6">
            <p className="text-sm font-semibold text-teal-700">{meta.label}</p>
            <p className="mt-1 text-sm text-slate-500">{meta.description}</p>
          </div>

          {liveAlert && (
            <div
              className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950 shadow-sm"
              role="status"
            >
              <div className="flex items-start gap-2.5">
                <ClipboardCheck aria-hidden="true" className="mt-0.5 shrink-0 text-teal-700" size={18} />
                <div>
                  <p className="font-bold">{liveAlert.title}</p>
                  <p>{liveAlert.message}</p>
                </div>
              </div>
              <button
                aria-label="Dismiss live alert"
                className="rounded-lg p-1 text-teal-800 hover:bg-teal-100"
                onClick={() => setLiveAlert(null)}
                type="button"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {logoutError && (
            <p className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
              {logoutError}
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
