import { initials } from '@perisai/shared';
import { Sidebar } from '@/components/Sidebar';
import { requireOps } from '@/server/dashboard-session';
import { signOut } from '../login/actions';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireOps();
  return (
    <div className="shell">
      <Sidebar name={viewer.displayName} initials={initials(viewer.displayName)} signOut={signOut} />
      <main className="main">{children}</main>
    </div>
  );
}
