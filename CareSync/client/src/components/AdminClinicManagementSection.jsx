import { useEffect, useState } from 'react';
import {
  AlertCircle, Building2, CheckCircle2, ChevronLeft, ChevronRight, Eye,
  Power, RefreshCw, Search, ShieldCheck, UserRound, X, XCircle,
} from 'lucide-react';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';
import { EmptyState, ErrorState, LoadingState } from './PageStates.jsx';

function hasPendingClinicUpdate(provider) {
  return (
    provider?.verificationStatus === 'verified' &&
    provider?.pendingUpdate?.status === 'pending'
  );
}

function getChangedClinicFields(provider) {
  const pending = provider?.pendingUpdate;
  if (!pending) return [];
  const changes = [];
  if (pending.name !== undefined && pending.name !== provider.name) {
    changes.push({ label: 'Clinic / Hospital Name', current: provider.name || '—', next: pending.name });
  }
  if ((pending.address?.street || '') !== (provider.address?.street || '')) {
    changes.push({ label: 'Clinic / Hospital Address', current: provider.address?.street || '—', next: pending.address?.street || '—' });
  }
  if ((pending.address?.city || '') !== (provider.address?.city || '')) {
    changes.push({ label: 'City', current: provider.address?.city || '—', next: pending.address?.city || '—' });
  }
  if ((pending.address?.state || '') !== (provider.address?.state || '')) {
    changes.push({ label: 'State', current: provider.address?.state || '—', next: pending.address?.state || '—' });
  }
  if (pending.address?.pincode && pending.address.pincode !== (provider.address?.pincode || '')) {
    changes.push({ label: 'PIN Code', current: provider.address?.pincode || '—', next: pending.address.pincode });
  }
  if (pending.type && pending.type !== provider.type) {
    changes.push({ label: 'Type', current: provider.type || '—', next: pending.type });
  }
  if (pending.phone && pending.phone !== (provider.phone || '')) {
    changes.push({ label: 'Contact Number', current: provider.phone || '—', next: pending.phone });
  }
  return changes;
}

