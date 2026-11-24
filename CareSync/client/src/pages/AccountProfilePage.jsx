import { useState } from 'react';
import { CircleUserRound, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

export function AccountProfilePage() {
  const { user, setUser } = useAuth();
  const [draft, setDraft] = useState({
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phone: user.phone || '',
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
      const response = await withAuthRefresh(() => api.patch('/auth/profile', draft));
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
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-12">
      <p className="eyebrow">Account settings</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink">Account profile</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">Manage the personal details attached to your authenticated CareSync account.</p>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-800">
            <CircleUserRound aria-hidden="true" size={23} />
          </span>
          <div>
            <h2 className="font-bold text-ink">Signed-in account</h2>
            <p className="mt-1 text-sm text-slate-600">{user.email}</p>
          </div>
          <ShieldCheck aria-hidden="true" className="ml-auto text-teal-800" size={20} />
        </div>

        <form className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2" onSubmit={saveProfile}>
          <label className="text-sm font-semibold text-slate-700">
            First name
            <input autoComplete="given-name" className="form-control mt-1.5" maxLength={50} minLength={2} onChange={(event) => setDraft((current) => ({ ...current, firstName: event.target.value }))} required value={draft.firstName} />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Last name
            <input autoComplete="family-name" className="form-control mt-1.5" maxLength={50} minLength={2} onChange={(event) => setDraft((current) => ({ ...current, lastName: event.target.value }))} required value={draft.lastName} />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Phone
            <input autoComplete="tel" className="form-control mt-1.5" maxLength={15} onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))} value={draft.phone} />
          </label>
          <div className="flex items-end">
            <button className="btn-primary" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save profile'}</button>
          </div>
        </form>
        {notice && <p className="mt-4 text-sm font-medium text-teal-800" role="status">{notice}</p>}
        {error && <p className="mt-4 text-sm text-rose-700" role="alert">{error}</p>}
      </section>
    </div>
  );
}
