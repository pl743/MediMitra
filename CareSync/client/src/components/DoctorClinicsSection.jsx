import { useEffect, useState } from 'react';
import {
  AlertCircle, Building2, CheckCircle2, Edit3, MapPin, Phone, Plus, RefreshCw, RotateCcw, X,
} from 'lucide-react';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';
import { EmptyState, ErrorState, LoadingState } from './PageStates.jsx';

const initialForm = {
  name: '',
  type: 'clinic',
  street: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
  description: '',
  department: '',
  designation: '',
  registrationDocument: '',
};

const INDIAN_PINCODE_RE = /^[1-9][0-9]{5}$/;
const PHONE_RE = /^(?:\+91[\s-]?)?[6-9]\d{9}$|^0\d{2,4}[\s-]?\d{6,8}$/;

function getStatusBadge(provider) {
  if (!provider) return { label: 'Pending', tone: 'cs-tone-amber' };
  if (provider.verificationStatus === 'rejected') return { label: 'Rejected', tone: 'cs-tone-rose' };
  if (provider.verificationStatus === 'verified') {
    return provider.isActive
      ? { label: 'Approved', tone: 'cs-tone-teal' }
      : { label: 'Inactive', tone: 'cs-tone-slate' };
  }
  return { label: 'Pending', tone: 'cs-tone-amber' };
}

function validateClinicForm(form) {
  const errors = {};
  if (!form.name.trim() || form.name.trim().length < 2) {
    errors.name = 'Organization name must be at least 2 characters.';
  }
  if (!['clinic', 'hospital'].includes(form.type)) {
    errors.type = 'Please select Hospital or Clinic.';
  }
  if (!form.street.trim() || form.street.trim().length < 5) {
    errors.street = 'Full street address must be at least 5 characters.';
  }
  if (!form.city.trim() || form.city.trim().length < 2) {
    errors.city = 'City is required.';
  }
  if (!form.state.trim() || form.state.trim().length < 2) {
    errors.state = 'State is required.';
  }
  if (!INDIAN_PINCODE_RE.test(form.pincode.trim())) {
    errors.pincode = 'Enter a valid 6-digit Indian PIN code (e.g., 411001).';
  }
  if (!PHONE_RE.test(form.phone.trim())) {
    errors.phone = 'Enter a valid 10-digit mobile or landline contact number.';
  }
  if (!form.department.trim() || form.department.trim().length < 2) {
    errors.department = 'Department or specialization is required.';
  }
  return errors;
}

