import { useState } from 'react';
import { ArrowRight, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage } from '../services/api.js';
import { getRoleDashboardPath } from '../utils/roleNavigation.js';

export function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    role: 'patient',
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateValue(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const { data } = await api.post(
        isRegister ? '/auth/register' : '/auth/login',
        isRegister
          ? {
              firstName: values.firstName,
              lastName: values.lastName,
              email: values.email,
              password: values.password,
              phone: values.phone || undefined,
              role: values.role,
            }
          : { email: values.email, password: values.password }
      );
      setUser(data.data.user, data.message);
      navigate(getRoleDashboardPath(data.data.user.role), { replace: true });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          'We could not reach CareSync. Check that the backend is running and try again.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="container-page">
      <div className="cs-auth-card">
        <aside className="cs-auth-aside">
          <div>
            <span className="cs-auth-badge">
              <ShieldCheck aria-hidden="true" size={24} />
            </span>
            <p className="cs-auth-aside-eyebrow">Care, connected</p>
            <h2 className="cs-auth-aside-title">
              A more considered way to manage your care journey.
            </h2>
            <p className="cs-auth-aside-copy">
              Your CareSync account brings your platform experience together in one place.
            </p>
          </div>
          <p className="cs-auth-aside-note">
            Sign in only on a device you trust. Your session is managed with secure cookies.
          </p>
        </aside>

        <section className="cs-auth-panel">
          <p className="eyebrow">{isRegister ? 'Join CareSync' : 'Welcome back'}</p>
          <h1 className="cs-auth-title">
            {isRegister ? 'Create your account' : 'Sign in to CareSync'}
          </h1>
          <p className="cs-auth-subtitle">
            {isRegister
              ? 'Enter your details to get started. Provider accounts may require verification.'
              : 'Use the email and password associated with your account.'}
          </p>

          <form className="cs-auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <div className="cs-auth-name-grid">
                <label className="cs-field-label" htmlFor="firstName">
                  First name
                  <input
                    autoComplete="given-name"
                    className="form-control cs-field-control"
                    id="firstName"
                    maxLength={50}
                    minLength={2}
                    name="firstName"
                    onChange={updateValue}
                    required
                    autoCapitalize="words"
                    value={values.firstName}
                  />
                </label>
                <label className="cs-field-label" htmlFor="lastName">
                  Last name
                  <input
                    autoComplete="family-name"
                    className="form-control cs-field-control"
                    id="lastName"
                    maxLength={50}
                    minLength={2}
                    name="lastName"
                    onChange={updateValue}
                    required
                    autoCapitalize="words"
                    value={values.lastName}
                  />
                </label>
              </div>
            )}

            <label className="cs-field-label" htmlFor="email">
              Email address
              <input
                autoComplete="email"
                className="form-control cs-field-control"
                id="email"
                name="email"
                onChange={updateValue}
                required
                type="email"
                value={values.email}
              />
            </label>

            {isRegister && (
              <label className="cs-field-label" htmlFor="phone">
                Phone <span className="cs-field-optional">(optional)</span>
                <input
                  autoComplete="tel"
                  className="form-control cs-field-control"
                  id="phone"
                  maxLength={15}
                  name="phone"
                  onChange={updateValue}
                  type="tel"
                  value={values.phone}
                />
              </label>
            )}

            <label className="cs-field-label" htmlFor="password">
              Password
              <input
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                className="form-control cs-field-control"
                id="password"
                maxLength={72}
                minLength={isRegister ? 8 : 1}
                name="password"
                onChange={updateValue}
                pattern={isRegister ? '(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,72}' : undefined}
                required
                type="password"
                value={values.password}
              />
              {isRegister && (
                <span className="cs-field-help">
                  Use at least 8 characters with an uppercase letter, a lowercase letter, and a number.
                </span>
              )}
            </label>

            {isRegister && (
              <label className="cs-field-label" htmlFor="role">
                Account type
                <select className="form-control cs-field-control" id="role" name="role" onChange={updateValue} value={values.role}>
                  <option value="patient">Patient</option>
                  <option value="doctor">Doctor</option>
                  <option value="lab_staff">Lab staff</option>
                  <option value="pharmacist">Pharmacist</option>
                </select>
                <span className="cs-field-help">
                  Provider accounts are subject to approval by an administrator.
                </span>
              </label>
            )}

            {error && <p className="cs-auth-error" role="alert">{error}</p>}

            <button className="btn-primary cs-auth-submit" disabled={isSubmitting} type="submit">
              {isSubmitting ? (
                <>
                  <LoaderCircle aria-hidden="true" className="cs-spin" size={17} />
                  {isRegister ? 'Creating account…' : 'Signing in…'}
                </>
              ) : (
                <>
                  {isRegister ? 'Create account' : 'Sign in'}
                  <ArrowRight aria-hidden="true" size={17} />
                </>
              )}
            </button>
          </form>

          <p className="cs-auth-switch">
            {isRegister ? 'Already have an account?' : 'New to CareSync?'}{' '}
            <Link className="quiet-link" to={isRegister ? '/login' : '/register'}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
