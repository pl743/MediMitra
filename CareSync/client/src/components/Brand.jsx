import { Activity } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

export function Brand({ footer = false }) {
  const location = useLocation();
  const navigate = useNavigate();

  function handleClick(e) {
    // Agar already home page pe ho (hash ke saath bhi)
    if (location.pathname === '/' || location.pathname === '/home') {
      e.preventDefault();

      // Hash hatao + top pe smooth scroll
      if (location.hash) {
        navigate('/', { replace: true });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    // warna normal Link behavior chalega
  }

  return (
    <Link
      className={`focus-ring cs-brand${footer ? ' cs-brand--footer' : ''}`}
      to="/"
      aria-label="MediMitra home"
      onClick={handleClick}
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