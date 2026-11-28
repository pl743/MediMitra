import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="cs-not-found">
      <p className="eyebrow">404 · Page not found</p>
      <h1 className="cs-not-found-title">This page isn’t here</h1>
      <p className="cs-not-found-copy">The address may have changed, or the page may not exist.</p>
      <Link className="btn-primary cs-not-found-btn" to="/">
        <ArrowLeft aria-hidden="true" size={16} /> Back to home
      </Link>
    </div>
  );
}