function getProviderBadge(provider) {
  if (provider.verificationStatus === 'rejected') return { label: 'Rejected', tone: 'cs-tone-rose' };
  if (provider.verificationStatus === 'verified') {
    return provider.isActive
      ? { label: 'Approved', tone: 'cs-tone-teal' }
      : { label: 'Inactive', tone: 'cs-tone-slate' };
  }
  return { label: 'Pending', tone: 'cs-tone-amber' };
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function AdminClinicManagementSection({ onProviderUpdated }) {
  const [providers, setProviders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [filterOptions, setFilterOptions] = useState({ cities: [], states: [] });

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({
    q: '',
    type: 'clinic_hospital',
    statusFilter: 'all', // all | pending | approved | rejected | inactive
    city: '',
    state: '',
    page: 1,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const [selectedProvider, setSelectedProvider] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null); // { mode: 'approve' | 'reject' | 'activate' | 'deactivate', provider }
  const [rejectReason, setRejectReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    let active = true;
    const params = {
      type: filters.type || 'clinic_hospital',
      page: filters.page,
      limit: 10,
    };
    if (filters.q) params.q = filters.q;
    if (filters.city) params.city = filters.city;
    if (filters.state) params.state = filters.state;

    if (filters.statusFilter === 'pending') {
      params.verificationStatus = 'pending';
    } else if (filters.statusFilter === 'pending_update') {
      params.verificationStatus = 'verified';
      params.pendingUpdate = 'pending';
    } else if (filters.statusFilter === 'approved') {
      params.verificationStatus = 'verified';
      params.isActive = 'true';
    } else if (filters.statusFilter === 'rejected') {
      params.verificationStatus = 'rejected';
    } else if (filters.statusFilter === 'inactive') {
      params.verificationStatus = 'verified';
      params.isActive = 'false';
    }

    withAuthRefresh(() => api.get('/admin/providers', { params }))
      .then(({ data }) => {
        if (!active) return;
        setProviders(data.data?.providers || []);
        setPagination(data.data?.pagination || { page: 1, limit: 10, total: 0, pages: 1 });
        if (data.data?.filterOptions) {
          setFilterOptions(data.data.filterOptions);
        }
        setError('');
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError, 'Could not load clinic and hospital submissions.'));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, reloadKey]);

  function loadProviders() {
    setIsLoading(true);
    setError('');
    setReloadKey((k) => k + 1);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    setFilters((prev) => ({ ...prev, q: searchInput.trim(), page: 1 }));
  }

  function openConfirm(mode, provider) {
    setActionError('');
    setNotice('');
    setRejectReason('');
    setConfirmModal({ mode, provider });
  }

  async function executeConfirmedAction(event) {
    event.preventDefault();
    if (!confirmModal || isProcessing) return;

    const { mode, provider } = confirmModal;
    if (mode === 'reject' && rejectReason.trim().length < 3) {
      setActionError('Please enter a rejection reason (at least 3 characters).');
      return;
    }

    const isPendingUpdate = hasPendingClinicUpdate(provider);
    setIsProcessing(true);
    setActionError('');
    try {
      if (mode === 'approve') {
        await withAuthRefresh(() =>
          api.patch(`/admin/providers/${provider._id}/verification`, { status: 'verified' })
        );
        setNotice(
          isPendingUpdate
            ? `${provider.name} update has been approved and applied.`
            : `${provider.name} has been approved and is now active.`
        );
      } else if (mode === 'reject') {
        await withAuthRefresh(() =>
          api.patch(`/admin/providers/${provider._id}/verification`, {
            status: 'rejected',
            reason: rejectReason.trim(),
          })
        );
        setNotice(
          isPendingUpdate
            ? `Update request for ${provider.name} has been rejected. Verified details remain active.`
            : `${provider.name} has been rejected.`
        );
      } else if (mode === 'activate' || mode === 'deactivate') {
        const isActive = mode === 'activate';
        await withAuthRefresh(() =>
          api.patch(`/admin/providers/${provider._id}/status`, { isActive })
        );
        setNotice(`${provider.name} has been ${isActive ? 'activated' : 'deactivated'}.`);
      }

      setConfirmModal(null);
      setSelectedProvider(null);
      await loadProviders();
      if (onProviderUpdated) onProviderUpdated();
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'Could not update organization status.'));
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <div className="cs-stack-md">
      <div className="cs-card-surface">
        <div className="cs-section-head">
          <div>
            <p className="eyebrow">Provider Governance</p>
            <h1 className="cs-section-title">Clinic &amp; Hospital Management</h1>
            <p className="cs-section-subtitle">
              Review doctor-submitted clinics and hospitals, inspect credentials, and approve, reject, or manage active status.
            </p>
          </div>
          <button
            className="btn-secondary"
            disabled={isLoading}
            onClick={loadProviders}
            type="button"
          >
            <RefreshCw aria-hidden="true" size={16} /> Refresh
          </button>
        </div>

        <form className="cs-filter-row cs-mt-5" onSubmit={handleSearchSubmit}>
          <div className="cs-admin-search-input-wrap">
            <Search aria-hidden="true" size={16} />
            <input
              aria-label="Search by organization name"
              className="input"
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search organization name..."
              type="search"
              value={searchInput}
            />
          </div>

          <select
            aria-label="Filter by organization type"
            className="input"
            onChange={(e) => setFilters((prev) => ({ ...prev, type: e.target.value, page: 1 }))}
            value={filters.type}
          >
            <option value="clinic_hospital">All Clinics &amp; Hospitals</option>
            <option value="clinic">Clinics Only</option>
            <option value="hospital">Hospitals Only</option>
          </select>

          <select
            aria-label="Filter by status"
            className="input"
            onChange={(e) => setFilters((prev) => ({ ...prev, statusFilter: e.target.value, page: 1 }))}
            value={filters.statusFilter}
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Approval</option>
            <option value="pending_update">Pending Update Review</option>
            <option value="approved">Approved (Active)</option>
            <option value="rejected">Rejected</option>
            <option value="inactive">Inactive</option>
          </select>

          <select
            aria-label="Filter by city"
            className="input"
            onChange={(e) => setFilters((prev) => ({ ...prev, city: e.target.value, page: 1 }))}
            value={filters.city}
          >
            <option value="">All Cities</option>
            {filterOptions.cities.map((city) => (
              <option key={city} value={city}>{city}</option>
            ))}
          </select>

          <select
            aria-label="Filter by state"
            className="input"
            onChange={(e) => setFilters((prev) => ({ ...prev, state: e.target.value, page: 1 }))}
            value={filters.state}
          >
            <option value="">All States</option>
            {filterOptions.states.map((state) => (
              <option key={state} value={state}>{state}</option>
            ))}
          </select>

          <button className="btn-primary" type="submit">Search</button>
        </form>

        {notice && (
          <p className="cs-notice-inline cs-mt-4" role="status">
            <CheckCircle2 aria-hidden="true" size={16} /> {notice}
          </p>
        )}
        {actionError && !confirmModal && (
          <p className="cs-error-inline cs-mt-4" role="alert">
            <AlertCircle aria-hidden="true" size={16} /> {actionError}
          </p>
        )}
      </div>

      <div className="cs-card-surface">
        {isLoading ? (
          <LoadingState label="Loading clinics and hospitals" />
        ) : error ? (
          <ErrorState message={error} onRetry={loadProviders} />
        ) : providers.length === 0 ? (
          <EmptyState
            message="No clinics or hospitals match your current filters."
            title="No organizations found"
          />
        ) : (
          <>
            <div className="cs-table-scroll">
              <table className="cs-data-table">
                <thead>
                  <tr>
                    <th>Organization</th>
                    <th>Type</th>
                    <th>City &amp; State</th>
                    <th>Submitted By</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {providers.map((provider) => {
                    const badge = getProviderBadge(provider);
                    const pendingUpdate = hasPendingClinicUpdate(provider);
                    const creatorName = provider.createdBy
                      ? `Dr. ${provider.createdBy.firstName || ''} ${provider.createdBy.lastName || ''}`.trim()
                      : 'Admin / Seeded';

                    return (
                      <tr key={provider._id}>
                        <td>
                          <strong>{provider.name}</strong>
                          <div className="cs-copy-slate">{provider.phone || 'No contact'}</div>
                          {pendingUpdate && (
                            <div className="cs-subcopy-xs cs-mt-1">
                              Requested: {provider.pendingUpdate.name}
                              {provider.pendingUpdate.address?.city
                                ? ` · ${[provider.pendingUpdate.address.city, provider.pendingUpdate.address.state].filter(Boolean).join(', ')}`
                                : ''}
                            </div>
                          )}
                        </td>
                        <td className="cs-caps">{provider.type}</td>
                        <td>
                          {[provider.address?.city, provider.address?.state].filter(Boolean).join(', ')}
                          {provider.address?.pincode ? ` · ${provider.address.pincode}` : ''}
                        </td>
                        <td>
                          <div>{creatorName}</div>
                          {provider.submittingDoctorProfile?.specialty && (
                            <div className="cs-copy-slate">{provider.submittingDoctorProfile.specialty}</div>
                          )}
                        </td>
                        <td>
                          <div className="cs-filter-row">
                            <span className={`cs-pill cs-pill--lg ${badge.tone}`}>{badge.label}</span>
                            {pendingUpdate && (
                              <span className="cs-pill cs-pill--lg cs-tone-amber">Pending Update</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="cs-page-actions">
                            <button
                              className="btn-secondary"
                              onClick={() => setSelectedProvider(provider)}
                              type="button"
                            >
                              <Eye aria-hidden="true" size={14} /> Details
                            </button>
                            {(provider.verificationStatus !== 'verified' || pendingUpdate) && (
                              <button
                                className="btn-primary"
                                onClick={() => openConfirm('approve', provider)}
                                type="button"
                              >
                                <ShieldCheck aria-hidden="true" size={14} /> {pendingUpdate ? 'Approve Update' : 'Approve'}
                              </button>
                            )}
                            {(provider.verificationStatus === 'pending' || pendingUpdate) && (
                              <button
                                className="btn-secondary"
                                onClick={() => openConfirm('reject', provider)}
                                type="button"
                              >
                                <XCircle aria-hidden="true" size={14} /> {pendingUpdate ? 'Reject Update' : 'Reject'}
                              </button>
                            )}
                            {provider.verificationStatus === 'verified' && (
                              <button
                                className="btn-secondary"
                                onClick={() =>
                                  openConfirm(provider.isActive ? 'deactivate' : 'activate', provider)
                                }
                                type="button"
                              >
                                <Power aria-hidden="true" size={14} />
                                {provider.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination.pages > 1 && (
              <div className="cs-pagination-bar cs-mt-5">
                <p className="cs-copy-slate">
                  Page {pagination.page} of {pagination.pages} ({pagination.total} total)
                </p>
                <div className="cs-page-actions">
                  <button
                    className="btn-secondary"
                    disabled={pagination.page <= 1}
                    onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                    type="button"
                  >
                    <ChevronLeft aria-hidden="true" size={15} /> Previous
                  </button>
                  <button
                    className="btn-secondary"
                    disabled={pagination.page >= pagination.pages}
                    onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                    type="button"
                  >
                    Next <ChevronRight aria-hidden="true" size={15} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {selectedProvider && (
        <div className="cs-modal-overlay" onClick={() => setSelectedProvider(null)}>
          <section
            aria-labelledby="provider-detail-title"
            aria-modal="true"
            className="cs-modal-card cs-modal-card--xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div className="cs-modal-head--plain">
              <div className="cs-filter-row">
                <span className="cs-icon-tile">
                  <Building2 aria-hidden="true" size={18} />
                </span>
                <div>
                  <p className="eyebrow">Organization Details</p>
                  <h2 className="cs-doctor-modal-h2" id="provider-detail-title">{selectedProvider.name}</h2>
                </div>
              </div>
              <button
                aria-label="Close organization details"
                className="cs-modal-close"
                onClick={() => setSelectedProvider(null)}
                type="button"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            <dl className="cs-modal-dl cs-mt-4">
              <div>
                <dt>Type</dt>
                <dd className="cs-caps">{selectedProvider.type}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd className="cs-filter-row">
                  <span className={`cs-pill cs-pill--lg ${getProviderBadge(selectedProvider).tone}`}>
                    {getProviderBadge(selectedProvider).label}
                  </span>
                  {hasPendingClinicUpdate(selectedProvider) && (
                    <span className="cs-pill cs-pill--lg cs-tone-amber">Pending Update</span>
                  )}
                </dd>
              </div>
              <div className="cs-detail-span-2">
                <dt>Full Address</dt>
                <dd>
                  {[
                    selectedProvider.address?.street,
                    selectedProvider.address?.city,
                    selectedProvider.address?.state,
                    selectedProvider.address?.pincode,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </dd>
              </div>
              <div>
                <dt>Contact Number</dt>
                <dd>{selectedProvider.phone || 'Not provided'}</dd>
              </div>
              <div>
                <dt>Submitted On</dt>
                <dd>{formatDate(selectedProvider.createdAt)}</dd>
              </div>
              {selectedProvider.registrationDocument && (
                <div className="cs-detail-span-2">
                  <dt>Registration / License Document</dt>
                  <dd>{selectedProvider.registrationDocument}</dd>
                </div>
              )}
              {selectedProvider.description && (
                <div className="cs-detail-span-2">
                  <dt>Description</dt>
                  <dd className="cs-modal-note-box">{selectedProvider.description}</dd>
                </div>
              )}
              {selectedProvider.rejectionReason && (
                <div className="cs-detail-span-2">
                  <dt>Rejection Reason</dt>
                  <dd className="cs-error-inline">{selectedProvider.rejectionReason}</dd>
                </div>
              )}
            </dl>

            {hasPendingClinicUpdate(selectedProvider) && (
              <div className="cs-notice-amber cs-mt-5">
                <p className="cs-detail-subhead">Requested Clinic / Hospital Update (Awaiting Review)</p>
                <div className="cs-stack-sm cs-mt-3">
                  {(getChangedClinicFields(selectedProvider).length > 0
                    ? getChangedClinicFields(selectedProvider)
                    : [
                        { label: 'Clinic / Hospital Name', current: selectedProvider.name || '—', next: selectedProvider.pendingUpdate?.name || '—' },
                        { label: 'Clinic / Hospital Address', current: selectedProvider.address?.street || '—', next: selectedProvider.pendingUpdate?.address?.street || '—' },
                        { label: 'City', current: selectedProvider.address?.city || '—', next: selectedProvider.pendingUpdate?.address?.city || '—' },
                        { label: 'State', current: selectedProvider.address?.state || '—', next: selectedProvider.pendingUpdate?.address?.state || '—' },
                      ]
                  ).map((change) => (
                    <div className="cs-panel-sm" key={change.label}>
                      <strong>{change.label}</strong>
                      <p className="cs-copy-slate">Currently Approved: {change.current}</p>
                      <p className="cs-copy-slate">Requested Update: {change.next}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedProvider.verificationStatus === 'verified' && selectedProvider.pendingUpdate?.status === 'rejected' && (
              <div className="cs-error-inline cs-mt-4" role="note">
                <AlertCircle aria-hidden="true" size={16} />
                <div>
                  <strong>Last Update Request Rejected:</strong>{' '}
                  {selectedProvider.pendingUpdate.rejectionReason || 'No reason provided.'}
                </div>
              </div>
            )}

            <div className="cs-mt-5">
              <h3 className="cs-detail-subhead">
                <UserRound aria-hidden="true" size={15} /> Submitting &amp; Associated Doctors
              </h3>
              {selectedProvider.createdBy ? (
                <div className="cs-panel-sm cs-mt-3">
                  <strong>
                    Dr. {selectedProvider.createdBy.firstName} {selectedProvider.createdBy.lastName}
                  </strong>
                  <p className="cs-copy-slate">
                    {selectedProvider.createdBy.email}
                    {selectedProvider.createdBy.phone ? ` · ${selectedProvider.createdBy.phone}` : ''}
                    {selectedProvider.submittingDoctorProfile?.specialty
                      ? ` · ${selectedProvider.submittingDoctorProfile.specialty}`
                      : ''}
                  </p>
                </div>
              ) : (
                <p className="cs-copy-slate cs-mt-2">Created directly by Admin / System seed.</p>
              )}

              {selectedProvider.associations?.length > 0 && (
                <div className="cs-stack-sm cs-mt-3">
                  {selectedProvider.associations.map((assoc) => (
                    <div className="cs-panel-sm" key={assoc._id}>
                      <strong>
                        Dr. {assoc.doctorId?.firstName} {assoc.doctorId?.lastName}
                      </strong>
                      <p className="cs-copy-slate">
                        {assoc.department}
                        {assoc.designation ? ` · ${assoc.designation}` : ''}
                        {` · Association: ${assoc.status}`}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="cs-page-actions cs-mt-5">
              {(selectedProvider.verificationStatus !== 'verified' || hasPendingClinicUpdate(selectedProvider)) && (
                <button
                  className="btn-primary"
                  onClick={() => openConfirm('approve', selectedProvider)}
                  type="button"
                >
                  <ShieldCheck aria-hidden="true" size={15} />{' '}
                  {hasPendingClinicUpdate(selectedProvider) ? 'Approve Update' : 'Approve'}
                </button>
              )}
              {(selectedProvider.verificationStatus === 'pending' || hasPendingClinicUpdate(selectedProvider)) && (
                <button
                  className="btn-secondary"
                  onClick={() => openConfirm('reject', selectedProvider)}
                  type="button"
                >
                  <XCircle aria-hidden="true" size={15} />{' '}
                  {hasPendingClinicUpdate(selectedProvider) ? 'Reject Update' : 'Reject'}
                </button>
              )}
              {selectedProvider.verificationStatus === 'verified' && (
                <button
                  className="btn-secondary"
                  onClick={() =>
                    openConfirm(
                      selectedProvider.isActive ? 'deactivate' : 'activate',
                      selectedProvider
                    )
                  }
                  type="button"
                >
                  <Power aria-hidden="true" size={15} />
                  {selectedProvider.isActive ? 'Deactivate' : 'Activate'}
                </button>
              )}
              <button
                className="btn-secondary"
                onClick={() => setSelectedProvider(null)}
                type="button"
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      {confirmModal && (
        <div className="cs-modal-overlay" onClick={() => !isProcessing && setConfirmModal(null)}>
          <section
            aria-labelledby="confirm-action-title"
            aria-modal="true"
            className="cs-modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div className="cs-modal-head--plain">
              <div>
                <p className="eyebrow">Confirmation Required</p>
                <h2 className="cs-doctor-modal-h2" id="confirm-action-title">
                  {confirmModal.mode === 'approve' &&
                    (hasPendingClinicUpdate(confirmModal.provider)
                      ? `Approve Update for ${confirmModal.provider.name}?`
                      : `Approve ${confirmModal.provider.name}?`)}
                  {confirmModal.mode === 'reject' &&
                    (hasPendingClinicUpdate(confirmModal.provider)
                      ? `Reject Update for ${confirmModal.provider.name}?`
                      : `Reject ${confirmModal.provider.name}?`)}
                  {confirmModal.mode === 'activate' && `Activate ${confirmModal.provider.name}?`}
                  {confirmModal.mode === 'deactivate' && `Deactivate ${confirmModal.provider.name}?`}
                </h2>
              </div>
              <button
                aria-label="Close confirmation"
                className="cs-modal-close"
                disabled={isProcessing}
                onClick={() => setConfirmModal(null)}
                type="button"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            <form className="cs-stack-md cs-mt-4" onSubmit={executeConfirmedAction}>
              <p className="cs-copy-slate">
                {confirmModal.mode === 'approve' &&
                  (hasPendingClinicUpdate(confirmModal.provider)
                    ? 'Approving this update will apply the requested clinic/hospital changes to the live verified profile.'
                    : 'Approving this organization will activate the doctor-workplace association and make it eligible for patient doctor search.')}
                {confirmModal.mode === 'reject' &&
                  (hasPendingClinicUpdate(confirmModal.provider)
                    ? 'Please provide a clear rejection reason. Existing verified clinic/hospital details will remain active.'
                    : 'Please provide a clear rejection reason so the doctor can update and resubmit.')}
                {confirmModal.mode === 'activate' &&
                  'Activating this organization will restore its visibility in patient search.'}
                {confirmModal.mode === 'deactivate' &&
                  'Deactivating this organization will hide it from patient search and mark active doctor associations as inactive.'}
              </p>

              {confirmModal.mode === 'reject' && (
                <div>
                  <label className="field-label" htmlFor="admin-reject-reason">Rejection Reason *</label>
                  <textarea
                    className="input"
                    id="admin-reject-reason"
                    maxLength={500}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Explain what needs to be corrected..."
                    required
                    rows={3}
                    value={rejectReason}
                  />
                </div>
              )}

              {actionError && (
                <p className="cs-error-inline" role="alert">
                  <AlertCircle aria-hidden="true" size={15} /> {actionError}
                </p>
              )}

              <div className="cs-page-actions">
                <button className="btn-primary" disabled={isProcessing} type="submit">
                  {isProcessing ? 'Processing...' : 'Confirm'}
                </button>
                <button
                  className="btn-secondary"
                  disabled={isProcessing}
                  onClick={() => setConfirmModal(null)}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
