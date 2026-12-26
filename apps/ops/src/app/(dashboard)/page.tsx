import { formatDay, formatTime, t, type JobView } from '@perisai/shared';
import { StatusChip } from '@/components/StatusChip';
import { getDb } from '@/server/db';
import { requireOps } from '@/server/dashboard-session';
import { listJobsForViewer } from '@/server/jobs';

export const dynamic = 'force-dynamic';

function clientCell(job: JobView): string {
  if (job.clientHidden) return `${job.clientLabel}, name hidden`;
  if (job.childrenCount > 0) return `${job.clientLabel}, ${job.childrenCount} children`;
  if (job.passenger) return `${job.clientLabel}, guest`;
  return job.clientLabel;
}

function modeLine(job: JobView): string {
  const mode = t(`modes.${job.mode}`).toLowerCase();
  return `${job.code}, ${job.mode === 'repeat' ? `${mode}, weekdays` : mode}`;
}

export default async function TodayPage() {
  const viewer = await requireOps();
  const now = new Date();
  const jobs = await listJobsForViewer(getDb(), viewer, now);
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

      <section className="card" aria-labelledby="jobs-title">
        <h2 id="jobs-title" className="card-title">
          All jobs
        </h2>
        {jobs.length === 0 ? (
          <p className="empty">No jobs from today onwards.</p>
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
