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
      <div className="mx-auto flex min-h-[50vh] max-w-7xl items-center justify-center px-5" role="status">
        <LoaderCircle aria-hidden="true" className="animate-spin text-teal-800" size={28} />
        <span className="sr-only">Checking your session</span>
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <ErrorState message={sessionError} onRetry={retrySession} />
        <p className="mt-4 text-center text-sm text-slate-600">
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
