import {
  ArrowRight,
  CalendarDays,
  ClipboardPlus,
  HeartPulse,
  Microscope,
  Pill,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const services = [
  {
    icon: UsersRound,
    title: 'Find a doctor',
    description: 'Explore the doctor directory and narrow your search by specialty.',
    to: '/doctors',
    label: 'Browse doctors',
  },
  {
    icon: Microscope,
    title: 'Explore lab tests',
    description: 'Search the diagnostic test catalog and review available test details.',
    to: '/lab-tests',
    label: 'View lab tests',
  },
  {
    icon: Pill,
    title: 'Look up medicines',
    description: 'Search the medicine catalog by generic name or manufacturer.',
    to: '/medicines',
    label: 'Search medicines',
  },
];

export function HomePage() {
  return (
    <>
      <section className="cs-hero-band">
        <div className="cs-hero-inner">
          <div className="cs-hero-copy">
            <p className="eyebrow cs-hero-pill">
              <span className="cs-hero-pill-dot" />
              A clearer path to care
            </p>
            <h1 className="cs-hero-title">
              Healthcare works better when it works <span className="cs-hero-title-accent">together.</span>
            </h1>
            <p className="cs-hero-desc">
              CareSync brings healthcare services into one thoughtful place, helping you find care and keep the next step in view.
            </p>
            <div className="cs-hero-actions">
              <Link className="btn-primary btn-lg btn-block" to="/doctors">
                Explore care options <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <Link className="btn-secondary btn-lg btn-block" to="/register">
                Create your account
              </Link>
            </div>
            <div className="cs-hero-trust">
              <span className="cs-hero-trust-item"><ShieldCheck className="cs-hero-trust-icon" size={17} /> Private by design</span>
              <span className="cs-hero-trust-item"><HeartPulse className="cs-hero-trust-icon" size={17} /> Care centered around you</span>
            </div>
          </div>

          <div aria-label="Illustration of coordinated healthcare information" className="cs-hero-visual" role="img">
            <div className="cs-hero-ring" />
            <div className="cs-hero-blob" />
            <div className="cs-hero-frame">
              <div className="cs-hero-canvas">
                <div className="cs-hero-canvas-top">
                  <div>
                    <p className="cs-hero-canvas-label">Your care, connected</p>
                    <div aria-hidden="true" className="cs-hero-canvas-bar" />
                  </div>
                  <span className="cs-hero-canvas-heart">
                    <HeartPulse aria-hidden="true" size={22} />
                  </span>
                </div>
                <div className="cs-hero-mini-grid">
                  <div className="cs-hero-mini-card">
                    <span className="cs-hero-mini-icon">
                      <CalendarDays aria-hidden="true" size={18} />
                    </span>
                    <div aria-hidden="true" className="cs-hero-skel-dark" />
                    <div aria-hidden="true" className="cs-hero-skel-light" />
                  </div>
                  <div className="cs-hero-mini-card">
                    <span className="cs-hero-mini-icon cs-hero-mini-icon--indigo">
                      <ClipboardPlus aria-hidden="true" size={18} />
                    </span>
                    <div aria-hidden="true" className="cs-hero-skel-dark cs-hero-skel-dark--wide" />
                    <div aria-hidden="true" className="cs-hero-skel-light cs-hero-skel-light--wide" />
                  </div>
                </div>
                <div className="cs-hero-status-row">
                  <div className="cs-hero-status-icon">
                    <HeartPulse aria-hidden="true" size={19} />
                  </div>
                  <div className="cs-hero-status-lines">
                    <div aria-hidden="true" className="cs-hero-status-line-1" />
                    <div aria-hidden="true" className="cs-hero-status-line-2" />
                  </div>
                  <div aria-hidden="true" className="cs-hero-status-dot" />
                </div>
                <div aria-hidden="true" className="cs-hero-chart">
                  {[34, 52, 42, 69, 57, 82, 61, 93, 73, 100, 79, 91].map((height, index) => (
                    <span
                      className={`cs-hero-chart-bar${index === 9 ? ' cs-hero-chart-bar--peak' : ''}`}
                      key={index}
                      style={{ height: `${height * 0.42}px` }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="cs-hero-floating-tag">
              <span className="cs-hero-floating-icon">
                <ShieldCheck aria-hidden="true" size={18} />
              </span>
              <span className="cs-hero-floating-text">One connected experience</span>
            </div>
          </div>
        </div>
      </section>

      <section className="cs-services-section">
        <div className="cs-services-header">
          <div>
            <p className="eyebrow">Care, made easier to navigate</p>
            <h2 className="cs-services-heading">Start with what you need</h2>
          </div>
          <p className="cs-services-subtitle">
            Find your way through the available directories and catalogs. Listings depend on your care team’s setup.
          </p>
        </div>
        <div className="cs-services-grid">
          {services.map(({ icon: Icon, title, description, to, label }) => (
            <article className="cs-service-card" key={to}>
              <span className="cs-service-icon">
                <Icon aria-hidden="true" size={23} strokeWidth={1.8} />
              </span>
              <h3 className="cs-service-title">{title}</h3>
              <p className="cs-service-desc">{description}</p>
              <Link className="quiet-link cs-service-link" to={to}>
                {label} <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="cs-privacy-band">
        <div className="cs-privacy-inner">
          <div className="cs-privacy-copy">
            <span className="cs-privacy-icon">
              <ShieldCheck aria-hidden="true" size={21} />
            </span>
            <div>
              <h2 className="cs-privacy-heading">Your information deserves care.</h2>
              <p className="cs-privacy-text">Account access is handled through secure, cookie-based authentication.</p>
            </div>
          </div>
          <Link className="quiet-link cs-privacy-link" to="/register">
            Get started <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>
      </section>
    </>
  );
}
