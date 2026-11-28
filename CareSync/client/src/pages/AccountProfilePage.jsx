import { useState } from 'react';
import { CircleUserRound, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

export function AccountProfilePage() {
  const { user, setUser } = useAuth();
  const [draft, setDraft] = useState({
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phone: user.phone || '',
    age: user.age ?? '',
    gender: user.gender || '',
    city: user.city || '',
    state: user.state || '',
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const payload = {
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        phone: draft.phone.trim() || undefined,
        age: draft.age === '' ? undefined : Number(draft.age),
        gender: draft.gender || undefined,
        city: draft.city.trim() || undefined,
        state: draft.state.trim() || undefined,
      };
      const response = await withAuthRefresh(() => api.patch('/auth/profile', payload));
      setUser(response.data.data.user);
      setNotice('Your profile has been updated.');
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setError(getApiErrorMessage(requestError, 'Your profile could not be updated.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="cs-page-stack">
      <div>
        <p className="cs-page-kicker">My Profile</p>
        <p className="cs-page-desc">
          Manage your personal contact and demographic details. Role and account security fields are protected.
        </p>
      </div>

      <section className="cs-panel-card cs-profile-card-pad">
        <div className="cs-profile-banner">
          <span className="cs-profile-avatar-lg">
            <CircleUserRound aria-hidden="true" size={28} />
          </span>
          <div className="cs-profile-identity">
            <h2 className="cs-section-heading-navy">
              {user.firstName} {user.lastName}
            </h2>
            <p className="cs-profile-email">{user.email}</p>
          </div>
          <div className="cs-profile-badges">
            <span className="cs-profile-badge cs-profile-badge--caps cs-tone-teal">
              <ShieldCheck aria-hidden="true" size={14} /> {user.role?.replace('_', ' ')}
            </span>
            <span className="cs-profile-badge cs-tone-slate">
              <Lock aria-hidden="true" size={13} /> {user.isActive !== false ? 'Active Account' : 'Inactive'}
            </span>
          </div>
        </div>

        <form className="cs-profile-form-grid" onSubmit={saveProfile}>
          <label className="cs-form-label">
            First name
            <input
              autoComplete="given-name"
              className="form-control cs-form-control-mt"
              maxLength={50}
              minLength={2}
              onChange={(event) => setDraft((current) => ({ ...current, firstName: event.target.value }))}
              required
              value={draft.firstName}
            />
          </label>
          <label className="cs-form-label">
            Last name
            <input
              autoComplete="family-name"
              className="form-control cs-form-control-mt"
              maxLength={50}
              minLength={2}
              onChange={(event) => setDraft((current) => ({ ...current, lastName: event.target.value }))}
              required
              value={draft.lastName}
            />
          </label>
          <label className="cs-form-label">
            Phone number
            <input
              autoComplete="tel"
              className="form-control cs-form-control-mt"
              maxLength={15}
              onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))}
              placeholder="e.g. +91 9876543210"
              value={draft.phone}
            />
          </label>
          <label className="cs-form-label">
            Age
            <input
              className="form-control cs-form-control-mt"
              max={120}
              min={0}
              onChange={(event) => setDraft((current) => ({ ...current, age: event.target.value }))}
              placeholder="Years"
              type="number"
              value={draft.age}
            />
          </label>
          <label className="cs-form-label">
            Gender
            <select
              className="form-control cs-form-control-mt"
              onChange={(event) => setDraft((current) => ({ ...current, gender: event.target.value }))}
              value={draft.gender}
            >
              <option value="">Prefer not to specify</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </label>
          <label className="cs-form-label">
            City
            <input
              className="form-control cs-form-control-mt"
              maxLength={100}
              onChange={(event) => setDraft((current) => ({ ...current, city: event.target.value }))}
              placeholder="City"
              value={draft.city}
            />
          </label>
          <label className="cs-form-label">
            State
            <input
              className="form-control cs-form-control-mt"
              maxLength={100}
              onChange={(event) => setDraft((current) => ({ ...current, state: event.target.value }))}
              placeholder="State"
              value={draft.state}
            />
          </label>
          <div className="cs-profile-save-wrap">
            <button className="btn-primary cs-submit-responsive" disabled={saving} type="submit">
              {saving ? 'Saving...' : 'Save profile changes'}
            </button>
          </div>
        </form>

        {notice && (
          <p className="cs-notice-inline cs-notice-inline--strong cs-mt-5" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="cs-error-inline cs-mt-5" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