export function DoctorClinicsSection({ onProvidersUpdated }) {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingProviderId, setEditingProviderId] = useState(null);
  const [editingVerifiedClinic, setEditingVerifiedClinic] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resubmittingId, setResubmittingId] = useState('');

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/doctors/my-providers'))
      .then(({ data }) => {
        if (!active) return;
        const list = data.data?.providers || [];
        setItems(list);
        setError('');
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError, 'Could not load your clinics and hospitals.'));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  function loadProviders() {
    setIsLoading(true);
    setError('');
    setReloadKey((k) => k + 1);
  }

  function openAddForm() {
    setEditingProviderId(null);
    setEditingVerifiedClinic(false);
    setForm(initialForm);
    setFieldErrors({});
    setActionError('');
    setNotice('');
    setShowForm(true);
  }

  function openEditForm(item) {
    const p = item.provider;
    const isVerified = p.verificationStatus === 'verified';
    const source = isVerified && p.pendingUpdate?.status === 'pending' ? p.pendingUpdate : p;
    setEditingProviderId(p._id);
    setEditingVerifiedClinic(isVerified);
    setForm({
      name: source.name || p.name || '',
      type: source.type || p.type || 'clinic',
      street: source.address?.street || p.address?.street || '',
      city: source.address?.city || p.address?.city || '',
      state: source.address?.state || p.address?.state || '',
      pincode: source.address?.pincode || p.address?.pincode || '',
      phone: source.phone || p.phone || '',
      description: source.description ?? p.description ?? '',
      department: source.department || item.department || '',
      designation: source.designation ?? item.designation ?? '',
      registrationDocument:
        source.registrationDocument ?? item.registrationDocument ?? p.registrationDocument ?? '',
    });
    setFieldErrors({});
    setActionError('');
    setNotice('');
    setShowForm(true);
  }

  function handleFieldChange(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const errors = validateClinicForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setActionError('');
    setNotice('');

    const payload = {
      name: form.name.trim(),
      type: form.type,
      address: {
        street: form.street.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
      },
      phone: form.phone.trim(),
      description: form.description.trim() || undefined,
      department: form.department.trim(),
      designation: form.designation.trim() || undefined,
      registrationDocument: form.registrationDocument.trim() || undefined,
    };

    try {
      if (editingProviderId) {
        const { data } = await withAuthRefresh(() =>
          api.put(`/doctors/my-providers/${editingProviderId}`, payload)
        );
        setNotice(data.message || 'Clinic/Hospital submission updated.');
      } else {
        const { data } = await withAuthRefresh(() => api.post('/doctors/my-providers', payload));
        setNotice(data.message || 'Clinic/Hospital submitted for Admin approval.');
      }
      setShowForm(false);
      setEditingProviderId(null);
      setEditingVerifiedClinic(false);
      setForm(initialForm);
      loadProviders();
      if (onProvidersUpdated) onProvidersUpdated();
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Could not save clinic or hospital submission.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResubmit(providerId) {
    if (resubmittingId) return;
    setResubmittingId(providerId);
    setActionError('');
    setNotice('');
    try {
      const { data } = await withAuthRefresh(() =>
        api.post(`/doctors/my-providers/${providerId}/resubmit`)
      );
      setNotice(data.message || 'Resubmitted for Admin approval.');
      loadProviders();
      if (onProvidersUpdated) onProvidersUpdated();
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Could not resubmit this clinic or hospital.'));
    } finally {
      setResubmittingId('');
    }
  }

  const approvedCount = items.filter(
    (item) => item.provider?.verificationStatus === 'verified' && item.provider?.isActive
  ).length;
  const pendingCount = items.filter(
    (item) => item.provider?.verificationStatus === 'pending' || item.associationStatus === 'pending'
  ).length;
  const rejectedCount = items.filter(
    (item) => item.provider?.verificationStatus === 'rejected'
  ).length;

  return (
    <div className="cs-stack-md">
      <div className="cs-card-surface">
        <div className="cs-section-head">
          <div>
            <p className="eyebrow">Workplace Management</p>
            <h1 className="cs-section-title">My Clinics &amp; Hospitals</h1>
            <p className="cs-section-subtitle">
              Register your clinics or hospitals for Admin verification. Approved workplaces appear in patient doctor search and appointment booking.
            </p>
          </div>
          <div className="cs-page-actions">
            <button
              className="btn-secondary"
              disabled={isLoading}
              onClick={loadProviders}
              type="button"
            >
              <RefreshCw aria-hidden="true" size={16} /> Refresh
            </button>
            <button className="btn-primary" onClick={openAddForm} type="button">
              <Plus aria-hidden="true" size={16} /> Add Clinic / Hospital
            </button>
          </div>
        </div>

        <div className="cs-filter-row cs-mt-4">
          <span className="cs-pill cs-pill--lg cs-tone-slate">Total: {items.length}</span>
          <span className="cs-pill cs-pill--lg cs-tone-teal">Approved: {approvedCount}</span>
          <span className="cs-pill cs-pill--lg cs-tone-amber">Pending: {pendingCount}</span>
          <span className="cs-pill cs-pill--lg cs-tone-rose">Rejected: {rejectedCount}</span>
        </div>

        {notice && (
          <p className="cs-notice-inline cs-mt-4" role="status">
            <CheckCircle2 aria-hidden="true" size={16} /> {notice}
          </p>
        )}
        {actionError && (
          <p className="cs-error-inline cs-mt-4" role="alert">
            <AlertCircle aria-hidden="true" size={16} /> {actionError}
          </p>
        )}
      </div>

      {showForm && (
        <section aria-label={editingProviderId ? 'Edit Clinic or Hospital' : 'Add Clinic or Hospital'} className="cs-card-surface">
          <div className="cs-section-head">
            <div>
              <h2 className="cs-title-bold-ink">
                {editingProviderId
                  ? editingVerifiedClinic
                    ? 'Edit Approved Clinic / Hospital'
                    : 'Edit Clinic / Hospital Submission'
                  : 'Add New Clinic / Hospital'}
              </h2>
              <p className="cs-copy-slate">
                {editingVerifiedClinic
                  ? 'Requested changes require Admin approval. Your currently approved clinic details remain live until approved.'
                  : 'Provide accurate organization details. City and State are used for patient location search.'}
              </p>
            </div>
            <button
              aria-label="Close form"
              className="btn-secondary"
              onClick={() => setShowForm(false)}
              type="button"
            >
              <X aria-hidden="true" size={16} /> Close
            </button>
          </div>

          <form className="cs-stack-md cs-mt-5" noValidate onSubmit={handleSubmit}>
            <div>
              <h3 className="cs-detail-subhead">Basic Information</h3>
              <div className="cs-form-grid cs-mt-3">
                <div>
                  <label className="field-label" htmlFor="clinic-name">Organization Name *</label>
                  <input
                    className="input"
                    id="clinic-name"
                    maxLength={100}
                    onChange={(e) => handleFieldChange('name', e.target.value)}
                    placeholder="e.g., MediMitra Heart Clinic"
                    required
                    type="text"
                    value={form.name}
                  />
                  {fieldErrors.name && <p className="cs-field-error">{fieldErrors.name}</p>}
                </div>

                <div>
                  <label className="field-label" htmlFor="clinic-type">Organization Type *</label>
                  <select
                    className="input"
                    id="clinic-type"
                    onChange={(e) => handleFieldChange('type', e.target.value)}
                    value={form.type}
                  >
                    <option value="clinic">Clinic</option>
                    <option value="hospital">Hospital</option>
                  </select>
                  {fieldErrors.type && <p className="cs-field-error">{fieldErrors.type}</p>}
                </div>

                <div className="cs-detail-span-2">
                  <label className="field-label" htmlFor="clinic-street">Full Address *</label>
                  <input
                    className="input"
                    id="clinic-street"
                    maxLength={200}
                    onChange={(e) => handleFieldChange('street', e.target.value)}
                    placeholder="Building, street name, landmark"
                    required
                    type="text"
                    value={form.street}
                  />
                  {fieldErrors.street && <p className="cs-field-error">{fieldErrors.street}</p>}
                </div>

                <div>
                  <label className="field-label" htmlFor="clinic-city">City *</label>
                  <input
                    className="input"
                    id="clinic-city"
                    maxLength={80}
                    onChange={(e) => handleFieldChange('city', e.target.value)}
                    placeholder="e.g., Pune"
                    required
                    type="text"
                    value={form.city}
                  />
                  {fieldErrors.city && <p className="cs-field-error">{fieldErrors.city}</p>}
                </div>

                <div>
                  <label className="field-label" htmlFor="clinic-state">State *</label>
                  <input
                    className="input"
                    id="clinic-state"
                    maxLength={80}
                    onChange={(e) => handleFieldChange('state', e.target.value)}
                    placeholder="e.g., Maharashtra"
                    required
                    type="text"
                    value={form.state}
                  />
                  {fieldErrors.state && <p className="cs-field-error">{fieldErrors.state}</p>}
                </div>

                <div>
                  <label className="field-label" htmlFor="clinic-pincode">PIN Code *</label>
                  <input
                    className="input"
                    id="clinic-pincode"
                    maxLength={6}
                    onChange={(e) => handleFieldChange('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit PIN code"
                    required
                    type="text"
                    value={form.pincode}
                  />
                  {fieldErrors.pincode && <p className="cs-field-error">{fieldErrors.pincode}</p>}
                </div>

                <div>
                  <label className="field-label" htmlFor="clinic-phone">Contact Number *</label>
                  <input
                    className="input"
                    id="clinic-phone"
                    maxLength={15}
                    onChange={(e) => handleFieldChange('phone', e.target.value)}
                    placeholder="e.g., 9876543210"
                    required
                    type="tel"
                    value={form.phone}
                  />
                  {fieldErrors.phone && <p className="cs-field-error">{fieldErrors.phone}</p>}
                </div>

                <div className="cs-detail-span-2">
                  <label className="field-label" htmlFor="clinic-description">Description (Optional)</label>
                  <textarea
                    className="input"
                    id="clinic-description"
                    maxLength={500}
                    onChange={(e) => handleFieldChange('description', e.target.value)}
                    placeholder="Facilities, specialties, or visiting hours"
                    rows={3}
                    value={form.description}
                  />
                </div>
              </div>
            </div>

            <div>
              <h3 className="cs-detail-subhead">Professional Information</h3>
              <div className="cs-form-grid cs-mt-3">
                <div>
                  <label className="field-label" htmlFor="clinic-department">Department / Specialization *</label>
                  <input
                    className="input"
                    id="clinic-department"
                    maxLength={100}
                    onChange={(e) => handleFieldChange('department', e.target.value)}
                    placeholder="e.g., Cardiology"
                    required
                    type="text"
                    value={form.department}
                  />
                  {fieldErrors.department && <p className="cs-field-error">{fieldErrors.department}</p>}
                </div>

                <div>
                  <label className="field-label" htmlFor="clinic-designation">Role / Position (Optional)</label>
                  <input
                    className="input"
                    id="clinic-designation"
                    maxLength={100}
                    onChange={(e) => handleFieldChange('designation', e.target.value)}
                    placeholder="e.g., Senior Consultant"
                    type="text"
                    value={form.designation}
                  />
                </div>

                <div className="cs-detail-span-2">
                  <label className="field-label" htmlFor="clinic-doc">
                    Registration / License Document Reference (Optional)
                  </label>
                  <input
                    className="input"
                    id="clinic-doc"
                    maxLength={500}
                    onChange={(e) => handleFieldChange('registrationDocument', e.target.value)}
                    placeholder="Registration number or verification document reference"
                    type="text"
                    value={form.registrationDocument}
                  />
                </div>
              </div>
            </div>

            <div className="cs-page-actions">
              <button className="btn-primary" disabled={isSubmitting} type="submit">
                {isSubmitting
                  ? 'Saving...'
                  : editingProviderId
                    ? editingVerifiedClinic
                      ? 'Submit Update for Approval'
                      : 'Save Changes'
                    : 'Submit for Approval'}
              </button>
              <button
                className="btn-secondary"
                disabled={isSubmitting}
                onClick={() => setShowForm(false)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {isLoading ? (
        <div className="cs-card-surface">
          <LoadingState label="Loading your clinics and hospitals" />
        </div>
      ) : error ? (
        <div className="cs-card-surface">
          <ErrorState message={error} onRetry={loadProviders} />
        </div>
      ) : items.length === 0 ? (
        <div className="cs-card-surface">
          <EmptyState
            action={
              <button className="btn-primary" onClick={openAddForm} type="button">
                <Plus aria-hidden="true" size={16} /> Add Clinic / Hospital
              </button>
            }
            message="You have not added any clinics or hospitals yet. Add your workplace to appear in patient search after Admin approval."
            title="No clinics or hospitals submitted"
          />
        </div>
      ) : (
        <div className="cs-stack-sm">
          {items.map((item) => {
            const provider = item.provider;
            const badge = getStatusBadge(provider);
            const hasPendingUpdate =
              provider.verificationStatus === 'verified' &&
              provider.pendingUpdate?.status === 'pending';
            const hasRejectedUpdate =
              provider.verificationStatus === 'verified' &&
              provider.pendingUpdate?.status === 'rejected';
            const canEdit =
              item.isOwner &&
              ['pending', 'rejected', 'verified'].includes(provider.verificationStatus);
            const canResubmit =
              item.isOwner && provider.verificationStatus === 'rejected';

            return (
              <article className="cs-card-surface" key={item._id}>
                <div className="cs-record-row">
                  <div className="cs-min-w-0">
                    <div className="cs-filter-row">
                      <span className="cs-icon-tile">
                        <Building2 aria-hidden="true" size={18} />
                      </span>
                      <div>
                        <h2 className="cs-title-bold-ink">{provider.name}</h2>
                        <p className="cs-copy-slate cs-caps">
                          {provider.type} · {item.department}
                          {item.designation ? ` · ${item.designation}` : ''}
                        </p>
                      </div>
                      <span className={`cs-pill cs-pill--lg ${badge.tone}`}>
                        {badge.label}
                      </span>
                      {hasPendingUpdate && (
                        <span className="cs-pill cs-pill--lg cs-tone-amber">
                          Update Pending Review
                        </span>
                      )}
                    </div>

                    <dl className="cs-shared-record-dl cs-mt-4">
                      <div>
                        <dt className="cs-shared-record-dt">Location</dt>
                        <dd className="cs-shared-record-dd">
                          <MapPin aria-hidden="true" size={13} />{' '}
                          {[
                            provider.address?.street,
                            provider.address?.city,
                            provider.address?.state,
                            provider.address?.pincode,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </dd>
                      </div>
                      {provider.phone && (
                        <div>
                          <dt className="cs-shared-record-dt">Contact</dt>
                          <dd className="cs-shared-record-dd">
                            <Phone aria-hidden="true" size={13} /> {provider.phone}
                          </dd>
                        </div>
                      )}
                      {item.registrationDocument && (
                        <div>
                          <dt className="cs-shared-record-dt">Registration Ref</dt>
                          <dd className="cs-shared-record-dd">{item.registrationDocument}</dd>
                        </div>
                      )}
                    </dl>

                    {provider.description && (
                      <p className="cs-copy-slate cs-mt-3">{provider.description}</p>
                    )}

                    {provider.verificationStatus === 'rejected' && (
                      <div className="cs-error-inline cs-mt-4" role="note">
                        <AlertCircle aria-hidden="true" size={16} />
                        <div>
                          <strong>Rejection Reason:</strong>{' '}
                          {item.rejectionReason || 'No reason provided. Please review and resubmit.'}
                        </div>
                      </div>
                    )}

                    {hasPendingUpdate && (
                      <div className="cs-notice-amber cs-mt-4" role="status">
                        <strong>Pending Update (Awaiting Admin Review):</strong>{' '}
                        {[
                          provider.pendingUpdate.name,
                          provider.pendingUpdate.address?.street,
                          provider.pendingUpdate.address?.city,
                          provider.pendingUpdate.address?.state,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                    )}

                    {hasRejectedUpdate && (
                      <div className="cs-error-inline cs-mt-4" role="note">
                        <AlertCircle aria-hidden="true" size={16} />
                        <div>
                          <strong>Update Request Rejected:</strong>{' '}
                          {provider.pendingUpdate.rejectionReason || 'Please review and submit your edit again.'}{' '}
                          Approved clinic details above remain active.
                        </div>
                      </div>
                    )}
                  </div>

                  {(canEdit || canResubmit) && (
                    <div className="cs-page-actions cs-shrink-0">
                      {canEdit && (
                        <button
                          className="btn-secondary"
                          onClick={() => openEditForm(item)}
                          type="button"
                        >
                          <Edit3 aria-hidden="true" size={15} /> Edit
                        </button>
                      )}
                      {canResubmit && (
                        <button
                          className="btn-primary"
                          disabled={resubmittingId === provider._id}
                          onClick={() => handleResubmit(provider._id)}
                          type="button"
                        >
                          <RotateCcw aria-hidden="true" size={15} />
                          {resubmittingId === provider._id ? 'Resubmitting...' : 'Resubmit'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
