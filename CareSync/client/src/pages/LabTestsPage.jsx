import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, MapPin, Microscope } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader, SearchBox } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage } from '../services/api.js';

const categories = ['blood', 'urine', 'imaging', 'pathology', 'cardiology', 'neurology', 'other'];

export function LabTestsPage() {
  const { user } = useAuth();
  const [testName, setTestName] = useState('');
  const [appliedTestName, setAppliedTestName] = useState('');
  const [category, setCategory] = useState('');
  const [appliedCategory, setAppliedCategory] = useState('');
  const [labName, setLabName] = useState('');
  const [city, setCity] = useState('');
  const [appliedLabName, setAppliedLabName] = useState('');
  const [appliedCity, setAppliedCity] = useState('');
  const [testPage, setTestPage] = useState(1);
  const [labPage, setLabPage] = useState(1);
  const [testState, setTestState] = useState(null);
  const [labState, setLabState] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const testRequestKey = `${appliedTestName}:${appliedCategory}:${testPage}:${reloadKey}`;
  const labRequestKey = `${appliedLabName}:${appliedCity}:${labPage}:${reloadKey}`;
  const testLoading = testState?.key !== testRequestKey;
  const labLoading = labState?.key !== labRequestKey;
  const tests = testLoading ? [] : testState.tests;
  const labs = labLoading ? [] : labState.labs;

  useEffect(() => {
    let active = true;
    api.get('/labs/tests', {
      params: {
        name: appliedTestName || undefined,
        category: appliedCategory || undefined,
        page: testPage,
        limit: 12,
      },
    })
      .then(({ data }) => {
        if (active) {
          setTestState({
            key: testRequestKey,
            tests: data.data.tests,
            pagination: data.data.pagination,
            error: '',
          });
        }
      })
      .catch((error) => {
        if (active) {
          setTestState({
            key: testRequestKey,
            tests: [],
            pagination: null,
            error: getApiErrorMessage(error, 'The diagnostic test catalog could not be loaded.'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [appliedTestName, appliedCategory, testPage, reloadKey, testRequestKey]);

  useEffect(() => {
    let active = true;
    api.get('/labs', {
      params: {
        name: appliedLabName || undefined,
        city: appliedCity || undefined,
        page: labPage,
        limit: 12,
      },
    })
      .then(({ data }) => {
        if (active) {
          setLabState({
            key: labRequestKey,
            labs: data.data.labs,
            pagination: data.data.pagination,
            error: '',
          });
        }
      })
      .catch((error) => {
        if (active) {
          setLabState({
            key: labRequestKey,
            labs: [],
            pagination: null,
            error: getApiErrorMessage(error, 'Verified laboratories could not be loaded.'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [appliedLabName, appliedCity, labPage, reloadKey, labRequestKey]);

  function submitTestSearch(event) {
    event.preventDefault();
    setAppliedTestName(testName.trim());
    setAppliedCategory(category);
    setTestPage(1);
  }

  function submitLabSearch(event) {
    event.preventDefault();
    setAppliedLabName(labName.trim());
    setAppliedCity(city.trim());
    setLabPage(1);
  }

  function retryCatalog() {
    setReloadKey((key) => key + 1);
  }

  return (
    <div className="container-page">
      <SearchPageHeader
        description="Explore the active diagnostic catalog and find verified laboratories. A booking is a request that the selected lab must confirm."
        eyebrow="Diagnostic care"
        icon={Microscope}
        title="Labs and diagnostic tests"
      />

      <section aria-labelledby="test-search-title">
        {user?.role === 'patient' && (
          <div className="cs-top-action-row">
            <Link className="btn-secondary cs-btn-xs" to="/lab-bookings">
              View My Lab Bookings <ArrowRight aria-hidden="true" size={14} />
            </Link>
          </div>
        )}
        <h2 className="cs-section-heading" id="test-search-title">Search the test catalog</h2>
        <div aria-label="Search lab tests" className="card-shadow cs-filter-panel cs-filter-panel--spaced">
          <div className="cs-filter-grid-catalog">
            <SearchBox
              buttonLabel="Search tests"
              label="Search lab tests by name"
              onChange={(event) => setTestName(event.target.value)}
              onSubmit={submitTestSearch}
              placeholder="Try a test name"
              value={testName}
            />
            <label className="cs-dir-label" htmlFor="lab-category">
              Category
              <select
                className="form-control cs-dir-control cs-dir-select"
                id="lab-category"
                onChange={(event) => setCategory(event.target.value)}
                value={category}
              >
                <option value="">All categories</option>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="cs-results-block--sm">
          {testLoading && (
            <LoadingState label="Loading the test catalog" />
          )}
          {!testLoading && testState.error && (
            <ErrorState message={testState.error} onRetry={retryCatalog} />
          )}
          {!testLoading && !testState.error && tests.length === 0 && (
            <EmptyState title="No diagnostic tests found" message="Try a different search or category." />
          )}
          {!testLoading && !testState.error && tests.length > 0 && (
            <>
            <p className="cs-results-count" aria-live="polite">
              Showing {(testPage - 1) * testState.pagination.limit + 1}–{Math.min(testPage * testState.pagination.limit, testState.pagination.total)} of {testState.pagination.total} catalog tests
            </p>
            <div className="cs-cards-grid-3">
              {tests.map((test) => (
                <article className="cs-dir-card" key={test._id}>
                  <div className="cs-card-head--between">
                    <span className="cs-icon-tile-indigo">
                      <Microscope aria-hidden="true" size={21} />
                    </span>
                    <span className="cs-badge-teal">
                      {test.category}
                    </span>
                  </div>
                  <h3 className="cs-card-title--mt">{test.name}</h3>
                  {test.description && <p className="cs-card-text--tight">{test.description}</p>}
                  {(test.sampleType || test.reportTurnaround || test.preparations) && (
                    <dl className="cs-test-dl">
                      {test.sampleType && <div className="cs-test-dl-row"><dt>Sample</dt><dd>{test.sampleType}</dd></div>}
                      {test.reportTurnaround && <div className="cs-test-dl-row"><dt>Report time</dt><dd>{test.reportTurnaround}</dd></div>}
                      {test.preparations && <div><dt>Preparation</dt><dd className="cs-test-dl-prep">{test.preparations}</dd></div>}
                    </dl>
                  )}
                  <Link className="quiet-link cs-card-link cs-card-link--sm" to={`/lab-tests/${test._id}`}>
                    Test details <ArrowRight aria-hidden="true" size={15} />
                  </Link>
                </article>
              ))}
            </div>
            {testState.pagination.pages > 1 && (
              <nav aria-label="Diagnostic test catalog pages" className="cs-pagination cs-pagination--compact">
                <button className="btn-secondary" disabled={testPage <= 1} onClick={() => setTestPage((page) => page - 1)} type="button">
                  <ArrowLeft aria-hidden="true" size={16} /> Previous
                </button>
                <p aria-live="polite" className="cs-pagination-label">Page {testPage} of {testState.pagination.pages}</p>
                <button className="btn-secondary" disabled={testPage >= testState.pagination.pages} onClick={() => setTestPage((page) => page + 1)} type="button">
                  Next <ArrowRight aria-hidden="true" size={16} />
                </button>
              </nav>
            )}
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="lab-search-title" className="cs-section-gap">
        <h2 className="cs-section-heading" id="lab-search-title">Find a verified laboratory</h2>
        <form aria-label="Search laboratories" className="card-shadow cs-filter-panel cs-filter-panel--spaced cs-filter-grid-2" onSubmit={submitLabSearch}>
          <label className="cs-dir-label" htmlFor="lab-name">
            Laboratory name
            <input className="form-control cs-dir-control" id="lab-name" onChange={(event) => setLabName(event.target.value)} placeholder="Search laboratories" value={labName} />
          </label>
          <label className="cs-dir-label" htmlFor="lab-city">
            City
            <input className="form-control cs-dir-control" id="lab-city" onChange={(event) => setCity(event.target.value)} placeholder="City" value={city} />
          </label>
          <div className="cs-filter-span-full">
            <button className="btn-primary cs-btn-search" type="submit">Search laboratories</button>
          </div>
        </form>
        <div className="cs-results-block--sm">
          {labLoading && (
            <LoadingState label="Loading verified laboratories" />
          )}
          {!labLoading && labState.error && (
            <ErrorState message={labState.error} onRetry={retryCatalog} />
          )}
          {!labLoading && !labState.error && labs.length === 0 && (
            <EmptyState title="No verified laboratories found" message="Try another laboratory name or city." />
          )}
          {!labLoading && !labState.error && labs.length > 0 && (
            <>
            <p className="cs-results-count" aria-live="polite">
              Showing {(labPage - 1) * labState.pagination.limit + 1}–{Math.min(labPage * labState.pagination.limit, labState.pagination.total)} of {labState.pagination.total} verified labs
            </p>
            <div className="cs-cards-grid-3">
              {labs.map((lab) => (
                <article className="cs-dir-card" key={lab._id}>
                  <h3 className="cs-card-title--wrap">{lab.name}</h3>
                  {lab.address && (
                    <p className="cs-meta-line cs-meta-line--lab">
                      <MapPin aria-hidden="true" className="cs-meta-icon cs-meta-icon--top" size={15} />
                      {[lab.address.street, lab.address.city, lab.address.state, lab.address.pincode].filter(Boolean).join(', ')}
                    </p>
                  )}
                  {lab.operatingHours && <p className="cs-meta-line">Hours: {lab.operatingHours}</p>}
                  <Link className="quiet-link cs-card-link cs-card-link--sm" to={`/labs/${lab._id}`}>
                    Laboratory details and booking request <ArrowRight aria-hidden="true" size={15} />
                  </Link>
                </article>
              ))}
            </div>
            {labState.pagination.pages > 1 && (
              <nav aria-label="Laboratory directory pages" className="cs-pagination cs-pagination--compact">
                <button className="btn-secondary" disabled={labPage <= 1} onClick={() => setLabPage((page) => page - 1)} type="button">
                  <ArrowLeft aria-hidden="true" size={16} /> Previous
                </button>
                <p aria-live="polite" className="cs-pagination-label">Page {labPage} of {labState.pagination.pages}</p>
                <button className="btn-secondary" disabled={labPage >= labState.pagination.pages} onClick={() => setLabPage((page) => page + 1)} type="button">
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
