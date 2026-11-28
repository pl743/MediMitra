import { LoaderCircle } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ErrorState } from './PageStates.jsx';
import { useAuth } from '../context/useAuth.js';
import { getRoleDashboardPath } from '../utils/roleNavigation.js';

export function ProtectedRoute({ children, allowedRoles }) {
  const { user, isLoading, sessionError, retrySession } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="cs-route-loader" role="status">
        <LoaderCircle aria-hidden="true" className="cs-spin cs-route-loader-icon" size={28} />
        <span className="sr-only">Checking your session</span>
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="container-page">
        <ErrorState message={sessionError} onRetry={retrySession} />
        <p className="cs-route-error-hint">
          You can also <Link className="quiet-link" to="/login">go to sign in</Link>.
        </p>
      </div>
    );
  }

  if (!user) return <Navigate replace state={{ from: location }} to="/" />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate replace to={getRoleDashboardPath(user.role)} />;
  }
  return children;
}
