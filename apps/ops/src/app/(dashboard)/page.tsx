import { formatDay, formatMoney, formatTime, klAt, t, type JobView } from '@perisai/shared';
import Link from 'next/link';
import { DataProtection } from '@/components/DataProtection';
import { LiveMapCard } from '@/components/LiveMapCard';
import { NeedsCrewPanel } from '@/components/NeedsCrewPanel';
import { StatusChip } from '@/components/StatusChip';
import { assignPanel, needsCrewQueue } from '@/server/assign';
import { LIVE, protectionFacts, recentAccessLog, todayKpis } from '@/server/dashboard';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';
import { invoicesIssuedSince } from '@/server/invoices';
import { listJobsForViewer } from '@/server/jobs';
import { crewMap } from '@/server/live';
import { openSosAlerts } from '@/server/sos';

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

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'live', label: 'Live', test: (j: JobView) => LIVE.includes(j.status) },
  { key: 'sos', label: 'SOS', test: (j: JobView, _now: Date, sos: Set<string | null>) => sos.has(j.code) },
  { key: 'needs', label: 'Needs crew', test: (j: JobView) => j.status === 'needs_crew' },
  { key: 'upcoming', label: 'Upcoming', test: (j: JobView, now: Date) => j.status === 'scheduled' && new Date(j.startsAt) > now },
] as const;

type Search = { assign?: string; filter?: string; result?: string; focus?: string };

export default async function TodayPage({ searchParams }: { searchParams: Promise<Search> }) {
  const viewer = await requireOps();
  const params = await searchParams;
  const now = new Date();
  const db = getDb();
  const today = formatDay(now);

  const [allJobs, queue, log] = await Promise.all([listJobsForViewer(db, viewer, now), needsCrewQueue(db, now), recentAccessLog(db)]);
  // Today and tomorrow; later trips of a repeat plan show in the Needs crew queue.
  const until = klAt(now, 2, '00:00').getTime();
  const jobs = allJobs.filter((j) => new Date(j.startsAt).getTime() < until);
  const todayJobs = jobs.filter((j) => formatDay(j.startsAt) === today);
  const selected = params.assign && /^J-\d{4,}$/.test(params.assign) ? params.assign : queue[0]?.code;
  const [kpis, panel, map, sos, invoicedToday] = await Promise.all([
    todayKpis(db, todayJobs),
    selected ? assignPanel(db, selected, now) : null,
    crewMap(db, now),
    openSosAlerts(db),
    invoicesIssuedSince(db, klAt(now, 0, '00:00')),
  ]);
  const sosJobs = new Set(sos.map((a) => a.jobCode).filter(Boolean));
  const facts = protectionFacts(todayJobs);

  const filter = FILTERS.find((f) => f.key === params.filter) ?? FILTERS[0];
  const shown = jobs.filter((j) => filter.test(j, now, sosJobs));
  const next = queue[0];
  const linkFor = (key: string) => `/?${new URLSearchParams({ ...(selected ? { assign: selected } : {}), filter: key })}`;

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

      <section className="kpis" aria-label="Today in numbers">
        <div className="kpi">
          <div className="kpi-label">Active jobs</div>
          <div className="kpi-value">{kpis.activeJobs}</div>
          <div className="kpi-sub">
            {kpis.jobsToday} jobs today across {kpis.servicesToday} {kpis.servicesToday === 1 ? 'service' : 'services'}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Crew on duty</div>
          <div className="kpi-value">
            {kpis.crewOnDuty} <span className="kpi-of">of {kpis.crewTotal}</span>
          </div>
          <div className="kpi-sub">{kpis.crewAvailable} available on call</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Waiting for crew</div>
          <div className={`kpi-value ${queue.length ? 'kpi-warn' : 'kpi-good'}`}>{queue.length}</div>
          <div className="kpi-sub">
            {next
              ? `${t(`modes.${next.mode as JobView['mode']}`)} ${formatDay(next.startsAt) === today ? 'today' : formatDay(next.startsAt)} ${formatTime(next.startsAt)}`
              : 'All jobs covered'}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Revenue today</div>
          <div className="kpi-value">{formatMoney(kpis.revenueToday, { whole: true })}</div>
          <div className="kpi-sub">
            From {kpis.jobsToday} jobs, sample rates ·{' '}
            <Link href="/invoices">
              {invoicedToday} {invoicedToday === 1 ? 'invoice' : 'invoices'} issued
            </Link>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <LiveMapCard
          focusId={params.focus}
          sos={sos.map((a) => ({ id: a.whoId, lat: a.lat, lng: a.lng }))}
          crew={map.crew}
          simulating={map.simulating}
          liveJobs={jobs
            .filter((j) => LIVE.includes(j.status))
            .map((j) => ({ code: j.code, crew: j.crew.map((c) => c.displayName).join(', ') }))}
        />
        <NeedsCrewPanel panel={panel} queue={queue} result={params.result} now={now} />
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="jobs-title">
          <div className="card-head">
            <h2 id="jobs-title" className="card-title">
              Jobs today and tomorrow
            </h2>
            <nav className="filters" aria-label="Filter jobs">
              {FILTERS.map((f) => (
                <Link
                  key={f.key}
                  href={linkFor(f.key)}
                  className="filter"
                  aria-current={f.key === filter.key ? 'true' : undefined}
                  scroll={false}
                >
                  {f.label} {jobs.filter((j) => f.test(j, now, sosJobs)).length}
                </Link>
              ))}
            </nav>
          </div>
          {shown.length === 0 ? (
            <p className="empty">No jobs here.</p>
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
                  {shown.map((job) => {
                    const day = formatDay(job.startsAt);
                    return (
                      <tr key={job.id} aria-current={job.code === selected ? 'true' : undefined}>
                        <td>
                          {day === today ? null : <div className="job-sub">{day.split(' ')[0]}</div>}
                          {formatTime(job.startsAt)}
                        </td>
                        <td>
                          <div className="job-title">{t(`services.${job.service}`)}</div>
                          <div className="job-sub">{modeLine(job)}</div>
                        </td>
                        <td>{clientCell(job)}</td>
                        <td>
                          {job.crew.length ? job.crew.map((c) => c.displayName).join(', ') : null}
                          {job.status === 'needs_crew' ? (
                            <div>
                              <Link href={`/?assign=${job.code}`} scroll={false}>
                                {job.crew.length ? 'Add crew' : 'Assign'}
                              </Link>
                            </div>
                          ) : null}
                        </td>
                        <td>
                          {sosJobs.has(job.code) ? <span className="chip chip-red">SOS</span> : <StatusChip status={job.status} />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <DataProtection hiddenClients={facts.hiddenClients} childrenRides={facts.childrenRides} log={log} />
      </div>
    </>
  );
}
