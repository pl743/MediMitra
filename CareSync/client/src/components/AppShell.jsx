import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Brand } from './Brand.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';
import { PatientPortalShell } from './PatientPortalShell.jsx';
import { LabStaffPortalShell } from './LabStaffPortalShell.jsx';
import { PharmacyStaffPortalShell } from './PharmacyStaffPortalShell.jsx';
import { useAuth } from '../context/useAuth.js';
import { getRoleDashboardPath } from '../utils/roleNavigation.js';

const currentYear = new Date().getFullYear();

const navigation = [
  { to: '/', label: 'Home', end: true },
  { to: '/doctors', label: 'Doctors' },
  { to: '/lab-tests', label: 'Lab tests' },
  { to: '/medicines', label: 'Medicines' },
];

const publicNavigation = [
  { to: '/', label: 'Home', end: true },
  { to: '/#features', label: 'Features' },
  { to: '/#how-it-works', label: 'How It Works' },
  { to: '/#trust-security', label: 'About Us' },
];

const doctorNavigation = [
  { to: '/doctor', label: 'Doctor dashboard' },
  { to: '/notifications', label: 'Notifications' },
];

const adminNavigation = [
  { to: '/admin', label: 'Admin dashboard' },
  { to: '/notifications', label: 'Notifications' },
];

