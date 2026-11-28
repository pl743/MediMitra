import { AlertCircle, LoaderCircle, SearchX } from 'lucide-react';

export function LoadingState({ label = 'Loading results' }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-center" role="status">
      <LoaderCircle aria-hidden="true" className="animate-spin text-teal-700" size={27} />
      <p className="text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center" role="alert">
      <AlertCircle aria-hidden="true" className="mx-auto text-rose-700" size={25} />
      <h2 className="mt-3 font-semibold text-rose-950">We couldn’t load this right now</h2>
      <p className="mx-auto mt-1 max-w-lg text-sm leading-6 text-rose-800">{message}</p>
      {onRetry && (
        <button className="btn-secondary mt-4 border-rose-200 text-rose-900 hover:bg-white" onClick={onRetry} type="button">
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, message }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-5 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-500">
        <SearchX aria-hidden="true" size={21} />
      </span>
      <h2 className="mt-3 font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-md text-sm leading-6 text-slate-600">{message}</p>
    </div>
  );
}

export function SkeletonCards({ count = 6 }) {
  return (
    <div aria-busy="true" aria-label="Loading statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, index) => (
        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5" key={index}>
          <div className="flex items-center justify-between">
            <div className="h-11 w-11 rounded-xl bg-slate-100" />
            <div className="h-4 w-4 rounded bg-slate-100" />
          </div>
          <div className="mt-5 h-3.5 w-32 rounded bg-slate-100" />
          <div className="mt-2.5 h-8 w-16 rounded bg-slate-200" />
          <div className="mt-3 h-3 w-44 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ count = 4 }) {
  return (
    <div aria-busy="true" aria-label="Loading records" className="space-y-3">
      {Array.from({ length: count }, (_, index) => (
        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5" key={index}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2.5">
              <div className="h-4 w-48 rounded bg-slate-200" />
              <div className="h-3.5 w-64 rounded bg-slate-100" />
            </div>
            <div className="h-9 w-28 rounded-xl bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
