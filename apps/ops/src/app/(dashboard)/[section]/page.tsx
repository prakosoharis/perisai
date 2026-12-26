import { notFound } from 'next/navigation';
import { NAV } from '@/components/Sidebar';
import { requireOps } from '@/server/dashboard-session';

const SECTIONS = new Set(['bookings', 'crew', 'clients', 'invoices', 'reports', 'security']);

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  await requireOps();
  const { section } = await params;
  if (!SECTIONS.has(section)) notFound();
  const label = NAV.find((n) => n.href === `/${section}`)?.label ?? section;
  return (
    <>
      <header className="page-header">
        <h1 className="page-title">{label}</h1>
      </header>
      <section className="card">
        <p className="empty">This section is not built yet.</p>
      </section>
    </>
  );
}
