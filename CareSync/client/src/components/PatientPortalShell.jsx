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
import { ThemeToggle } from './ThemeToggle.jsx';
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

export function PatientPortalShell({ children, theme, onToggleTheme }) {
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
    <div className="cs-portal-root">
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation overlay"
          className="cs-portal-overlay"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        />
      )}

      <aside
        aria-label="Patient portal navigation"
        className={`cs-sidebar cs-sidebar--narrow${sidebarCollapsed ? ' cs-sidebar--collapsed' : ''}${mobileMenuOpen ? ' cs-sidebar--open' : ''}`}
      >
        <div className="cs-sidebar-brand-row">
          <Link
            className="cs-sidebar-brand-link"
            onClick={() => setMobileMenuOpen(false)}
            to="/dashboard"
          >
            <span className="cs-sidebar-logo">
              <HeartPulse aria-hidden="true" size={21} />
            </span>
            {!sidebarCollapsed && (
              <span>
                <span className="cs-sidebar-brand-title">MediMitra</span>
                <span className="cs-sidebar-brand-sub">Patient Portal</span>
              </span>
            )}
          </Link>
          <button
            aria-label="Close navigation"
            className="cs-sidebar-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            type="button"
          >
            <X size={20} />
          </button>
        </div>

        <nav aria-label="Patient workspace" className="cs-sidebar-nav">
          {patientNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                className={({ isActive }) => {
                  const active = isItemActive(item, isActive);
                  return `cs-sidebar-link cs-sidebar-link--roomy${sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''}${active ? ' cs-sidebar-link--active' : ''}`;
                }}
                end={item.end}
                key={item.to}
                onClick={() => setMobileMenuOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                to={item.to}
              >
                <span className="cs-sidebar-link-main">
                  <Icon aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
                  {!sidebarCollapsed && <span className="cs-sidebar-link-label">{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.showBadge && unreadCount > 0 && (
                  <span className="cs-sidebar-badge">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          <button
            className={`cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''}`}
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Logout' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
            {!sidebarCollapsed && <span>Logout</span>}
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

      <div className={`cs-portal-content-wrap cs-portal-content-wrap--narrow${sidebarCollapsed ? ' cs-portal-content-wrap--collapsed' : ''}`}>
        <header className="cs-portal-header">
          <div className="cs-portal-header-left">
            <button
              aria-label="Open navigation"
              className="cs-portal-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              type="button"
            >
              <Menu size={20} />
            </button>
            <div className="cs-portal-heading-wrap">
              <p className="cs-portal-welcome">
                Welcome back, {fullName}
              </p>
              <p className="cs-portal-subline">
                {currentDate} <span aria-hidden="true">·</span> MediMitra Patient Health Coordination
              </p>
            </div>
          </div>

          <div className="cs-portal-header-right">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <Link
              aria-label="Notifications"
              className="cs-portal-bell"
              to="/notifications"
            >
              <Bell aria-hidden="true" size={18} />
              {unreadCount > 0 && (
                <span className="cs-portal-bell-dot" />
              )}
            </Link>

            <div className="cs-portal-profile-wrap">
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open patient profile menu"
                className="cs-portal-profile-btn"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <span className="cs-portal-avatar">
                  {getInitials(user)}
                </span>
                <span className="cs-portal-profile-name">
                  {fullName}
                </span>
                <ChevronDown aria-hidden="true" size={15} />
              </button>

              {profileMenuOpen && (
                <div
                  className="cs-portal-dropdown"
                  role="menu"
                >
                  <div className="cs-portal-dropdown-head">
                    <p className="cs-portal-dropdown-name">{fullName}</p>
                    <p className="cs-portal-dropdown-email">{user?.email}</p>
                  </div>
                  <Link
                    className="cs-portal-dropdown-link cs-portal-dropdown-link--first"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/profile"
                  >
                    My Profile
                  </Link>
                  <Link
                    className="cs-portal-dropdown-link"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/consents"
                  >
                    Shared Record Access
                  </Link>
                  <button
                    className="cs-portal-dropdown-logout"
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
