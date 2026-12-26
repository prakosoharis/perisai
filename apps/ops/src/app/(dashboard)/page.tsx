import { formatDay, formatMoney, formatRange, formatTime, klAt, t, type JobView } from '@perisai/shared';
import { AutoRefresh } from '@/components/AutoRefresh';
import { StatusChip } from '@/components/StatusChip';
import { listRequestedBookings } from '@/server/bookings';
import { getDb } from '@/server/db';
import { requireOps } from '@/server/dashboard-session';
import { listJobsForViewer } from '@/server/jobs';

export const dynamic = 'force-dynamic';

function clientCell(job: JobView): string {
  if (job.clientHidden) return `${job.clientLabel}, name hidden`;
  if (job.childrenCount > 0) return `${job.clientLabel}, ${job.childrenCount} ${job.childrenCount === 1 ? 'child' : 'children'}`;
  if (job.passenger) return `${job.clientLabel}, guest`;
  return job.clientLabel;
}

function modeLine(job: JobView): string {
  const mode = t(`modes.${job.mode}`).toLowerCase();
  return `${job.code}, ${job.mode === 'repeat' ? `${mode}, weekdays` : mode}`;
}

function minutesAgo(date: Date, now: Date): string {
  const m = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  return `${formatDay(date)}, ${formatTime(date)}`;
}

export default async function TodayPage() {
  const viewer = await requireOps();
  const now = new Date();
  const db = getDb();
  const [allJobs, requests] = await Promise.all([listJobsForViewer(db, viewer, now), listRequestedBookings(db, now)]);
  // Today and tomorrow only; a repeat plan's later trips stay in New requests until the Bookings view (milestone 3).
  const until = klAt(now, 2, '00:00').getTime();
  const jobs = allJobs.filter((j) => new Date(j.startsAt).getTime() < until);
  const today = formatDay(now);

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Today</h1>
          <p className="page-sub">
            {today}, {formatTime(now)}, Kuala Lumpur
          </p>
        </div>
      </header>
      <AutoRefresh seconds={5} />

      {requests.length > 0 ? (
        <section className="card card-attention" aria-labelledby="requests-title">
          <h2 id="requests-title" className="card-title">
            New requests <span className="chip chip-amber">{requests.length}</span>
          </h2>
          <div className="table-wrap">
            <table className="jobs">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Booking</th>
                  <th scope="col">Client</th>
                  <th scope="col">Pickup area</th>
                  <th scope="col">Estimate</th>
                  <th scope="col">Requested</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.mode === 'repeat' ? `From ${formatDay(r.startsAt)}` : formatRange(r.startsAt, r.endsAt)}
                    </td>
                    <td>
                      <div className="job-title">{t(`services.${r.service}`)}</div>
                      <div className="job-sub">
                        {r.firstCode}, {t(`modes.${r.mode}`).toLowerCase()}
                        {r.jobCount > 1 ? `, ${r.jobCount} trips` : ''}
                        {r.rider !== 'me' ? `, ${t(`riders.${r.rider}`).toLowerCase()}` : ''}
                      </div>
                    </td>
                    <td>{r.client}</td>
                    <td>{r.pickupArea}</td>
                    <td>{formatMoney(r.estimate, { whole: true })}</td>
                    <td className="muted">{minutesAgo(r.createdAt, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="card" aria-labelledby="jobs-title">
        <h2 id="jobs-title" className="card-title">
          Today and tomorrow
        </h2>
        {jobs.length === 0 ? (
          <p className="empty">No jobs today or tomorrow.</p>
        ) : (
          <div className="table-wrap">
            <table className="jobs">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Job</th>
                  <th scope="col">Client</th>
                  <th scope="col">Crew</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => {
                  const day = formatDay(job.startsAt);
                  return (
                    <tr key={job.id}>
                      <td>
                        {day === today ? null : <div className="job-sub">{day.split(' ')[0]}</div>}
                        {formatTime(job.startsAt)}
                      </td>
                      <td>
                        <div className="job-title">{t(`services.${job.service}`)}</div>
                        <div className="job-sub">{modeLine(job)}</div>
                      </td>
                      <td>{clientCell(job)}</td>
                      <td>{job.crew.length ? job.crew.map((c) => c.displayName).join(', ') : 'Not assigned'}</td>
                      <td>
                        <StatusChip status={job.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
