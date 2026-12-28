import { formatMoney, t } from '@perisai/shared';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';
import { reportDays } from '@/server/directory';

export const dynamic = 'force-dynamic';

const W = 720;
const H = 220;
const PAD = { top: 12, right: 8, bottom: 28, left: 76 };

/** A round number just above `max`, so the top gridline has a tidy label. */
function niceMax(max: number): number {
  if (max <= 0) return 100_00;
  const step = 10 ** Math.floor(Math.log10(max));
  return Math.ceil(max / step) * step;
}

function RevenueChart({ days }: { days: Awaited<ReturnType<typeof reportDays>>['days'] }) {
  const top = niceMax(Math.max(...days.map((d) => d.revenue)));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / days.length;
  const barW = Math.min(28, slot - 6);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const grid = [0, 0.5, 1].map((f) => f * top);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="report-chart"
      role="img"
      aria-label={`Revenue per day for the last ${days.length} days. The table below has the numbers.`}
    >
      {grid.map((g) => (
        <g key={g}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(g)} y2={y(g)} className="report-grid" />
          <text x={PAD.left - 8} y={y(g) + 4} textAnchor="end" className="report-axis">
            {formatMoney(g, { whole: true })}
          </text>
        </g>
      ))}
      {days.map((d, i) => {
        const x = PAD.left + i * slot + (slot - barW) / 2;
        const h = Math.max(0, y(0) - y(d.revenue));
        const r = Math.min(4, h / 2);
        // Bar with 4 px rounded top corners, square on the baseline.
        const path = h
          ? `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barW - r} Q${x + barW},${y(0) - h} ${x + barW},${y(0) - h + r} V${y(0)} Z`
          : '';
        const last = i === days.length - 1;
        return (
          <g key={d.key} className="report-bar">
            <title>{`${d.label}: ${formatMoney(d.revenue, { whole: true })}, ${d.jobs} ${d.jobs === 1 ? 'job' : 'jobs'}`}</title>
            {/* A hit target the full height of the slot, larger than the bar. */}
            <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} fill="transparent" />
            {path ? <path d={path} className={last ? 'report-mark report-mark-today' : 'report-mark'} /> : null}
            {i % 2 === (days.length - 1) % 2 ? (
              <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="report-axis">
                {last ? 'Today' : d.label.split(' ').slice(1).join(' ')}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export default async function ReportsPage() {
  await requireOps();
  const report = await reportDays(getDb());
  const { totals } = report;

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Reports</h1>
          <p className="page-sub">The last 14 days, from the job prices. Sample data at sample rates.</p>
        </div>
      </header>

      <section className="kpis" aria-label="Last 14 days">
        <div className="kpi">
          <div className="kpi-label">Jobs</div>
          <div className="kpi-value">{totals.jobs}</div>
          <div className="kpi-sub">Not counting cancelled</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Revenue</div>
          <div className="kpi-value">{formatMoney(totals.revenue, { whole: true })}</div>
          <div className="kpi-sub">From job prices</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Invoiced</div>
          <div className="kpi-value">{formatMoney(totals.invoiced, { whole: true })}</div>
          <div className="kpi-sub">Completed jobs, with overtime and expenses</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Paid</div>
          <div className="kpi-value">{formatMoney(totals.paid, { whole: true })}</div>
          <div className="kpi-sub">FPX (demo)</div>
        </div>
      </section>

      <section className="card" aria-labelledby="revenue-title">
        <h2 id="revenue-title" className="card-title">
          Revenue per day
        </h2>
        <RevenueChart days={report.days} />
        <details className="report-table">
          <summary>Show as a table</summary>
          <div className="table-wrap">
            <table className="jobs">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Jobs</th>
                  <th scope="col">Completed</th>
                  <th scope="col">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {report.days.map((d) => (
                  <tr key={d.key}>
                    <td>{d.label}</td>
                    <td>{d.jobs}</td>
                    <td>{d.completed}</td>
                    <td>{formatMoney(d.revenue, { whole: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section className="card" aria-labelledby="services-title">
        <h2 id="services-title" className="card-title">
          By service
        </h2>
        <div className="table-wrap">
          <table className="jobs">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Jobs</th>
                <th scope="col">Revenue</th>
                <th scope="col">Share</th>
              </tr>
            </thead>
            <tbody>
              {report.services.map((s) => (
                <tr key={s.service}>
                  <td className="job-title">{t(`services.${s.service}`)}</td>
                  <td>{s.jobs}</td>
                  <td>{formatMoney(s.revenue, { whole: true })}</td>
                  <td>{totals.revenue ? `${Math.round((s.revenue / totals.revenue) * 100)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
