import { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileHeart,
  FileText,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Microscope,
  Pill,
  ShieldCheck,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { api, withAuthRefresh } from '../services/api.js';

const patientNavItems = [
  { to: '/dashboard', label: 'Dashboard Overview', icon: LayoutDashboard, end: true },
  { to: '/doctors', label: 'Find Doctors', icon: Stethoscope, matchPrefixes: ['/doctors'] },
  { to: '/appointments', label: 'My Appointments', icon: CalendarDays, matchPrefixes: ['/appointments', '/waitlist'] },
  { to: '/lab-bookings', label: 'Lab Tests & Bookings', icon: Microscope, matchPrefixes: ['/lab-bookings', '/lab-tests', '/labs'] },
  { to: '/medical-records', label: 'Medical Records', icon: FileHeart, matchPrefixes: ['/medical-records'] },
  { to: '/prescriptions', label: 'Prescriptions', icon: FileText, matchPrefixes: ['/prescriptions'] },
  { to: '/medicines', label: 'Medicine & Pharmacy', icon: Pill, matchPrefixes: ['/medicines', '/reservations'] },
  { to: '/care-journey', label: 'Care Journey', icon: Activity, matchPrefixes: ['/care-journey'] },
  { to: '/consents', label: 'Shared Record Access', icon: ShieldCheck, matchPrefixes: ['/consents'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, matchPrefixes: ['/notifications'], showBadge: true },
  { to: '/profile', label: 'My Profile', icon: UserRound, matchPrefixes: ['/profile'] },
];

function getFullName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Patient';
}

function getInitials(user) {
  return getFullName(user)
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function PatientPortalShell({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [logoutError, setLogoutError] = useState('');
  const [currentDate] = useState(() =>
    new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  );

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/notifications', { params: { page: 1, limit: 1 } }))
      .then(({ data }) => {
        if (active) setUnreadCount(data.data?.unreadCount || 0);
      })
      .catch(() => {
        // Non-critical header badge
      });
    return () => {
      active = false;
    };
  }, [location.pathname]);

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
      setMobileMenuOpen(false);
      setProfileMenuOpen(false);
      navigate('/', { replace: true });
    } catch {
      setLogoutError('We could not log you out. Please try again.');
    }
  }

  function isItemActive(item, isNavLinkActive) {
    if (isNavLinkActive) return true;
    if (item.matchPrefixes) {
      return item.matchPrefixes.some((prefix) => location.pathname.startsWith(prefix));
    }
    return false;
  }

  const fullName = getFullName(user);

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
        aria-label="Patient portal navigation"
        className={`${sidebarCollapsed ? 'lg:w-[84px]' : 'lg:w-[256px]'} fixed bottom-0 left-0 top-0 z-50 flex w-[280px] -translate-x-full flex-col border-r border-slate-200 bg-[#102a43] text-white transition-all duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : ''
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <Link
            className="flex items-center gap-3 text-left"
            onClick={() => setMobileMenuOpen(false)}
            to="/dashboard"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500 text-white shadow-sm">
              <HeartPulse aria-hidden="true" size={21} />
            </span>
            {!sidebarCollapsed && (
              <span>
                <span className="block text-lg font-bold leading-tight">CareSync</span>
                <span className="block text-[11px] font-medium text-slate-300">Patient Portal</span>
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

        <nav aria-label="Patient workspace" className="flex-1 space-y-1 overflow-y-auto p-3">
          {patientNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                className={({ isActive }) => {
                  const active = isItemActive(item, isActive);
                  return `flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    sidebarCollapsed ? 'justify-center' : 'justify-between gap-3'
                  } ${active ? 'bg-teal-500 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`;
                }}
                end={item.end}
                key={item.to}
                onClick={() => setMobileMenuOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                to={item.to}
              >
                <span className="flex items-center gap-3">
                  <Icon aria-hidden="true" className="shrink-0" size={18} />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.showBadge && unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          <button
            className={`flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white ${
              sidebarCollapsed ? 'justify-center' : 'gap-3'
            }`}
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Logout' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="shrink-0" size={18} />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
        </nav>

        <button
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-12 items-center justify-center border-t border-white/10 text-slate-300 transition hover:text-white lg:flex"
          onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          type="button"
        >
          {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </aside>

      <div className={`min-h-screen transition-[padding] ${sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[256px]'}`}>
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
                Welcome back, {fullName}
              </p>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {currentDate} <span aria-hidden="true">·</span> CareSync Patient Health Coordination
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
                <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" />
              )}
            </Link>

            <div className="relative">
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open patient profile menu"
                className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-slate-700 transition hover:border-teal-200 hover:bg-slate-50"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-50 text-xs font-bold text-teal-900">
                  {getInitials(user)}
                </span>
                <span className="hidden max-w-36 truncate text-sm font-semibold sm:block">
                  {fullName}
                </span>
                <ChevronDown aria-hidden="true" size={15} />
              </button>

              {profileMenuOpen && (
                <div
                  className="absolute right-0 top-12 z-40 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
                  role="menu"
                >
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-[#102a43]">{fullName}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  </div>
                  <Link
                    className="mt-1 block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/profile"
                  >
                    My Profile
                  </Link>
                  <Link
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/consents"
                  >
                    Shared Record Access
                  </Link>
                  <button
                    className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
                    onClick={handleLogout}
                    role="menuitem"
                    type="button"
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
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
