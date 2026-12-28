import { formatMoney } from '@perisai/shared';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';
import { clientList } from '@/server/directory';

export const dynamic = 'force-dynamic';

export default async function ClientsPage() {
  await requireOps();
  const clients = await clientList(getDb());

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-sub">
            Phone numbers are masked here as everywhere else. Sensitive bookings show a code instead of the name to crew.
          </p>
        </div>
      </header>

      <section className="card" aria-labelledby="clients-title">
        <h2 id="clients-title" className="card-title">
          {clients.length} {clients.length === 1 ? 'client' : 'clients'}
        </h2>
        <div className="table-wrap">
          <table className="jobs">
            <thead>
              <tr>
                <th scope="col">Client</th>
                <th scope="col">Phone</th>
                <th scope="col">Bookings</th>
                <th scope="col">Upcoming trips</th>
                <th scope="col">Unpaid</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="job-title">{c.hidden ? <span className="chip chip-grey">{c.name}</span> : c.name}</div>
                    <div className="job-sub">
                      {c.hidden ? 'Name hidden. Reveal it on one of their jobs; every reveal is logged.' : c.accountNote}
                    </div>
                  </td>
                  <td className="nowrap">{c.phone ?? '—'}</td>
                  <td>{c.bookings}</td>
                  <td>{c.upcomingJobs}</td>
                  <td className="nowrap">
                    {c.unpaidCount ? (
                      <span className="chip chip-amber">
                        {formatMoney(c.unpaidTotal)} · {c.unpaidCount} {c.unpaidCount === 1 ? 'invoice' : 'invoices'}
                      </span>
                    ) : (
                      <span className="muted">None</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
