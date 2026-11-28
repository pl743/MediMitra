import { LoaderCircle } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { getRoleDashboardPath } from '../utils/roleNavigation.js';

export function GuestRoute({ children }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="cs-route-loader" role="status">
        <LoaderCircle aria-hidden="true" className="cs-spin cs-route-loader-icon" size={28} />
        <span className="sr-only">Checking your session</span>
      </div>
    );
  }

  if (user) return <Navigate replace to={getRoleDashboardPath(user.role)} />;
  return children;
}
