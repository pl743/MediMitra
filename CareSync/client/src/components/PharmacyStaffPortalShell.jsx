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
import { ThemeToggle } from './ThemeToggle.jsx';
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

export function PharmacyStaffPortalShell({ children, theme, onToggleTheme }) {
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
        aria-label="Pharmacy staff navigation"
        className={`cs-sidebar cs-sidebar--narrow${sidebarCollapsed ? ' cs-sidebar--collapsed' : ''}${
          mobileMenuOpen ? ' cs-sidebar--open' : ''
        }`}
      >
        <div className="cs-sidebar-brand-row">
          <Link
            className="cs-sidebar-brand-link"
            onClick={() => setMobileMenuOpen(false)}
            to="/pharmacy"
          >
            <span className="cs-sidebar-logo">
              <Pill aria-hidden="true" size={21} />
            </span>
            {!sidebarCollapsed && (
              <span>
                <span className="cs-sidebar-brand-title">MediMitra</span>
                <span className="cs-sidebar-brand-sub">Pharmacy Workspace</span>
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

        <nav aria-label="Pharmacy dashboard" className="cs-sidebar-nav">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                className={({ isActive }) =>
                  `cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${
                    sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''
                  }${isActive ? ' cs-sidebar-link--active' : ''}`
                }
                end={item.end}
                key={item.to}
                onClick={() => setMobileMenuOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                to={item.to}
              >
                <Icon aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
                {!sidebarCollapsed && <span className="cs-sidebar-link-label">{item.label}</span>}
              </NavLink>
            );
          })}
          <button
            className={`cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${
              sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''
            }`}
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
            {!sidebarCollapsed && <span>Log out</span>}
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
                Welcome back, {fullName(user)}
              </p>
              <p className="cs-portal-subline">
                {currentDate} <span aria-hidden="true">┬╖</span> Pharmacy Staff{' '}
                <span aria-hidden="true">┬╖</span> {pharmacyName || 'MediMitra Pharmacy Workspace'}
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
                <span className="cs-portal-badge-count">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            <div className="cs-portal-profile-wrap">
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open pharmacy staff profile menu"
                className="cs-portal-profile-btn"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <span className="cs-portal-avatar">
                  {initials}
                </span>
                <span className="cs-portal-profile-name">{fullName(user)}</span>
                <ChevronDown aria-hidden="true" size={15} />
              </button>
              {profileMenuOpen && (
                <div
                  className="cs-portal-dropdown"
                  role="menu"
                >
                  <div className="cs-portal-dropdown-head">
                    <p className="cs-portal-dropdown-name">{fullName(user)}</p>
                    <p className="cs-portal-dropdown-role">
                      Pharmacy Staff ┬╖ {pharmacyName || 'Unassigned pharmacy'}
                    </p>
                  </div>
                  <Link
                    className="cs-portal-dropdown-link cs-portal-dropdown-link--first"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/pharmacy"
                  >
                    Pharmacy overview
                  </Link>
                  <Link
                    className="cs-portal-dropdown-link"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                    to="/profile"
                  >
                    My profile
                  </Link>
                  <button
                    className="cs-portal-dropdown-logout"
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

        <main className="cs-portal-main">
          <div className="cs-portal-intro">
            <p className="cs-page-kicker">{meta.label}</p>
            <p className="cs-page-desc">{meta.description}</p>
          </div>

          {liveAlert && (
            <div
              className="cs-pharmacy-live-alert"
              role="status"
            >
              <div className="cs-pharmacy-live-alert-body">
                <ClipboardCheck aria-hidden="true" className="cs-toast-icon cs-icon-teal" size={18} />
                <div>
                  <p className="cs-toast-title">{liveAlert.title}</p>
                  <p className="cs-toast-msg">{liveAlert.message}</p>
                </div>
              </div>
              <button
                aria-label="Dismiss live alert"
                className="cs-pharmacy-live-alert-close"
                onClick={() => setLiveAlert(null)}
                type="button"
              >
                <X size={16} />
              </button>
            </div>
          )}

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
