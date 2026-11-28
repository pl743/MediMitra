import { AlertCircle, LoaderCircle, SearchX } from 'lucide-react';

export function LoadingState({ label = 'Loading results' }) {
  return (
    <div className="cs-loading-box" role="status">
      <LoaderCircle aria-hidden="true" className="cs-spin cs-loading-icon" size={27} />
      <p className="cs-loading-label">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="cs-error-box" role="alert">
      <AlertCircle aria-hidden="true" className="cs-error-icon" size={25} />
      <h2 className="cs-error-title">We couldn’t load this right now</h2>
      <p className="cs-error-message">{message}</p>
      {onRetry && (
        <button className="btn-secondary cs-error-retry" onClick={onRetry} type="button">
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, message }) {
  return (
    <div className="cs-empty-box">
      <span className="cs-empty-icon-wrap">
        <SearchX aria-hidden="true" size={21} />
      </span>
      <h2 className="cs-empty-title">{title}</h2>
      <p className="cs-empty-message">{message}</p>
    </div>
  );
}

export function SkeletonCards({ count = 6 }) {
  return (
    <div aria-busy="true" aria-label="Loading statistics" className="cs-skeleton-grid">
      {Array.from({ length: count }, (_, index) => (
        <div className="cs-pulse cs-skeleton-card" key={index}>
          <div className="cs-skeleton-card-top">
            <div className="cs-skeleton-square" />
            <div className="cs-skeleton-dot" />
          </div>
          <div className="cs-skeleton-line-md" />
          <div className="cs-skeleton-stat" />
          <div className="cs-skeleton-line-lg" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ count = 4 }) {
  return (
    <div aria-busy="true" aria-label="Loading records" className="cs-skeleton-list">
      {Array.from({ length: count }, (_, index) => (
        <div className="cs-pulse cs-skeleton-card" key={index}>
          <div className="cs-skeleton-list-row">
            <div className="cs-skeleton-row-lines">
              <div className="cs-skeleton-title-bar" />
              <div className="cs-skeleton-sub-bar" />
            </div>
            <div className="cs-skeleton-action-bar" />
          </div>
        </div>
      ))}
    </div>
  );
}
