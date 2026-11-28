import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { AccountProfilePage } from './AccountProfilePage.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

export function PharmacyStaffProfilePage() {
  const [pharmacy, setPharmacy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [saveError, setSaveError] = useState('');
  const [draft, setDraft] = useState({
    phone: '',
    email: '',
    operatingHours: '',
    description: '',
    street: '',
    city: '',
    state: '',
    pincode: '',
  });

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/pharmacy/profile'))
      .then(({ data }) => {
        if (!active) return;
        const p = data.data.pharmacy;
        setPharmacy(p);
        if (p) {
          setDraft({
            phone: p.phone || '',
            email: p.email || '',
            operatingHours: p.operatingHours || '',
            description: p.description || '',
            street: p.address?.street || '',
            city: p.address?.city || '',
            state: p.address?.state || '',
            pincode: p.address?.pincode || '',
          });
        }
        setError('');
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Could not load assigned pharmacy details.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function savePharmacyProfile(event) {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setSaveError('');
    try {
      const payload = {
        phone: draft.phone.trim(),
        email: draft.email.trim(),
        operatingHours: draft.operatingHours.trim(),
        description: draft.description.trim(),
        address: {
          street: draft.street.trim(),
          city: draft.city.trim(),
          state: draft.state.trim(),
          pincode: draft.pincode.trim(),
        },
      };
      const { data } = await withAuthRefresh(() => api.put('/pharmacy/profile', payload));
      setPharmacy(data.data.pharmacy);
      setNotice('Assigned pharmacy profile updated.');
    } catch (err) {
      setSaveError(getApiErrorMessage(err, 'Could not update pharmacy profile.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <AccountProfilePage />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_24px_rgba(15,42,67,0.04)] sm:p-8">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-teal-50 text-teal-800">
            <Building2 aria-hidden="true" size={22} />
          </span>
          <div>
            <h2 className="text-lg font-bold text-[#102a43]">Assigned Pharmacy Facility</h2>
            <p className="text-sm text-slate-500">Contact and operating details for the pharmacy managed by your account.</p>
          </div>
        </div>

        {loading && <div className="mt-4"><LoadingState label="Loading pharmacy details" /></div>}
        {!loading && error && <div className="mt-4"><ErrorState message={error} /></div>}
        {!loading && !error && !pharmacy && (
          <div className="mt-4">
            <EmptyState
              title="No pharmacy assigned"
              message="An administrator must assign your account to an active pharmacy before you can manage inventory and orders."
            />
          </div>
        )}
        {!loading && !error && pharmacy && (
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={savePharmacyProfile}>
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3">
              <div>
                <p className="font-bold text-[#102a43]">{pharmacy.name}</p>
                <p className="text-xs capitalize text-slate-500">
                  Verification: {pharmacy.verificationStatus} · {pharmacy.isActive ? 'Active' : 'Inactive'}
                </p>
              </div>
            </div>

            <label className="text-sm font-semibold text-slate-700">
              Pharmacy phone
              <input
                className="form-control mt-1.5"
                maxLength={20}
                onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                value={draft.phone}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Pharmacy email
              <input
                className="form-control mt-1.5"
                onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                type="email"
                value={draft.email}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Operating hours
              <input
                className="form-control mt-1.5"
                maxLength={200}
                onChange={(e) => setDraft((d) => ({ ...d, operatingHours: e.target.value }))}
                placeholder="e.g. Mon-Sat 8AM - 9PM"
                value={draft.operatingHours}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Street
              <input
                className="form-control mt-1.5"
                maxLength={150}
                onChange={(e) => setDraft((d) => ({ ...d, street: e.target.value }))}
                value={draft.street}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              City
              <input
                className="form-control mt-1.5"
                maxLength={100}
                onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                required
                value={draft.city}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              State
              <input
                className="form-control mt-1.5"
                maxLength={100}
                onChange={(e) => setDraft((d) => ({ ...d, state: e.target.value }))}
                required
                value={draft.state}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Postal code
              <input
                className="form-control mt-1.5"
                maxLength={20}
                onChange={(e) => setDraft((d) => ({ ...d, pincode: e.target.value }))}
                value={draft.pincode}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
              Description
              <textarea
                className="form-control mt-1.5 min-h-20"
                maxLength={500}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                value={draft.description}
              />
            </label>
            <div className="sm:col-span-2">
              <button className="btn-primary" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save pharmacy details'}
              </button>
            </div>
            {notice && <p className="sm:col-span-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900" role="status">{notice}</p>}
            {saveError && <p className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{saveError}</p>}
          </form>
        )}
      </section>
    </div>
  );
}
