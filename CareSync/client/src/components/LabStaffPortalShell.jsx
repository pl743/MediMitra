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
import { ThemeToggle } from './ThemeToggle.jsx';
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

export function LabStaffPortalShell({ children, theme, onToggleTheme }) {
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
    <div className="cs-portal-root">
      {mobileOpen && (
        <button
          aria-label="Close navigation overlay"
          className="cs-portal-overlay"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}
      <aside
        aria-label="Laboratory staff navigation"
        className={`cs-sidebar${collapsed ? ' cs-sidebar--collapsed' : ''}${mobileOpen ? ' cs-sidebar--open' : ''}`}
      >
        <div className="cs-sidebar-brand-row">
          <Link className="cs-sidebar-brand-link" onClick={() => setMobileOpen(false)} to="/lab-dashboard">
            <span className="cs-sidebar-logo">
              <HeartPulse aria-hidden="true" size={21} />
            </span>
            {!collapsed && (
              <span>
                <span className="cs-sidebar-brand-title">MediMitra</span>
                <span className="cs-sidebar-brand-sub">Laboratory Portal</span>
              </span>
            )}
          </Link>
          <button
            aria-label="Close navigation"
            className="cs-sidebar-close-btn"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <X size={20} />
          </button>
        </div>
        <nav aria-label="Laboratory workspace" className="cs-sidebar-nav">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                className={({ isActive }) => `cs-sidebar-link cs-sidebar-link--logout${
                  collapsed ? ' cs-sidebar-link--collapsed' : ''
                }${isActive ? ' cs-sidebar-link--active' : ''}`}
                end={item.end}
                key={item.to}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                to={item.to}
              >
                <Icon aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
          <button
            className={`cs-sidebar-link cs-sidebar-link--logout${
              collapsed ? ' cs-sidebar-link--collapsed' : ''
            }`}
            onClick={handleLogout}
            title={collapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
            {!collapsed && <span>Log out</span>}
          </button>
        </nav>
        <button
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="cs-sidebar-collapse-btn"
          onClick={() => setCollapsed((value) => !value)}
          type="button"
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </aside>

      <div className={`cs-portal-content-wrap${collapsed ? ' cs-portal-content-wrap--collapsed' : ''}`}>
        <header className="cs-portal-header">
          <div className="cs-portal-header-left">
            <button
              aria-label="Open navigation"
              className="cs-portal-menu-btn"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <Menu size={20} />
            </button>
            <div className="cs-portal-heading-wrap">
              <p className="cs-portal-welcome">{title}</p>
              <p className="cs-portal-subline">
                {user?.firstName} {user?.lastName} ┬╖ Assigned laboratory workspace
              </p>
            </div>
          </div>
          <div className="cs-portal-header-right">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <Link
              aria-label="Open notifications"
              className="cs-portal-bell"
              to="/notifications"
            >
              <Bell aria-hidden="true" size={18} />
            </Link>
          </div>
        </header>
        <main className="cs-portal-main">
          {logoutError && (
            <p className="cs-portal-logout-err" role="alert">
              {logoutError}
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
