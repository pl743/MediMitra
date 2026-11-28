import { Link } from 'react-router-dom';
import { AccountProfilePage } from './AccountProfilePage.jsx';

export function LabStaffProfilePage() {
  return (
    <div className="cs-stack-lg">
      <AccountProfilePage />
      <section className="cs-panel-sm">
        <h2 className="cs-card-title-navy">Laboratory profile and test catalog</h2>
        <p className="cs-page-desc">Manage details and test listings for laboratories assigned to your account.</p>
        <Link className="btn-secondary cs-mt-4" to="/lab-dashboard/catalog">Open laboratory settings</Link>
      </section>
    </div>
  );
}
