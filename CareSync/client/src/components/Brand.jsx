import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Brand({ footer = false }) {
  return (
    <Link
      className={`focus-ring cs-brand${footer ? ' cs-brand--footer' : ''}`}
      to="/"
      aria-label="MediMitra home"
    >
      <span className="cs-brand-mark">
        <Activity aria-hidden="true" size={19} strokeWidth={2.2} />
      </span>
      <span className="cs-brand-name">
        Medi<span className={footer ? 'cs-brand-accent--footer' : 'cs-brand-accent'}>Mitra</span>
      </span>
    </Link>
  );
}
