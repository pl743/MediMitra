export function getRoleDashboardPath(role) {
  switch (role) {
    case 'doctor':
      return '/doctor';
    case 'lab_staff':
      return '/lab-dashboard';
    case 'admin':
      return '/admin/dashboard';
    case 'pharmacist':
      return '/pharmacy/inventory';
    case 'patient':
    default:
      return '/dashboard';
  }
}
