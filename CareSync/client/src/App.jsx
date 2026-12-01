import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.jsx';
import { AuthForm } from './components/AuthForm.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { GuestRoute } from './components/GuestRoute.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { DoctorsPage } from './pages/DoctorsPage.jsx';
import { DoctorProfilePage } from './pages/DoctorProfilePage.jsx';
import { CareJourneyPage } from './pages/CareJourneyPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LabTestsPage } from './pages/LabTestsPage.jsx';
import { LabDetailsPage } from './pages/LabDetailsPage.jsx';
import { LabTestDetailPage } from './pages/LabTestDetailPage.jsx';
import { MedicinesPage } from './pages/MedicinesPage.jsx';
import { MyAppointmentsPage } from './pages/MyAppointmentsPage.jsx';
import { MyLabBookingsPage } from './pages/MyLabBookingsPage.jsx';
import { MyReservationsPage } from './pages/MyReservationsPage.jsx';
import { PharmacyInventoryPage } from './pages/PharmacyInventoryPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';
import { ConsentManagementPage } from './pages/ConsentManagementPage.jsx';
import { MyWaitlistPage } from './pages/MyWaitlistPage.jsx';
import { DoctorDashboardPage } from './pages/DoctorDashboardPage.jsx';
import { MyPrescriptionsPage } from './pages/MyPrescriptionsPage.jsx';
import { useAuth } from './context/useAuth.js';
import { getRoleDashboardPath } from './utils/roleNavigation.js';
import { LabDashboardPage } from './pages/LabDashboardPage.jsx';
import { LabStaffPortalPage } from './pages/LabStaffPortalPage.jsx';
import { LabStaffProfilePage } from './pages/LabStaffProfilePage.jsx';
import { PharmacyStaffPortalPage } from './pages/PharmacyStaffPortalPage.jsx';
import { PharmacyStaffProfilePage } from './pages/PharmacyStaffProfilePage.jsx';
import { AccountProfilePage } from './pages/AccountProfilePage.jsx';
import { MedicalRecordsPage } from './pages/MedicalRecordsPage.jsx';

function RoleDashboardPage() {
  const { user } = useAuth();
  const dashboardPath = getRoleDashboardPath(user?.role);
  if (dashboardPath !== '/dashboard') return <Navigate to={dashboardPath} replace />;
  return <DashboardPage />;
}

function RoleProfilePage() {
  const { user } = useAuth();
  if (user?.role === 'lab_staff') return <LabStaffProfilePage />;
  if (user?.role === 'pharmacist') return <PharmacyStaffProfilePage />;
  return <AccountProfilePage />;
}

function PharmacyInventoryRoute() {
  const { user } = useAuth();
  return user?.role === 'pharmacist' ? <PharmacyStaffPortalPage /> : <PharmacyInventoryPage />;
}

function App() {
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem('medimitra-theme');
    return savedTheme === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('medimitra-theme', theme);
  }, [theme]);

  function toggleTheme() {
    setTheme((prevTheme) => (prevTheme === 'dark' ? 'light' : 'dark'));
  }

  return (
    <AuthProvider>
      <Routes>
        <Route element={<AppShell theme={theme} onToggleTheme={toggleTheme} />}>
          <Route index element={<GuestRoute><HomePage /></GuestRoute>} />
          <Route path="home" element={<GuestRoute><HomePage /></GuestRoute>} />
          <Route path="doctors" element={<DoctorsPage />} />
          <Route path="doctors/:doctorId" element={<DoctorProfilePage />} />
          <Route path="lab-tests" element={<LabTestsPage />} />
          <Route path="lab-tests/:testId" element={<LabTestDetailPage />} />
          <Route path="labs/:labId" element={<LabDetailsPage />} />
          <Route path="medicines" element={<MedicinesPage />} />
          <Route
            path="medical-records"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <MedicalRecordsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="care-journey"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <CareJourneyPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="consents"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <ConsentManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="waitlist"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <MyWaitlistPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin"
            element={<Navigate to="/admin/dashboard" replace />}
          />
          <Route
            path="admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboardPage theme={theme} onToggleTheme={toggleTheme} />
              </ProtectedRoute>
            }
          />
          <Route
            path="notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="login"
            element={
              <GuestRoute>
                <AuthForm mode="login" />
              </GuestRoute>
            }
          />
          <Route
            path="register"
            element={
              <GuestRoute>
                <AuthForm mode="register" />
              </GuestRoute>
            }
          />
          <Route
            path="dashboard"
            element={
              <ProtectedRoute>
                <RoleDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="doctor"
            element={
              <ProtectedRoute allowedRoles={['doctor']}>
                <DoctorDashboardPage theme={theme} onToggleTheme={toggleTheme} />
              </ProtectedRoute>
            }
          />
          <Route
            path="lab-dashboard"
            element={
              <ProtectedRoute allowedRoles={['lab_staff']}>
                <LabStaffPortalPage />
              </ProtectedRoute>
            }
          />
          {['requests', 'sample-collection', 'processing', 'results', 'reports', 'activity'].map((section) => (
            <Route
              element={
                <ProtectedRoute allowedRoles={['lab_staff']}>
                  <LabStaffPortalPage />
                </ProtectedRoute>
              }
              key={section}
              path={`lab-dashboard/${section}`}
            />
          ))}
          <Route
            path="lab-dashboard/catalog"
            element={
              <ProtectedRoute allowedRoles={['lab_staff']}>
                <LabDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="profile"
            element={
              <ProtectedRoute>
                <RoleProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="appointments"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <MyAppointmentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="prescriptions"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <MyPrescriptionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="lab-bookings"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <MyLabBookingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="reservations/my"
            element={
              <ProtectedRoute allowedRoles={['patient']}>
                <MyReservationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="pharmacy"
            element={
              <ProtectedRoute allowedRoles={['pharmacist']}>
                <PharmacyStaffPortalPage />
              </ProtectedRoute>
            }
          />
          {['orders', 'stock', 'batches', 'low-stock', 'dispensing', 'purchase-requests', 'activity'].map((section) => (
            <Route
              element={
                <ProtectedRoute allowedRoles={['pharmacist']}>
                  <PharmacyStaffPortalPage />
                </ProtectedRoute>
              }
              key={section}
              path={`pharmacy/${section}`}
            />
          ))}
          <Route
            path="pharmacy/inventory"
            element={
              <ProtectedRoute allowedRoles={['pharmacist', 'admin']}>
                <PharmacyInventoryRoute />
              </ProtectedRoute>
            }
          />
          <Route path="404" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}

export default App;
