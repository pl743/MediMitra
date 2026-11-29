import { useEffect } from 'react';
import {
  Activity,
  ArrowRight,
  CalendarDays,
  ClipboardPlus,
  FileHeart,
  FileText,
  HeartPulse,
  Lock,
  Microscope,
  Pill,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const features = [
  {
    icon: Stethoscope,
    title: 'Doctor Appointments',
    description: 'Search verified doctors by specialty, view real-time availability slots, book consultations, or join a waitlist.',
    to: '/doctors',
    label: 'Browse doctors',
  },
  {
    icon: Microscope,
    title: 'Lab Test Booking',
    description: 'Explore diagnostic tests across verified laboratories, schedule lab or home sample collection, and track status.',
    to: '/lab-tests',
    label: 'Browse lab tests',
  },
  {
    icon: FileHeart,
    title: 'Digital Medical Records',
    description: 'Access published PDF lab reports and consultation records in one organized, patient-owned workspace.',
    to: '/login',
    label: 'Sign in to view',
  },
  {
    icon: ShieldCheck,
    title: 'Secure Health Record Sharing',
    description: 'Grant time-limited, record-specific consent to doctors and revoke access anytime with full control.',
    to: '/login',
    label: 'Manage consent',
  },
  {
    icon: FileText,
    title: 'Online Prescriptions',
    description: 'Review digital prescriptions issued by your doctor after completed visits with dosage and instruction details.',
    to: '/login',
    label: 'View prescriptions',
  },
  {
    icon: Pill,
    title: 'Medicine Availability',
    description: 'Search the medicine catalog, check pharmacy stock availability, and reserve medicines for pickup.',
    to: '/medicines',
    label: 'Search medicines',
  },
  {
    icon: Activity,
    title: 'Smart Care Journey',
    description: 'Follow a chronological timeline of your appointments, lab bookings, published reports, and prescriptions.',
    to: '/login',
    label: 'Explore timeline',
  },
];

const journeySteps = [
  {
    step: '01',
    title: 'Create an account',
    description: 'Sign up as a patient or healthcare provider using secure, validated registration.',
  },
  {
    step: '02',
    title: 'Find doctors or book lab tests',
    description: 'Browse verified doctors and diagnostic laboratories to book appointments or lab tests.',
  },
  {
    step: '03',
    title: 'Manage appointments and reports',
    description: 'Track visit confirmations, sample collection progress, prescriptions, and medicine reservations.',
  },
  {
    step: '04',
    title: 'Access and share medical records securely',
    description: 'Download published reports and grant or revoke doctor access with record-specific consent.',
  },
];

const securityPillars = [
  {
    icon: UserCheck,
    title: 'Role-Based Access Control',
    description: 'Dedicated portals and server-enforced permissions separate patient, doctor, lab staff, pharmacy, and admin workflows.',
  },
  {
    icon: ShieldCheck,
    title: 'Patient-Controlled Record Consent',
    description: 'Doctors can view shared appointments or download lab reports only when granted active, record-specific patient consent.',
  },
  {
    icon: Lock,
    title: 'Secure Authentication',
    description: 'Passwords are hashed with bcrypt, sessions use HTTP-only JWT cookies with origin checks, and endpoints are rate-limited.',
  },
];

export function HomePage() {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  return (
    <>
      <section className="cs-hero-band">
        <div className="cs-hero-inner">
          <div className="cs-hero-copy">
            <p className="eyebrow cs-hero-pill">
              <span className="cs-hero-pill-dot" />
              Connected Healthcare Platform
            </p>
            <h1 className="cs-hero-title">
              Your Healthcare, <span className="cs-hero-title-accent">Connected and Simplified.</span>
            </h1>
            <p className="cs-hero-desc">
              MediMitra brings doctor appointments, diagnostic lab bookings, digital prescriptions, pharmacy availability, and consent-controlled medical records into one unified healthcare platform.
            </p>
            <div className="cs-hero-actions">
              <Link className="btn-primary btn-lg btn-block" to="/register">
                Get Started <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <a className="btn-secondary btn-lg btn-block" href="#features">
                Explore Features
              </a>
            </div>
            <div className="cs-hero-trust">
              <span className="cs-hero-trust-item">
                <ShieldCheck aria-hidden="true" className="cs-hero-trust-icon" size={17} /> Patient-controlled consent
              </span>
              <span className="cs-hero-trust-item">
                <HeartPulse aria-hidden="true" className="cs-hero-trust-icon" size={17} /> Unified care coordination
              </span>
            </div>
          </div>

          <div aria-label="Illustration of MediMitra healthcare coordination workspace" className="cs-hero-visual" role="img">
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
                    <p className="cs-hero-mini-title">Appointments</p>
                    <p className="cs-hero-mini-sub">Verified doctors &amp; slots</p>
                  </div>
                  <div className="cs-hero-mini-card">
                    <span className="cs-hero-mini-icon cs-hero-mini-icon--indigo">
                      <ClipboardPlus aria-hidden="true" size={18} />
                    </span>
                    <p className="cs-hero-mini-title">Lab Reports</p>
                    <p className="cs-hero-mini-sub">Consent-protected PDFs</p>
                  </div>
                </div>
                <div className="cs-hero-status-row">
                  <div className="cs-hero-status-icon">
                    <Activity aria-hidden="true" size={19} />
                  </div>
                  <div className="cs-hero-status-lines">
                    <p className="cs-hero-status-title">Smart Care Journey</p>
                    <p className="cs-hero-status-sub">Visits, labs &amp; prescriptions in sync</p>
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

      <section className="cs-services-section" id="features">
        <div className="cs-services-header">
          <div>
            <p className="eyebrow">Platform Capabilities</p>
            <h2 className="cs-services-heading">Everything you need for coordinated care</h2>
          </div>
          <p className="cs-services-subtitle">
            Purpose-built workflows connecting patients, doctors, laboratories, and pharmacies in one system.
          </p>
        </div>
        <div className="cs-services-grid">
          {features.map(({ icon: Icon, title, description, to, label }) => (
            <article className="cs-service-card" key={title}>
              <span className="cs-service-icon">
                <Icon aria-hidden="true" size={22} strokeWidth={1.8} />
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

      <section className="cs-how-band" id="how-it-works">
        <div className="cs-how-inner">
          <div className="cs-section-center-head">
            <p className="eyebrow">How It Works</p>
            <h2 className="cs-services-heading">A simple, structured patient journey</h2>
            <p className="cs-how-subtitle">
              From creating your account to sharing verified reports, every step stays organized and transparent.
            </p>
          </div>
          <div className="cs-how-grid">
            {journeySteps.map(({ step, title, description }) => (
              <article className="cs-how-card" key={step}>
                <span className="cs-how-step">{step}</span>
                <h3 className="cs-how-title">{title}</h3>
                <p className="cs-how-desc">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cs-trust-section" id="trust-security">
        <div className="cs-trust-header">
          <div>
            <p className="eyebrow">About Us · Trust &amp; Security</p>
            <h2 className="cs-services-heading">Built with privacy and clear access boundaries</h2>
          </div>
          <p className="cs-services-subtitle">
            MediMitra enforces strict role separation and explicit patient consent before medical records are shared.
          </p>
        </div>
        <div className="cs-services-grid">
          {securityPillars.map(({ icon: Icon, title, description }) => (
            <article className="cs-trust-card" key={title}>
              <span className="cs-privacy-icon">
                <Icon aria-hidden="true" size={21} />
              </span>
              <h3 className="cs-service-title">{title}</h3>
              <p className="cs-trust-desc">{description}</p>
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
              <h2 className="cs-privacy-heading">Ready to coordinate your healthcare in one place?</h2>
              <p className="cs-privacy-text">Create your MediMitra account or sign in to access your role-based portal.</p>
            </div>
          </div>
          <div className="cs-privacy-actions">
            <Link className="btn-secondary btn-compact" to="/login">
              Login
            </Link>
            <Link className="btn-primary btn-compact" to="/register">
              Get Started <ArrowRight aria-hidden="true" size={15} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
