import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Clock3, MapPin, Phone, Stethoscope } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SuggestionInput } from '../components/SuggestionInput.jsx';
import { api, getApiErrorMessage } from '../services/api.js';

const commonSpecialties = [
  'Cardiology',
  'Dermatology',
  'Neurology',
  'Orthopedics',
  'Pediatrics',
  'General Medicine',
  'Gynecology',
  'Ophthalmology',
  'ENT',
  'Psychiatry',
  'Dentistry',
];

const commonCities = [
  'Pune',
  'Bengaluru',
  'New Delhi',
  'Mumbai',
  'Chennai',
  'Hyderabad',
  'Kolkata',
  'Jaipur',
];

function mergeSuggestions(databaseValues, fallbackValues) {
  const seen = new Set();
  const merged = [];
  for (const val of databaseValues) {
    const clean = typeof val === 'string' ? val.trim() : '';
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(clean);
    }
  }
  for (const val of fallbackValues) {
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(val);
    }
  }
  return merged;
}

function doctorName(doctor) {
  const { firstName = '', lastName = '' } = doctor.userId || {};
  return `Dr. ${firstName} ${lastName}`.trim();
}

export function DoctorsPage() {
  // Doctor search state
  const [doctors, setDoctors] = useState([]);
  const [filters, setFilters] = useState({ q: '', specialty: '', providerName: '', city: '', state: '' });
  const [appliedFilters, setAppliedFilters] = useState({ q: '', specialty: '', providerName: '', city: '', state: '' });
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, pages: 0 });
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Clinic/Hospital search state
  const [clinics, setClinics] = useState([]);
  const [clinicFilters, setClinicFilters] = useState({ q: '', department: '', city: '' });
  const [appliedClinicFilters, setAppliedClinicFilters] = useState({ q: '', department: '', city: '' });
  const [clinicPagination, setClinicPagination] = useState({ page: 1, limit: 12, total: 0, pages: 0 });
  const [clinicPage, setClinicPage] = useState(1);
  const [clinicsLoading, setClinicsLoading] = useState(true);
  const [clinicsError, setClinicsError] = useState('');
  const [clinicsReloadKey, setClinicsReloadKey] = useState(0);

  // Database-driven dropdown filter suggestions (fetched once)
  const [filterOptions, setFilterOptions] = useState({
    specialties: [],
    cities: [],
    states: [],
    clinics: [],
  });

  useEffect(() => {
    let active = true;
    api
      .get('/doctors/filters')
      .then(({ data }) => {
        if (active && data?.data) {
          setFilterOptions({
            specialties: data.data.specialties || [],
            cities: data.data.cities || [],
            states: data.data.states || [],
            clinics: data.data.clinics || [],
          });
        }
      })
      .catch(() => {
        // Non-blocking: supplementary suggestions remain available even if options request fails
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get('/doctors', { params: { ...appliedFilters, page, limit: 12 } })
      .then(({ data }) => {
        if (active) {
          setDoctors(data.data.doctors || []);
          setPagination(data.data.pagination || { page: 1, limit: 12, total: 0, pages: 0 });
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            getApiErrorMessage(
              requestError,
              'The doctor directory is not available right now. Check that the backend is running and try again.'
            )
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedFilters, page, reloadKey]);

  useEffect(() => {
    let active = true;
    api
      .get('/doctors/clinics', { params: { ...appliedClinicFilters, page: clinicPage, limit: 12 } })
      .then(({ data }) => {
        if (active) {
          setClinics(data.data.clinics || []);
          setClinicPagination(data.data.pagination || { page: 1, limit: 12, total: 0, pages: 0 });
          setClinicsError('');
        }
      })
      .catch((requestError) => {
        if (active) {
          setClinicsError(
            getApiErrorMessage(
              requestError,
              'Verified clinics and hospitals are not available right now. Please try again.'
            )
          );
        }
      })
      .finally(() => {
        if (active) setClinicsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedClinicFilters, clinicPage, clinicsReloadKey]);

  const specialtySuggestions = useMemo(
    () => mergeSuggestions(filterOptions.specialties, commonSpecialties),
    [filterOptions.specialties]
  );

  const citySuggestions = useMemo(
    () => mergeSuggestions(filterOptions.cities, commonCities),
    [filterOptions.cities]
  );

  const clinicSuggestions = useMemo(
    () =>
      (filterOptions.clinics || []).map((clinic) => ({
        value: clinic.name,
        label: clinic.name,
        hint: clinic.city ? `${clinic.type} · ${clinic.city}` : clinic.type,
      })),
    [filterOptions.clinics]
  );

  function updateFilter(event) {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function applyDoctorFilterValue(field, value) {
    const next = { ...filters, [field]: value };
    setFilters(next);
    setIsLoading(true);
    setError('');
    setPage(1);
    setAppliedFilters(
      Object.fromEntries(Object.entries(next).map(([key, val]) => [key, val.trim()]))
    );
  }

  function submitSearch(event) {
    event.preventDefault();
    setIsLoading(true);
    setError('');
    setPage(1);
    setAppliedFilters(
      Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, value.trim()]))
    );
  }

  function retrySearch() {
    setIsLoading(true);
    setError('');
    setReloadKey((key) => key + 1);
  }

  function updateClinicFilter(event) {
    setClinicFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function applyClinicFilterValue(field, value) {
    const next = { ...clinicFilters, [field]: value };
    setClinicFilters(next);
    setClinicsLoading(true);
    setClinicsError('');
    setClinicPage(1);
    setAppliedClinicFilters(
      Object.fromEntries(Object.entries(next).map(([key, val]) => [key, val.trim()]))
    );
  }

  function submitClinicSearch(event) {
    event.preventDefault();
    setClinicsLoading(true);
    setClinicsError('');
    setClinicPage(1);
    setAppliedClinicFilters(
      Object.fromEntries(Object.entries(clinicFilters).map(([key, value]) => [key, value.trim()]))
    );
  }

  function retryClinicSearch() {
    setClinicsLoading(true);
    setClinicsError('');
    setClinicsReloadKey((key) => key + 1);
  }

  return (
    <div className="container-page">
      <SearchPageHeader
        description="Find a doctor by name, specialty, clinic, or city. Directory results include verified, active providers."
        eyebrow="Care directory"
        icon={Stethoscope}
        title="Find the right doctor"
      />

      <section aria-labelledby="doctor-search-title">
        <h2 className="sr-only" id="doctor-search-title">Search doctors</h2>
        <form aria-label="Search doctors" className="card-shadow cs-filter-panel" onSubmit={submitSearch}>
          <div className="cs-filter-grid-4">
            <label className="cs-dir-label" htmlFor="doctor-q">
              Doctor name
              <input
                autoComplete="off"
                className="form-control cs-dir-control"
                id="doctor-q"
                name="q"
                onChange={updateFilter}
                placeholder="Search doctor name"
                type="search"
                value={filters.q}
              />
            </label>

            <SuggestionInput
              id="doctor-specialty"
              label="Specialty"
              name="specialty"
              onChange={updateFilter}
              onClear={() => applyDoctorFilterValue('specialty', '')}
              onSelect={(value) => applyDoctorFilterValue('specialty', value)}
              placeholder="e.g. Cardiology"
              suggestions={specialtySuggestions}
              value={filters.specialty}
            />

            <SuggestionInput
              id="doctor-providerName"
              label="Clinic or provider"
              name="providerName"
              onChange={updateFilter}
              onClear={() => applyDoctorFilterValue('providerName', '')}
              onSelect={(value) => applyDoctorFilterValue('providerName', value)}
              placeholder="Provider name"
              suggestions={clinicSuggestions}
              value={filters.providerName}
            />

            <SuggestionInput
              id="doctor-city"
              label="City"
              name="city"
              onChange={updateFilter}
              onClear={() => applyDoctorFilterValue('city', '')}
              onSelect={(value) => applyDoctorFilterValue('city', value)}
              placeholder="City"
              suggestions={citySuggestions}
              value={filters.city}
            />
            <SuggestionInput
              id="doctor-state"
              label="State"
              name="state"
              onChange={updateFilter}
              onClear={() => applyDoctorFilterValue('state', '')}
              onSelect={(value) => applyDoctorFilterValue('state', value)}
              placeholder="State"
              suggestions={filterOptions.states || []}
              value={filters.state}
            />
          </div>
          <div className="cs-filter-actions">
            <button className="btn-primary cs-btn-search" type="submit">Search doctors</button>
            <button
              className="btn-secondary cs-btn-search"
              onClick={() => {
                const cleared = { q: '', specialty: '', providerName: '', city: '', state: '' };
                setFilters(cleared);
                setAppliedFilters(cleared);
                setPage(1);
                setIsLoading(true);
                setError('');
              }}
              type="button"
            >
              Clear filters
            </button>
          </div>
        </form>

        <div className="cs-results-block">
          {isLoading && (
            <LoadingState label="Loading doctor directory" />
          )}
          {!isLoading && error && (
            <ErrorState message={error} onRetry={retrySearch} />
          )}
          {!isLoading && !error && doctors.length === 0 && (
            <EmptyState
              message="Try adjusting your filters, or check back when more verified doctor profiles are available."
              title="No doctors found"
            />
          )}
          {!isLoading && !error && doctors.length > 0 && (
            <>
              <p className="cs-results-count" aria-live="polite">
                Showing {(page - 1) * pagination.limit + 1}–{Math.min(page * pagination.limit, pagination.total)} of {pagination.total} doctors
              </p>
              <div className="cs-cards-grid-3">
                {doctors.map((doctor) => (
                  <article className="cs-dir-card cs-dir-card--interactive" key={doctor._id}>
                    <div className="cs-card-head">
                      <span className="cs-icon-tile-lg">
                        <Stethoscope aria-hidden="true" size={22} />
                      </span>
                      <div className="cs-card-title-wrap">
                        <h3 className="cs-card-title">{doctorName(doctor)}</h3>
                        <p className="cs-card-subtitle">{doctor.specialty}</p>
                      </div>
                    </div>
                    {doctor.qualifications?.length > 0 && (
                      <p className="cs-card-text">{doctor.qualifications.join(' · ')}</p>
                    )}
                    {(() => {
                      const workplaces = doctor.approvedProviders?.length
                        ? doctor.approvedProviders
                        : doctor.providerId?.name
                          ? [doctor.providerId]
                          : [];
                      return workplaces.map((wp) => (
                        <div className="cs-mt-2" key={wp._id || wp.name}>
                          <p className="cs-card-provider">
                            {wp.name}
                            {wp.type ? ` · ${wp.type.charAt(0).toUpperCase() + wp.type.slice(1)}` : ''}
                          </p>
                          {(wp.address?.city || wp.address?.state) && (
                            <p className="cs-card-city">
                              {[wp.address?.street, wp.address?.city, wp.address?.state].filter(Boolean).join(', ')}
                            </p>
                          )}
                        </div>
                      ));
                    })()}
                    {typeof doctor.consultationFee === 'number' && (
                      <p className="cs-card-fee">
                        Consultation fee <span className="cs-card-fee-value">{doctor.consultationFee}</span>
                      </p>
                    )}
                    {doctor.userId?._id && (
                      <Link className="quiet-link cs-card-link" to={`/doctors/${doctor.userId._id}`}>
                        View profile and availability <ArrowRight aria-hidden="true" size={15} />
                      </Link>
                    )}
                  </article>
                ))}
              </div>
              {pagination.pages > 1 && (
                <nav aria-label="Doctor directory pages" className="cs-pagination">
                  <button
                    className="btn-secondary"
                    disabled={page <= 1}
                    onClick={() => {
                      setIsLoading(true);
                      setPage((current) => current - 1);
                    }}
                    type="button"
                  >
                    <ArrowLeft aria-hidden="true" size={16} /> Previous
                  </button>
                  <p className="cs-pagination-label" aria-live="polite">Page {page} of {pagination.pages}</p>
                  <button
                    className="btn-secondary"
                    disabled={page >= pagination.pages}
                    onClick={() => {
                      setIsLoading(true);
                      setPage((current) => current + 1);
                    }}
                    type="button"
                  >
                    Next <ArrowRight aria-hidden="true" size={16} />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="clinic-search-title" className="cs-section-gap">
        <h2 className="cs-section-heading" id="clinic-search-title">Find a clinic or hospital</h2>
        <p className="cs-section-sub">
          Search verified clinics and hospitals by name, department, or city, and view their associated doctors.
        </p>

        <form aria-label="Search clinics and hospitals" className="card-shadow cs-filter-panel cs-filter-panel--spaced" onSubmit={submitClinicSearch}>
          <div className="cs-filter-grid-3">
            <SuggestionInput
              id="clinic-q"
              label="Clinic or hospital name"
              name="q"
              onChange={updateClinicFilter}
              onClear={() => applyClinicFilterValue('q', '')}
              onSelect={(value) => applyClinicFilterValue('q', value)}
              placeholder="Search clinic or hospital"
              suggestions={clinicSuggestions}
              value={clinicFilters.q}
            />

            <SuggestionInput
              id="clinic-department"
              label="Specialization / department"
              name="department"
              onChange={updateClinicFilter}
              onClear={() => applyClinicFilterValue('department', '')}
              onSelect={(value) => applyClinicFilterValue('department', value)}
              placeholder="e.g. Cardiology"
              suggestions={specialtySuggestions}
              value={clinicFilters.department}
            />

            <SuggestionInput
              id="clinic-city"
              label="City"
              name="city"
              onChange={updateClinicFilter}
              onClear={() => applyClinicFilterValue('city', '')}
              onSelect={(value) => applyClinicFilterValue('city', value)}
              placeholder="City"
              suggestions={citySuggestions}
              value={clinicFilters.city}
            />
          </div>
          <div className="cs-filter-actions">
            <button className="btn-primary cs-btn-search" type="submit">Search clinics & hospitals</button>
            <button
              className="btn-secondary cs-btn-search"
              onClick={() => {
                const cleared = { q: '', department: '', city: '' };
                setClinicFilters(cleared);
                setAppliedClinicFilters(cleared);
                setClinicPage(1);
                setClinicsLoading(true);
                setClinicsError('');
              }}
              type="button"
            >
              Clear filters
            </button>
          </div>
        </form>

        <div className="cs-results-block--sm">
          {clinicsLoading && (
            <LoadingState label="Loading verified clinics and hospitals" />
          )}
          {!clinicsLoading && clinicsError && (
            <ErrorState message={clinicsError} onRetry={retryClinicSearch} />
          )}
          {!clinicsLoading && !clinicsError && clinics.length === 0 && (
            <EmptyState
              message="Try adjusting your clinic name, department, or city filter."
              title="No clinics or hospitals found"
            />
          )}
          {!clinicsLoading && !clinicsError && clinics.length > 0 && (
            <>
              <p className="cs-results-count" aria-live="polite">
                Showing {(clinicPage - 1) * clinicPagination.limit + 1}–{Math.min(clinicPage * clinicPagination.limit, clinicPagination.total)} of {clinicPagination.total} clinics & hospitals
              </p>
              <div className="cs-cards-grid-3">
                {clinics.map((clinic) => (
                  <article className="cs-dir-card cs-dir-card--interactive" key={clinic._id}>
                    <div className="cs-card-head--between">
                      <div className="cs-card-head--tight">
                        <span className="cs-icon-tile-md">
                          <Building2 aria-hidden="true" size={20} />
                        </span>
                        <div className="cs-card-title-wrap">
                          <h3 className="cs-card-title">{clinic.name}</h3>
                          <span className="cs-badge-teal cs-badge-teal--compact">
                            {clinic.type}
                          </span>
                        </div>
                      </div>
                    </div>

                    {clinic.address && (
                      <p className="cs-meta-line cs-meta-line--top">
                        <MapPin aria-hidden="true" className="cs-meta-icon cs-meta-icon--top" size={15} />
                        <span>
                          {[clinic.address.street, clinic.address.city, clinic.address.state, clinic.address.pincode]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </p>
                    )}

                    {clinic.operatingHours && (
                      <p className="cs-meta-line">
                        <Clock3 aria-hidden="true" className="cs-meta-icon" size={14} />
                        <span>{clinic.operatingHours}</span>
                      </p>
                    )}

                    {clinic.phone && (
                      <p className="cs-meta-line">
                        <Phone aria-hidden="true" className="cs-meta-icon" size={14} />
                        <span>{clinic.phone}</span>
                      </p>
                    )}

                    {clinic.departments?.length > 0 && (
                      <div className="cs-card-divider">
                        <p className="cs-card-divider-label">Departments</p>
                        <div className="cs-chip-row">
                          {clinic.departments.map((dept) => (
                            <span className="cs-dept-chip" key={dept}>
                              {dept}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {clinic.doctors?.length > 0 && (
                      <div className="cs-card-divider">
                        <p className="cs-card-divider-label">
                          Associated doctors ({clinic.doctors.length})
                        </p>
                        <ul className="cs-clinic-doctor-list">
                          {clinic.doctors.map((doc) => (
                            <li key={doc._id}>
                              <Link className="quiet-link cs-clinic-doctor-link" to={`/doctors/${doc.userId}`}>
                                <span>{doc.name} · {doc.specialty}</span>
                                <ArrowRight aria-hidden="true" size={14} />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                ))}
              </div>
              {clinicPagination.pages > 1 && (
                <nav aria-label="Clinic directory pages" className="cs-pagination">
                  <button
                    className="btn-secondary"
                    disabled={clinicPage <= 1}
                    onClick={() => {
                      setClinicsLoading(true);
                      setClinicPage((current) => current - 1);
                    }}
                    type="button"
                  >
                    <ArrowLeft aria-hidden="true" size={16} /> Previous
                  </button>
                  <p className="cs-pagination-label" aria-live="polite">Page {clinicPage} of {clinicPagination.pages}</p>
                  <button
                    className="btn-secondary"
                    disabled={clinicPage >= clinicPagination.pages}
                    onClick={() => {
                      setClinicsLoading(true);
                      setClinicPage((current) => current + 1);
                    }}
                    type="button"
                  >
                    Next <ArrowRight aria-hidden="true" size={16} />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