const roleNavigation = {
  patient: [
    { to: '/dashboard', label: 'Overview' },
    { to: '/appointments', label: 'Appointments' },
    { to: '/doctors', label: 'Doctors' },
    { to: '/lab-tests', label: 'Lab tests' },
    { to: '/lab-bookings', label: 'Lab bookings' },
    { to: '/prescriptions', label: 'Prescriptions' },
    { to: '/medicines', label: 'Medicines' },
    { to: '/care-journey', label: 'Medical records' },
    { to: '/reservations/my', label: 'Medicine reservations' },
    { to: '/waitlist', label: 'Appointment waitlist' },
    { to: '/consents', label: 'Record sharing' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/profile', label: 'Account profile' },
  ],
  doctor: [
    { to: '/doctor', label: 'Overview' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/profile', label: 'Account profile' },
  ],
  lab_staff: [
    { to: '/lab-dashboard', label: 'Overview' },
    { to: '/lab-dashboard#bookings', label: 'Lab bookings' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/profile', label: 'Account profile' },
  ],
  admin: [
    { to: '/admin', label: 'Overview' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/profile', label: 'Account profile' },
  ],
  pharmacist: [
    { to: '/pharmacy', label: 'Overview' },
    { to: '/pharmacy/orders', label: 'Prescription orders' },
    { to: '/pharmacy/inventory', label: 'Medicine inventory' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/profile', label: 'My profile' },
  ],
};

export function AppShell({ theme, onToggleTheme }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const { user, logout } = useAuth();
  const location = useLocation();
  const sidebarLinks = user ? (roleNavigation[user.role] || []) : [];
  const links = user?.role === 'patient'
    ? [
      ...navigation,
      { to: '/appointments', label: 'My appointments' },
      { to: '/prescriptions', label: 'My prescriptions' },
      { to: '/lab-bookings', label: 'My lab bookings' },
      { to: '/reservations/my', label: 'My reservations' },
      { to: '/care-journey', label: 'Care journey' },
      { to: '/waitlist', label: 'My waitlist' },
      { to: '/consents', label: 'Record sharing' },
      { to: '/notifications', label: 'Notifications' },
    ]
    : user?.role === 'doctor'
      ? doctorNavigation
      : user?.role === 'admin'
        ? adminNavigation
        : user?.role === 'pharmacist'
      ? [{ to: '/pharmacy', label: 'Pharmacy portal' }, { to: '/notifications', label: 'Notifications' }]
      : user
        ? [...navigation, { to: '/notifications', label: 'Notifications' }]
    : publicNavigation;
  const navigate = useNavigate();

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
      setIsMenuOpen(false);
      navigate('/', { replace: true });
    } catch {
      setLogoutError('We could not log you out. Please try again.');
    }
  }

  const closeMenu = () => setIsMenuOpen(false);

  const patientPortalPrefixes = [
    '/dashboard',
    '/doctors',
    '/appointments',
    '/lab-tests',
    '/lab-bookings',
    '/labs',
    '/medical-records',
    '/prescriptions',
    '/medicines',
    '/reservations',
    '/care-journey',
    '/consents',
    '/notifications',
    '/profile',
    '/waitlist',
  ];

  if (
    user?.role === 'lab_staff' &&
    (
      location.pathname.startsWith('/lab-dashboard') ||
      location.pathname === '/notifications' ||
      location.pathname === '/profile'
    )
  ) {
    return (
      <LabStaffPortalShell theme={theme} onToggleTheme={onToggleTheme}>
        <Outlet />
      </LabStaffPortalShell>
    );
  }

  if (
    user?.role === 'pharmacist' &&
    !location.pathname.startsWith('/login') &&
    !location.pathname.startsWith('/register')
  ) {
    return (
      <PharmacyStaffPortalShell theme={theme} onToggleTheme={onToggleTheme}>
        <Outlet />
      </PharmacyStaffPortalShell>
    );
  }

  if (
    (user?.role === 'admin' && location.pathname === '/admin/dashboard') ||
    (user?.role === 'doctor' && location.pathname === '/doctor')
  ) {
    return <Outlet />;
  }

  if (
    user?.role === 'patient' &&
    patientPortalPrefixes.some((prefix) => location.pathname.startsWith(prefix))
  ) {
    return (
      <PatientPortalShell theme={theme} onToggleTheme={onToggleTheme}>
        <Outlet />
      </PatientPortalShell>
    );
  }

  return (
    <div className="cs-app-shell">
      <header className="cs-header">
        <div className="cs-header-inner">
          <Brand />
          <nav aria-label="Main navigation" className="cs-desktop-nav">
            {links.map((item) =>
              item.to.includes('#') ? (
                <Link className="cs-nav-link" key={item.to} to={item.to}>
                  {item.label}
                </Link>
              ) : (
                <NavLink
                  className={({ isActive }) =>
                    `cs-nav-link${isActive ? ' cs-nav-link--active' : ''}`
                  }
                  end={item.end}
                  key={item.to}
                  to={item.to}
                >
                  {item.label}
                </NavLink>
              )
            )}
          </nav>
          <div className="cs-desktop-actions">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            {user ? (
              <>
                <Link className="quiet-link cs-dashboard-link" to={getRoleDashboardPath(user.role)}>
                  Dashboard
                </Link>
                <button className="btn-secondary btn-compact" onClick={handleLogout} type="button">
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link className="quiet-link cs-login-link" to="/login">
                  Login
                </Link>
                <Link className="btn-primary btn-header-cta" to="/register">
                  Get Started
                </Link>
              </>
            )}
          </div>
          <div className="cs-mobile-header-actions">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              aria-expanded={isMenuOpen}
              aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="focus-ring cs-menu-toggle"
              onClick={() => setIsMenuOpen((open) => !open)}
              type="button"
            >
              {isMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {isMenuOpen && (
          <nav aria-label="Mobile navigation" className="cs-mobile-nav">
            <div className="cs-mobile-nav-inner">
              {links.map((item) =>
                item.to.includes('#') ? (
                  <Link className="cs-mobile-nav-link" key={item.to} onClick={closeMenu} to={item.to}>
                    {item.label}
                  </Link>
                ) : (
                  <NavLink
                    className={({ isActive }) =>
                      `cs-mobile-nav-link${isActive ? ' cs-mobile-nav-link--active' : ''}`
                    }
                    end={item.end}
                    key={item.to}
                    onClick={closeMenu}
                    to={item.to}
                  >
                    {item.label}
                  </NavLink>
                )
              )}
              {user ? (
                <>
                  <Link className="cs-mobile-nav-link" onClick={closeMenu} to={getRoleDashboardPath(user.role)}>
                    Dashboard
                  </Link>
                  <button className="btn-secondary cs-mobile-logout-btn" onClick={handleLogout} type="button">
                    Log out
                  </button>
                </>
              ) : (
                <div className="cs-mobile-auth-grid">
                  <Link className="btn-secondary" onClick={closeMenu} to="/login">
                    Log in
                  </Link>
                  <Link className="btn-primary" onClick={closeMenu} to="/register">
                    Register
                  </Link>
                </div>
              )}
              {logoutError && <p className="cs-logout-error-mobile" role="alert">{logoutError}</p>}
            </div>
          </nav>
        )}
      </header>

      <div className="cs-workspace-body">
        {sidebarLinks.length > 0 && user?.role !== 'admin' && !(user?.role === 'doctor' && location.pathname === '/doctor') && (
          <aside aria-label={`${user.role.replaceAll('_', ' ')} navigation`} className="cs-workspace-aside">
            <p className="cs-workspace-label">
              {user.role.replaceAll('_', ' ')} workspace
            </p>
            <nav aria-label="Workspace navigation" className="cs-workspace-nav">
              {sidebarLinks.map((item) => (
                <NavLink
                  className={({ isActive }) =>
                    `cs-workspace-link${isActive ? ' cs-workspace-link--active' : ''}`
                  }
                  end={item.to === '/dashboard' || item.to === '/doctor' || item.to === '/lab-dashboard' || item.to === '/admin'}
                  key={item.to}
                  to={item.to}
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </aside>
        )}
        <main className="page-shell cs-main-content">
          {logoutError && !isMenuOpen && (
            <p className="cs-logout-error-main" role="alert">
              {logoutError}
            </p>
          )}
          <Outlet />
        </main>
      </div>

      <footer className="cs-footer">
        <div className="cs-footer-inner">
          <div className="cs-footer-grid">
            <div>
              <Brand footer />
              <p className="cs-footer-tagline">
                A unified healthcare coordination platform connecting patients, doctors, diagnostic laboratories, and pharmacies.
              </p>
              {user?.isDemoAccount && (
                <p className="cs-footer-demo-note" role="note">
                  Demonstration account: all records shown are fictional and are not medical advice.
                </p>
              )}
            </div>
            <div>
              <p className="cs-footer-heading">Platform</p>
              <ul className="cs-footer-links">
                <li><Link className="cs-footer-link" to="/">Home</Link></li>
                <li><Link className="cs-footer-link" to="/#features">Features</Link></li>
                <li><Link className="cs-footer-link" to="/#how-it-works">How It Works</Link></li>
                <li><Link className="cs-footer-link" to="/doctors">Find Doctors</Link></li>
                <li><Link className="cs-footer-link" to="/lab-tests">Lab Tests</Link></li>
                <li><Link className="cs-footer-link" to="/medicines">Medicines</Link></li>
              </ul>
            </div>
            <div>
              <p className="cs-footer-heading">Account</p>
              <ul className="cs-footer-links">
                {user ? (
                  <li><Link className="cs-footer-link" to={getRoleDashboardPath(user.role)}>Go to Dashboard</Link></li>
                ) : (
                  <>
                    <li><Link className="cs-footer-link" to="/login">Login</Link></li>
                    <li><Link className="cs-footer-link" to="/register">Get Started / Register</Link></li>
                  </>
                )}
                <li><Link className="cs-footer-link" to="/#trust-security">Trust &amp; Security</Link></li>
              </ul>
            </div>
          </div>
          <div className="cs-footer-bottom">
            <p className="cs-footer-meta">© {currentYear} MediMitra. All rights reserved.</p>
            <p className="cs-footer-meta">Smart Healthcare Management System</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
