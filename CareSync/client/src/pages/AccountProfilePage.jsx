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
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-teal-700">My Profile</p>
        <p className="mt-1 text-sm text-slate-500">
          Manage your personal contact and demographic details. Role and account security fields are protected.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.04)] sm:p-8">
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-5">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-800">
            <CircleUserRound aria-hidden="true" size={28} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-[#102a43]">
              {user.firstName} {user.lastName}
            </h2>
            <p className="mt-0.5 truncate text-sm text-slate-500">{user.email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold capitalize text-teal-800">
              <ShieldCheck aria-hidden="true" size={14} /> {user.role?.replace('_', ' ')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              <Lock aria-hidden="true" size={13} /> {user.isActive !== false ? 'Active Account' : 'Inactive'}
            </span>
          </div>
        </div>

        <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
          <label className="text-sm font-semibold text-slate-700">
            First name
            <input
              autoComplete="given-name"
              className="form-control mt-1.5"
              maxLength={50}
              minLength={2}
              onChange={(event) => setDraft((current) => ({ ...current, firstName: event.target.value }))}
              required
              value={draft.firstName}
            />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Last name
            <input
              autoComplete="family-name"
              className="form-control mt-1.5"
              maxLength={50}
              minLength={2}
              onChange={(event) => setDraft((current) => ({ ...current, lastName: event.target.value }))}
              required
              value={draft.lastName}
            />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Phone number
            <input
              autoComplete="tel"
              className="form-control mt-1.5"
              maxLength={15}
              onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))}
              placeholder="e.g. +91 9876543210"
              value={draft.phone}
            />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Age
            <input
              className="form-control mt-1.5"
              max={120}
              min={0}
              onChange={(event) => setDraft((current) => ({ ...current, age: event.target.value }))}
              placeholder="Years"
              type="number"
              value={draft.age}
            />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Gender
            <select
              className="form-control mt-1.5"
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
          <label className="text-sm font-semibold text-slate-700">
            City
            <input
              className="form-control mt-1.5"
              maxLength={100}
              onChange={(event) => setDraft((current) => ({ ...current, city: event.target.value }))}
              placeholder="City"
              value={draft.city}
            />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            State
            <input
              className="form-control mt-1.5"
              maxLength={100}
              onChange={(event) => setDraft((current) => ({ ...current, state: event.target.value }))}
              placeholder="State"
              value={draft.state}
            />
          </label>
          <div className="flex items-end">
            <button className="btn-primary w-full justify-center sm:w-auto" disabled={saving} type="submit">
              {saving ? 'Saving...' : 'Save profile changes'}
            </button>
          </div>
        </form>

        {notice && (
          <p className="mt-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
