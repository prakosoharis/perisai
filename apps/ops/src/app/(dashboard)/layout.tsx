import { initials } from '@perisai/shared';
import { AutoRefresh } from '@/components/AutoRefresh';
import { Sidebar } from '@/components/Sidebar';
import { SosBanner } from '@/components/SosBanner';
import { getDb } from '@/server/db';
import { openSosAlerts } from '@/server/sos';
import { requireOps } from '@/server/dashboard-session';
import { signOut } from '../login/actions';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireOps();
  const alerts = await openSosAlerts(getDb());
  return (
    <div className="shell">
      <Sidebar name={viewer.displayName} initials={initials(viewer.displayName)} signOut={signOut} />
      <main className="main">
        <AutoRefresh seconds={5} />
        <SosBanner alerts={alerts} />
        {children}
      </main>
    </div>
  );
}
