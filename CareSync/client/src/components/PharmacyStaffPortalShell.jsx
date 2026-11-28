import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Boxes,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  HeartPulse,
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
  { to: '/pharmacy/activity', label: 'Activity History', icon: Activity },
  { to: '/profile', label: 'My Profile', icon: UserRound },
];

const pageTitles = {
  '/pharmacy': 'Pharmacy overview',
  '/pharmacy/orders': 'Prescription orders',
  '/pharmacy/inventory': 'Medicine inventory',
  '/pharmacy/stock': 'Stock management',
  '/pharmacy/batches': 'Batch & expiry management',
  '/pharmacy/low-stock': 'Low stock alerts',
  '/pharmacy/dispensing': 'Dispensing history',
  '/pharmacy/purchase-requests': 'Purchase requests',
  '/notifications': 'Notifications',
  '/pharmacy/activity': 'Activity history',
  '/profile': 'My profile',
};

export function PharmacyStaffPortalShell({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveAlert, setLiveAlert] = useState(null);

  const title = pageTitles[location.pathname] || 'Pharmacy workspace';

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

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileOpen && (
        <button
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}

      <aside
        aria-label="Pharmacy staff navigation"
        className={`${collapsed ? 'lg:w-[84px]' : 'lg:w-[256px]'} fixed bottom-0 left-0 top-0 z-50 flex w-[280px] -translate-x-full flex-col border-r border-slate-200 bg-[#102a43] text-white transition-all duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : ''
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <Link className="flex items-center gap-3" onClick={() => setMobileOpen(false)} to="/pharmacy">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500 text-white">
              <HeartPulse aria-hidden="true" size={21} />
            </span>
            {!collapsed && (
              <span>
                <span className="block text-lg font-bold leading-tight">CareSync</span>
                <span className="block text-[11px] font-medium text-slate-300">Pharmacy Portal</span>
              </span>
            )}
          </Link>
          <button
            aria-label="Close navigation"
            className="text-slate-300 lg:hidden"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <X size={20} />
          </button>
        </div>

        <nav aria-label="Pharmacy workspace" className="flex-1 space-y-1 overflow-y-auto p-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                className={({ isActive }) => `flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  collapsed ? 'justify-center' : 'gap-3'
                } ${isActive ? 'bg-teal-500 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
                end={item.end}
                key={item.to}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                to={item.to}
              >
                <Icon aria-hidden="true" className="shrink-0" size={18} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
          <button
            className={`flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white ${
              collapsed ? 'justify-center' : 'gap-3'
            }`}
            onClick={handleLogout}
            title={collapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="shrink-0" size={18} />
            {!collapsed && <span>Log out</span>}
          </button>
        </nav>

        <button
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-12 items-center justify-center border-t border-white/10 text-slate-300 transition hover:text-white lg:flex"
          onClick={() => setCollapsed((value) => !value)}
          type="button"
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </aside>

      <div className={`min-h-screen transition-[padding] ${collapsed ? 'lg:pl-[84px]' : 'lg:pl-[256px]'}`}>
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 xl:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-label="Open navigation"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[#102a43] sm:text-xl">{title}</p>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {user?.firstName} {user?.lastName} · Assigned pharmacy workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              aria-label="Open notifications"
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
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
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
