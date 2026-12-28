import { brand } from '@perisai/config';
import { formatDay, formatTime } from '@perisai/shared';
import Link from 'next/link';
import {
  ACCESS_ACTIONS,
  ACTION_LABELS,
  auditQueryString,
  auditToday,
  parseAuditFilters,
  PERIODS,
  queryAccessLog,
} from '@/server/audit';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';

export const dynamic = 'force-dynamic';

/** Who can see what: the rules the API enforces, written for a business reader. */
const RULES: { what: string; client: string; crew: string; ops: string }[] = [
  { what: 'Jobs', client: 'Their own bookings', crew: 'Only jobs assigned to them', ops: 'All jobs' },
  {
    what: 'Full route and addresses',
    client: 'Their own',
    crew: `Pickup area only, until ${brand.routeUnlockHours} hours before the start`,
    ops: 'All, every view logged',
  },
  {
    what: "Children's names and school",
    client: 'Their own',
    crew: 'Only the assigned crew member',
    ops: 'Hidden until opened, every view logged',
  },
  { what: 'Client name on sensitive jobs', client: 'Their own', crew: 'A code such as VIP-07', ops: 'Hidden until revealed, logged' },
  { what: 'Phone numbers', client: 'Masked', crew: 'Masked; calls go through the app', ops: 'Masked' },
  { what: 'Handover and return photos', client: 'Their own car', crew: 'Their own jobs', ops: 'All' },
  { what: 'Invoices', client: 'Their own, every download logged', crew: 'None', ops: 'All, every download logged' },
  { what: 'Trip ratings', client: 'The rating they gave', crew: 'None, never on profiles', ops: 'All (internal)' },
  { what: 'Access log', client: 'None', crew: 'None', ops: 'Read and export, every export logged' },
];

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireOps();
  const db = getDb();
  const filters = parseAuditFilters(await searchParams);
  const now = new Date();
  const [rows, today] = await Promise.all([queryAccessLog(db, filters, now), auditToday(db, now)]);
  const qs = auditQueryString(filters);

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Security and audit</h1>
          <p className="page-sub">
            Access rules are enforced by the server, not only in the apps. Every sensitive view, download, export and
            blocked attempt is written to the access log, which cannot be edited.
          </p>
        </div>
      </header>

      <section className="kpis" aria-label="Today">
        <div className="kpi">
          <div className="kpi-label">Blocked today</div>
          <div className={`kpi-value ${today.blocked ? 'kpi-warn' : 'kpi-good'}`}>{today.blocked}</div>
          <div className="kpi-sub">
            <Link href="/security?outcome=blocked&period=today">Show blocked attempts</Link>
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Addresses viewed</div>
          <div className="kpi-value">{today.addressViews}</div>
          <div className="kpi-sub">Today, by crew and ops</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Invoice downloads</div>
          <div className="kpi-value">{today.downloads}</div>
          <div className="kpi-sub">Today</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Exports</div>
          <div className="kpi-value">{today.exports}</div>
          <div className="kpi-sub">Today</div>
        </div>
      </section>

      <section className="card" aria-labelledby="log-title">
        <div className="card-head">
          <h2 id="log-title" className="card-title">
            Access log
          </h2>
          <a className="btn-outline" href={`/api/v1/audit/export${qs}`}>
            Export CSV
          </a>
        </div>
        <form className="audit-filters" method="get" role="search" aria-label="Filter the access log">
          <label>
            <span>Event</span>
            <select name="action" defaultValue={filters.action}>
              <option value="all">All events</option>
              {ACCESS_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {ACTION_LABELS[a]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Outcome</span>
            <select name="outcome" defaultValue={filters.outcome}>
              <option value="all">Allowed and blocked</option>
              <option value="allowed">Allowed</option>
              <option value="blocked">Blocked</option>
            </select>
          </label>
          <label>
            <span>Period</span>
            <select name="period" defaultValue={filters.period}>
              {PERIODS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grow">
            <span>Search</span>
            <input type="search" name="q" defaultValue={filters.q} placeholder="Job code, invoice or name" maxLength={40} />
          </label>
          <button type="submit" className="btn-dark">
            Apply
          </button>
          {qs ? (
            <Link href="/security" className="filter">
              Clear
            </Link>
          ) : null}
        </form>
        {rows.length === 0 ? (
          <p className="empty">Nothing logged for these filters.</p>
        ) : (
          <div className="table-wrap">
            <table className="jobs">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Who</th>
                  <th scope="col">Event</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="nowrap">
                      {formatDay(r.at)}
                      <div className="job-sub">{formatTime(r.at)}</div>
                    </td>
                    <td className="nowrap">{r.actorLabel}</td>
                    <td className="nowrap">
                      <span className={`chip ${r.outcome === 'blocked' ? 'chip-red' : 'chip-grey'}`}>
                        {ACTION_LABELS[r.action]}
                      </span>
                    </td>
                    <td>{r.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="fine">
          {rows.length === 200 ? 'Showing the latest 200 lines; export for the full list. ' : ''}
          Times in {brand.city} time.
        </p>
      </section>

      <section className="card" aria-labelledby="rules-title">
        <h2 id="rules-title" className="card-title">
          Who can see what
        </h2>
        <div className="table-wrap">
          <table className="jobs">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Client</th>
                <th scope="col">Crew</th>
                <th scope="col">Ops</th>
              </tr>
            </thead>
            <tbody>
              {RULES.map((r) => (
                <tr key={r.what}>
                  <td className="job-title">{r.what}</td>
                  <td>{r.client}</td>
                  <td>{r.crew}</td>
                  <td>{r.ops}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fine">
          Malaysia&apos;s PDPA applies in production. This demo holds sample data only.
        </p>
      </section>
    </>
  );
}
