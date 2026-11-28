import { useEffect, useState } from 'react';
import { BadgeCheck, FileCheck2, XCircle } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from './PageStates.jsx';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function formatDate(value) {
  if (!value) return 'Unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function LabReportVerificationPanel() {
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [reasons, setReasons] = useState({});
  const [busyId, setBusyId] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/reports/verification-queue'))
      .then(({ data }) => {
        if (active) {
          setReports(data.data.reports);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError, 'The verification queue could not be loaded.'));
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function review(report, status) {
    const reason = reasons[report._id]?.trim();
    if (status === 'rejected' && !reason) {
      setActionError('A reason is required before rejecting a report.');
      return;
    }
    const verb = status === 'approved' ? 'approve and publish' : 'reject';
    if (!window.confirm(`Are you sure you want to ${verb} this report?`)) return;
    setBusyId(report._id);
    setActionError('');
    setNotice('');
    try {
      await withAuthRefresh(() => api.patch(`/reports/${report._id}/verification`, {
        status,
        ...(status === 'rejected' ? { reason } : {}),
      }));
      setNotice(status === 'approved' ? 'Report approved and published to the patient.' : 'Report returned to laboratory staff for revision.');
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'The report review could not be saved.'));
    } finally {
      setBusyId('');
    }
  }

  async function preview(reportId) {
    setActionError('');
    try {
      const { data } = await withAuthRefresh(() => api.get(`/reports/${reportId}/download`, { responseType: 'blob' }));
      const nextUrl = URL.createObjectURL(data);
      setPreviewUrl((currentUrl) => {
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        return nextUrl;
      });
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'The report could not be previewed.'));
    }
  }

  if (error) return <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />;
  if (!reports) return <LoadingState label="Loading reports awaiting verification" />;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Laboratory report verification</h2>
        <p className="mt-1 text-sm text-slate-600">Review submitted reports. Approval publishes a report to the patient; rejection returns it to the assigned laboratory.</p>
      </div>
      {actionError && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
      {notice && <p className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900" role="status">{notice}</p>}
      {!reports.length ? <EmptyState title="No reports awaiting verification" message="Reports submitted by laboratory staff will appear here." /> : (
        <ul className="space-y-4">
          {reports.map((report) => (
            <li className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={report._id}>
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div>
                  <h3 className="font-bold text-[#102a43]">{report.labBookingId?.testId?.name || 'Diagnostic test report'}</h3>
                  <p className="mt-1 text-sm text-slate-700">Patient: {report.patientId?.firstName} {report.patientId?.lastName}</p>
                  <p className="mt-1 text-xs text-slate-500">{report.labId?.name} · Submitted {formatDate(report.submittedAt)} · {report.originalFilename} · {Math.ceil((report.fileSize || 0) / 1024)} KB</p>
                  {report.summary && <p className="mt-2 text-sm text-slate-600">{report.summary}</p>}
                  <button className="btn-secondary mt-3 px-3 py-2 text-xs" disabled={busyId === report._id} onClick={() => preview(report._id)} type="button"><FileCheck2 size={15} /> Preview PDF</button>
                </div>
                <div className="grid gap-2 xl:min-w-72">
                  <button className="btn-primary justify-center" disabled={Boolean(busyId)} onClick={() => review(report, 'approved')} type="button">
                    <BadgeCheck size={16} /> {busyId === report._id ? 'Saving…' : 'Approve and publish'}
                  </button>
                  <label className="text-xs font-semibold text-slate-600">
                    Reason for rejection
                    <input className="form-control mt-1.5" maxLength={500} onChange={(event) => setReasons((current) => ({ ...current, [report._id]: event.target.value }))} value={reasons[report._id] || ''} />
                  </label>
                  <button className="btn-secondary justify-center border-rose-200 text-rose-700" disabled={Boolean(busyId) || !reasons[report._id]?.trim()} onClick={() => review(report, 'rejected')} type="button">
                    <XCircle size={16} /> Reject and request revision
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {previewUrl && (
        <div aria-label="Report preview" aria-modal="true" className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 sm:p-8" role="dialog">
          <div className="flex h-full max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl bg-white p-3 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-bold text-[#102a43]">Report verification preview</h2>
              <button className="btn-secondary px-3 py-2" onClick={() => setPreviewUrl('')} type="button">Close preview</button>
            </div>
            <iframe className="min-h-0 flex-1 rounded-xl border border-slate-200" src={previewUrl} title="Laboratory report PDF preview" />
          </div>
        </div>
      )}
    </section>
  );
}
