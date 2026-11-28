import { useEffect, useState } from 'react';
import { ArrowLeft, Microscope } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { api, getApiErrorMessage } from '../services/api.js';

export function LabTestDetailPage() {
  const { testId } = useParams();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${testId}:${attempt}`;
  const loading = result?.key !== requestKey;

  useEffect(() => {
    let active = true;
    api.get(`/labs/tests/${testId}`)
      .then(({ data }) => {
        if (active) setResult({ key: requestKey, test: data.data.test, error: '' });
      })
      .catch((error) => {
        if (active) {
          setResult({
            key: requestKey,
            test: null,
            error: getApiErrorMessage(error, 'This diagnostic test could not be loaded.'),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [testId, attempt, requestKey]);

  if (loading) {
    return <div className="container-page"><LoadingState label="Loading diagnostic test" /></div>;
  }
  if (result.error) {
    return (
      <div className="container-page">
        <ErrorState message={result.error} onRetry={() => setAttempt((value) => value + 1)} />
        <Link className="quiet-link cs-back-link cs-back-link--spaced" to="/lab-tests"><ArrowLeft aria-hidden="true" size={15} /> Back to tests and labs</Link>
      </div>
    );
  }
  if (!result.test) {
    return <EmptyState title="Test not found" message="This test is not currently in the active catalog." />;
  }

  const { test } = result;
  return (
    <div className="cs-container-narrow-4">
      <Link className="quiet-link cs-back-link" to="/lab-tests">
        <ArrowLeft aria-hidden="true" size={15} /> Back to tests and labs
      </Link>
      <article className="cs-detail-card cs-detail-card--spaced">
        <span className="cs-icon-tile-indigo cs-icon-tile-indigo--lg">
          <Microscope aria-hidden="true" size={24} />
        </span>
        <p className="eyebrow cs-detail-eyebrow-mt">Diagnostic test · {test.category}</p>
        <h1 className="cs-detail-title--lg">{test.name}</h1>
        {test.description && <p className="cs-detail-lead--mt4">{test.description}</p>}
        <dl className="cs-detail-dl">
          {test.sampleType && <div><dt>Sample type</dt><dd className="cs-detail-dd-medium">{test.sampleType}</dd></div>}
          {test.preparations && <div><dt>Preparation</dt><dd className="cs-detail-dd-medium">{test.preparations}</dd></div>}
          {test.reportTurnaround && <div><dt>Report turnaround</dt><dd className="cs-detail-dd-medium">{test.reportTurnaround}</dd></div>}
        </dl>
        <p className="cs-alert-warn cs-alert-warn--lg">
          This is the platform-wide test catalog. Lab-specific test offerings, prices, and appointment availability are not configured in the current API. Contact a verified lab or submit a request that the lab can confirm.
        </p>
        <Link className="btn-primary cs-mt-5" to="/lab-tests">Find a laboratory</Link>
      </article>
    </div>
  );
}
