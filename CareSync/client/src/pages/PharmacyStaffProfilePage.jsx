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
    <div className="cs-page-stack">
      <AccountProfilePage />

      <section className="cs-panel-card cs-profile-card-pad">
        <div className="cs-consent-form-head">
          <span className="cs-stat-tile cs-tone-teal">
            <Building2 aria-hidden="true" size={22} />
          </span>
          <div>
            <h2 className="cs-section-heading-navy">Assigned Pharmacy Facility</h2>
            <p className="cs-page-desc">Contact and operating details for the pharmacy managed by your account.</p>
          </div>
        </div>

        {loading && <div className="cs-mt-4"><LoadingState label="Loading pharmacy details" /></div>}
        {!loading && error && <div className="cs-mt-4"><ErrorState message={error} /></div>}
        {!loading && !error && !pharmacy && (
          <div className="cs-mt-4">
            <EmptyState
              title="No pharmacy assigned"
              message="An administrator must assign your account to an active pharmacy before you can manage inventory and orders."
            />
          </div>
        )}
        {!loading && !error && pharmacy && (
          <form className="cs-doctor-form-grid-2 cs-mt-5" onSubmit={savePharmacyProfile}>
            <div className="cs-col-span-full-sm cs-ph-banner-box">
              <div>
                <p className="cs-card-title-navy">{pharmacy.name}</p>
                <p className="cs-record-meta cs-caps">
                  Verification: {pharmacy.verificationStatus} · {pharmacy.isActive ? 'Active' : 'Inactive'}
                </p>
              </div>
            </div>

            <label className="cs-form-label">
              Pharmacy phone
              <input
                className="form-control cs-form-control-mt"
                maxLength={20}
                onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                value={draft.phone}
              />
            </label>
            <label className="cs-form-label">
              Pharmacy email
              <input
                className="form-control cs-form-control-mt"
                onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                type="email"
                value={draft.email}
              />
            </label>
            <label className="cs-form-label">
              Operating hours
              <input
                className="form-control cs-form-control-mt"
                maxLength={200}
                onChange={(e) => setDraft((d) => ({ ...d, operatingHours: e.target.value }))}
                placeholder="e.g. Mon-Sat 8AM - 9PM"
                value={draft.operatingHours}
              />
            </label>
            <label className="cs-form-label">
              Street
              <input
                className="form-control cs-form-control-mt"
                maxLength={150}
                onChange={(e) => setDraft((d) => ({ ...d, street: e.target.value }))}
                value={draft.street}
              />
            </label>
            <label className="cs-form-label">
              City
              <input
                className="form-control cs-form-control-mt"
                maxLength={100}
                onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                required
                value={draft.city}
              />
            </label>
            <label className="cs-form-label">
              State
              <input
                className="form-control cs-form-control-mt"
                maxLength={100}
                onChange={(e) => setDraft((d) => ({ ...d, state: e.target.value }))}
                required
                value={draft.state}
              />
            </label>
            <label className="cs-form-label">
              Postal code
              <input
                className="form-control cs-form-control-mt"
                maxLength={20}
                onChange={(e) => setDraft((d) => ({ ...d, pincode: e.target.value }))}
                value={draft.pincode}
              />
            </label>
            <label className="cs-form-label cs-col-span-full-sm">
              Description
              <textarea
                className="form-control cs-form-control-mt cs-textarea-sm"
                maxLength={500}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                value={draft.description}
              />
            </label>
            <div className="cs-col-span-full-sm">
              <button className="btn-primary" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save pharmacy details'}
              </button>
            </div>
            {notice && <p className="cs-col-span-full-sm cs-notice-inline" role="status">{notice}</p>}
            {saveError && <p className="cs-col-span-full-sm cs-error-inline" role="alert">{saveError}</p>}
          </form>
        )}
      </section>
    </div>
  );
}
