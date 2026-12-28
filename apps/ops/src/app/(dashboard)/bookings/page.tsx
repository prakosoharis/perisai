import { formatDay, formatMoney, formatTime, klDateTime, t } from '@perisai/shared';
import Link from 'next/link';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';
import { bookingsForOps } from '@/server/directory';

export const dynamic = 'force-dynamic';

const STATUS = {
  requested: { label: 'Needs crew', tone: 'chip-amber' },
  confirmed: { label: 'Confirmed', tone: 'chip-green' },
  cancelled: { label: 'Cancelled', tone: 'chip-grey' },
} as const;

const RIDER = { me: 'Client rides', someone_else: 'Guest', children: 'Children' } as const;

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'requested', label: 'Needs crew' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'repeat', label: 'Repeat plans' },
] as const;

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  await requireOps();
  const { filter = 'all' } = await searchParams;
  const all = await bookingsForOps(getDb());
  const shown = all.filter((b) =>
    filter === 'requested' || filter === 'confirmed' ? b.status === filter : filter === 'repeat' ? b.mode === 'repeat' : true,
  );

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Bookings</h1>
          <p className="page-sub">Every request from the client app. A repeat plan holds one job per trip.</p>
        </div>
      </header>

      <section className="card" aria-labelledby="bookings-title">
        <div className="card-head">
          <h2 id="bookings-title" className="card-title">
            {shown.length} {shown.length === 1 ? 'booking' : 'bookings'}
          </h2>
          <nav className="filters" aria-label="Filter bookings">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={f.key === 'all' ? '/bookings' : `/bookings?filter=${f.key}`}
                className="filter"
                aria-current={filter === f.key ? 'true' : undefined}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        </div>
        {shown.length === 0 ? (
          <p className="empty">No bookings match this filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="jobs">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Service</th>
                  <th scope="col">Client</th>
                  <th scope="col">Trips</th>
                  <th scope="col">Estimate</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => (
                  <tr key={b.id}>
                    <td className="nowrap">
                      {formatDay(b.startsAt)}
                      <div className="job-sub">
                        {b.planUntil
                          ? `Plan until ${formatDay(klDateTime(b.planUntil, '12:00'))}`
                          : `${formatTime(b.startsAt)} to ${formatTime(b.endsAt)}`}
                      </div>
                    </td>
                    <td>
                      <div className="job-title">{t(`services.${b.service}`)}</div>
                      <div className="job-sub">
                        {t(`modes.${b.mode}`)} · {RIDER[b.rider]}
                      </div>
                    </td>
                    <td>{b.hidden ? <span className="chip chip-grey">{b.client}</span> : b.client}</td>
                    <td className="nowrap">
                      {b.jobs > 1 ? `${b.done} of ${b.jobs} done` : (b.firstCode ?? '—')}
                    </td>
                    <td className="nowrap">{formatMoney(b.estimate, { whole: true })}</td>
                    <td>
                      <span className={`chip ${STATUS[b.status].tone}`}>{STATUS[b.status].label}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
