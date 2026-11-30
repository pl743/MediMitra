import { useEffect, useRef, useState } from 'react';
import { extractApiErrorMessage, fetchAuthorizedPdfPreview } from '../services/api.js';
import { LoadingState } from './PageStates.jsx';

export function PdfPreviewModal({ report, onClose, onUnauthorized }) {
  const reportId = report?.id;
  const revision = report?.revision;
  const filename = report?.filename || 'Laboratory report';
  const details = report?.details || '';
  const unauthorizedHandler = useRef(onUnauthorized);
  const requestKey = `${reportId || ''}:${revision || ''}`;
  const [previewResult, setPreviewResult] = useState({
    requestKey: '',
    previewUrl: '',
    loading: true,
    error: '',
  });
  const currentResult = previewResult.requestKey === requestKey
    ? previewResult
    : { previewUrl: '', loading: Boolean(reportId), error: '' };
  const previewUrl = currentResult.previewUrl;
  const loading = currentResult.loading;
  const error = currentResult.error;

  useEffect(() => {
    unauthorizedHandler.current = onUnauthorized;
  }, [onUnauthorized]);

  useEffect(() => {
    if (!reportId) return undefined;

    const controller = new AbortController();
    let active = true;
    let objectUrl = '';

    async function loadPreview() {
      try {
        const blob = await fetchAuthorizedPdfPreview(`/reports/${reportId}/preview`, {
          params: revision ? { revision } : undefined,
          signal: controller.signal,
        });
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewResult({
          requestKey,
          previewUrl: objectUrl,
          loading: false,
          error: '',
        });
      } catch (requestError) {
        if (!active || ['AbortError', 'CanceledError'].includes(requestError.name)) return;
        if (requestError.response?.status === 401) unauthorizedHandler.current?.();
        const message = requestError.response
          ? await extractApiErrorMessage(requestError, 'The report could not be previewed.')
          : requestError.message || 'The report could not be previewed.';
        if (active) {
          setPreviewResult({
            requestKey,
            previewUrl: '',
            loading: false,
            error: message,
          });
        }
      }
    }

    loadPreview();
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [reportId, requestKey, revision]);

  return (
    <div
      aria-label="Secure PDF report preview"
      aria-modal="true"
      className="cs-modal-overlay cs-modal-overlay--preview"
      onClick={onClose}
      role="dialog"
    >
      <section
        aria-busy={loading}
        aria-labelledby="pdf-preview-title"
        className="cs-modal-card--preview"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="cs-widget-head cs-mb-3">
          <div className="cs-min-w-0">
            <p className="eyebrow">Secure report preview</p>
            <h2 className="cs-card-title-navy cs-pdf-preview-title" id="pdf-preview-title">{filename}</h2>
            {details && <p className="cs-record-meta">{details}</p>}
            <p className="cs-record-meta">
              Use the PDF viewer controls to navigate pages and zoom. Preview does not prevent saving, printing, screenshots, or extraction.
            </p>
          </div>
          <button
            aria-label="Close report preview"
            className="btn-secondary cs-btn-md-pad cs-btn-flush cs-shrink-0"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>

        {!reportId ? (
          <p className="cs-error-inline cs-pdf-preview-state" role="alert">This report is not available for preview.</p>
        ) : loading ? (
          <div className="cs-pdf-preview-state"><LoadingState label="Loading secure report preview" /></div>
        ) : error ? (
          <p className="cs-error-inline cs-pdf-preview-state" role="alert">{error}</p>
        ) : (
          <iframe
            className="cs-preview-frame"
            src={`${previewUrl}#toolbar=1&navpanes=1&view=FitH`}
            title={`PDF preview: ${filename}`}
          />
        )}
      </section>
    </div>
  );
}
