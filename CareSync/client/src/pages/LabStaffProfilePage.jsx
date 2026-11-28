import { Link } from 'react-router-dom';
import { AccountProfilePage } from './AccountProfilePage.jsx';

export function LabStaffProfilePage() {
  return (
    <div className="space-y-5">
      <AccountProfilePage />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-[#102a43]">Laboratory profile and test catalog</h2>
        <p className="mt-1 text-sm text-slate-600">Manage details and test listings for laboratories assigned to your account.</p>
        <Link className="btn-secondary mt-4" to="/lab-dashboard/catalog">Open laboratory settings</Link>
      </section>
    </div>
  );
}
