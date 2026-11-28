import { useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  LogOut,
  Menu,
  Microscope,
  UserRound,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';

const navigation = [
  { to: '/lab-dashboard', label: 'Overview', icon: HeartPulse, end: true },
  { to: '/lab-dashboard/requests', label: 'Test Requests', icon: ClipboardList },
  { to: '/lab-dashboard/sample-collection', label: 'Sample Collection', icon: CheckCircle2 },
  { to: '/lab-dashboard/processing', label: 'Processing Queue', icon: FlaskConical },
  { to: '/lab-dashboard/results', label: 'Test Results', icon: Microscope },
  { to: '/lab-dashboard/reports', label: 'Medical Reports', icon: ClipboardList },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/lab-dashboard/activity', label: 'Activity History', icon: Activity },
  { to: '/profile', label: 'My Profile', icon: UserRound },
];

const pageTitles = {
  '/lab-dashboard': 'Laboratory overview',
  '/lab-dashboard/requests': 'Test requests',
  '/lab-dashboard/sample-collection': 'Sample collection',
  '/lab-dashboard/processing': 'Processing queue',
  '/lab-dashboard/results': 'Test results',
  '/lab-dashboard/reports': 'Medical reports',
  '/notifications': 'Notifications',
  '/lab-dashboard/activity': 'Activity history',
  '/profile': 'My profile',
  '/lab-dashboard/catalog': 'Laboratory settings',
};

export function LabStaffPortalShell({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const title = pageTitles[location.pathname] || 'Laboratory workspace';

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
        aria-label="Laboratory staff navigation"
        className={`${collapsed ? 'lg:w-[84px]' : 'lg:w-[256px]'} fixed bottom-0 left-0 top-0 z-50 flex w-[280px] -translate-x-full flex-col border-r border-slate-200 bg-[#102a43] text-white transition-all duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : ''
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <Link className="flex items-center gap-3" onClick={() => setMobileOpen(false)} to="/lab-dashboard">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500 text-white">
              <HeartPulse aria-hidden="true" size={21} />
            </span>
            {!collapsed && (
              <span>
                <span className="block text-lg font-bold leading-tight">CareSync</span>
                <span className="block text-[11px] font-medium text-slate-300">Laboratory Portal</span>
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
        <nav aria-label="Laboratory workspace" className="flex-1 space-y-1 overflow-y-auto p-3">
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
                {!collapsed && <span>{item.label}</span>}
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
                {user?.firstName} {user?.lastName} · Assigned laboratory workspace
              </p>
            </div>
          </div>
          <Link
            aria-label="Open notifications"
            className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-900"
            to="/notifications"
          >
            <Bell aria-hidden="true" size={18} />
          </Link>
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
