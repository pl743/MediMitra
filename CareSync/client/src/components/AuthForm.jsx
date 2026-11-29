import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Brand } from './Brand.jsx';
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
    confirmPassword: '',
    phone: '',
    role: 'patient',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateValue(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (isRegister && values.password !== values.confirmPassword) {
      setError('Passwords do not match. Please enter the same password in both fields.');
      return;
    }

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
          'We could not reach MediMitra. Check that the backend is running and try again.'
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
            <Brand footer />
            <span className="cs-auth-badge cs-auth-badge--spaced">
              <ShieldCheck aria-hidden="true" size={24} />
            </span>
            <p className="cs-auth-aside-eyebrow">Care, connected</p>
            <h2 className="cs-auth-aside-title">
              {isRegister
                ? 'Start coordinating your healthcare in one place.'
                : 'A more considered way to manage your care journey.'}
            </h2>
            <p className="cs-auth-aside-copy">
              Your MediMitra account connects appointments, diagnostic lab bookings, prescriptions, and consent-controlled medical records.
            </p>
            <ul className="cs-auth-aside-list">
              <li className="cs-auth-aside-list-item">
                <CheckCircle2 aria-hidden="true" size={16} />
                <span>Role-based portals for patients and providers</span>
              </li>
              <li className="cs-auth-aside-list-item">
                <CheckCircle2 aria-hidden="true" size={16} />
                <span>Record-specific patient consent controls</span>
              </li>
              <li className="cs-auth-aside-list-item">
                <CheckCircle2 aria-hidden="true" size={16} />
                <span>Secure cookie-backed session handling</span>
              </li>
            </ul>
          </div>
          <p className="cs-auth-aside-note">
            Sign in only on a device you trust. Your session is managed with secure HTTP-only cookies.
          </p>
        </aside>

        <section className="cs-auth-panel">
          <div className="cs-auth-panel-top">
            <div className="cs-auth-mobile-brand">
              <Brand />
            </div>
            <Link className="quiet-link cs-auth-back-link" to="/">
              <ArrowLeft aria-hidden="true" size={15} /> Back to home
            </Link>
          </div>

          <p className="eyebrow cs-auth-kicker">{isRegister ? 'Join MediMitra' : 'Welcome back'}</p>
          <h1 className="cs-auth-title">
            {isRegister ? 'Create your account' : 'Sign in to MediMitra'}
          </h1>
          <p className="cs-auth-subtitle">
            {isRegister
              ? 'Enter your details to get started. Provider accounts require administrator verification.'
              : 'Use the email and password associated with your MediMitra account.'}
          </p>

          <form className="cs-auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <div className="cs-auth-name-grid">
                <label className="cs-field-label" htmlFor="firstName">
                  First name
                  <input
                    autoCapitalize="words"
                    autoComplete="given-name"
                    className="form-control cs-field-control"
                    id="firstName"
                    maxLength={50}
                    minLength={2}
                    name="firstName"
                    onChange={updateValue}
                    placeholder="e.g. Aarav"
                    required
                    value={values.firstName}
                  />
                </label>
                <label className="cs-field-label" htmlFor="lastName">
                  Last name
                  <input
                    autoCapitalize="words"
                    autoComplete="family-name"
                    className="form-control cs-field-control"
                    id="lastName"
                    maxLength={50}
                    minLength={2}
                    name="lastName"
                    onChange={updateValue}
                    placeholder="e.g. Kulkarni"
                    required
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
                placeholder="you@example.com"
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
                  placeholder="e.g. +91 9876543210"
                  type="tel"
                  value={values.phone}
                />
              </label>
            )}

            <label className="cs-field-label" htmlFor="password">
              Password
              <div className="cs-password-wrap cs-field-control">
                <input
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  className="form-control cs-password-input"
                  id="password"
                  maxLength={72}
                  minLength={isRegister ? 8 : 1}
                  name="password"
                  onChange={updateValue}
                  pattern={isRegister ? '(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,72}' : undefined}
                  placeholder={isRegister ? 'Create a strong password' : 'Enter your password'}
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={values.password}
                />
                <button
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="cs-password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  type="button"
                >
                  {showPassword ? <EyeOff aria-hidden="true" size={17} /> : <Eye aria-hidden="true" size={17} />}
                </button>
              </div>
              {isRegister && (
                <span className="cs-field-help">
                  Use at least 8 characters with an uppercase letter, a lowercase letter, and a number.
                </span>
              )}
            </label>

            {isRegister && (
              <label className="cs-field-label" htmlFor="confirmPassword">
                Confirm password
                <div className="cs-password-wrap cs-field-control">
                  <input
                    autoComplete="new-password"
                    className="form-control cs-password-input"
                    id="confirmPassword"
                    maxLength={72}
                    minLength={8}
                    name="confirmPassword"
                    onChange={updateValue}
                    placeholder="Re-enter your password"
                    required
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={values.confirmPassword}
                  />
                  <button
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="cs-password-toggle"
                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                    type="button"
                  >
                    {showConfirmPassword ? <EyeOff aria-hidden="true" size={17} /> : <Eye aria-hidden="true" size={17} />}
                  </button>
                </div>
              </label>
            )}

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
            {isRegister ? 'Already have an account?' : 'New to MediMitra?'}{' '}
            <Link className="quiet-link" to={isRegister ? '/login' : '/register'}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
