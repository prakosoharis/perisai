import { formatDay, formatMoney, formatTime, klAt, t } from '@perisai/shared';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';
import { listInvoices, payrollSince } from '@/server/invoices';

export const dynamic = 'force-dynamic';

export default async function InvoicesPage() {
  await requireOps();
  const db = getDb();
  const now = new Date();
  const since = klAt(now, -30, '00:00');
  const [rows, payroll] = await Promise.all([listInvoices(db), payrollSince(db, since)]);
  const unpaid = rows.filter((r) => r.status === 'unpaid');
  const paid = rows.filter((r) => r.status === 'paid');
  const sum = (list: typeof rows) => list.reduce((s, r) => s + r.total, 0);

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Invoices and payroll</h1>
          <p className="page-sub">Invoices are issued when a job is completed. Payments are mocked FPX for the demo.</p>
        </div>
      </header>

      <section className="kpis" aria-label="Invoice totals">
        <div className="kpi">
          <div className="kpi-label">Unpaid</div>
          <div className={`kpi-value ${unpaid.length ? 'kpi-warn' : 'kpi-good'}`}>{formatMoney(sum(unpaid), { whole: true })}</div>
          <div className="kpi-sub">
            {unpaid.length} {unpaid.length === 1 ? 'invoice' : 'invoices'}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Paid</div>
          <div className="kpi-value">{formatMoney(sum(paid), { whole: true })}</div>
          <div className="kpi-sub">
            {paid.length} {paid.length === 1 ? 'invoice' : 'invoices'}, FPX (demo)
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Crew pay, 30 days</div>
          <div className="kpi-value">{formatMoney(payroll.reduce((s, p) => s + p.pay, 0), { whole: true })}</div>
          <div className="kpi-sub">
            {payroll.length} crew, completed jobs only
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="invoices-title">
        <div className="card-head">
          <h2 id="invoices-title" className="card-title">
            Invoices
          </h2>
          <span className="small muted">Every PDF download is written to the access log</span>
        </div>
        {rows.length === 0 ? (
          <p className="empty">No invoices yet. They appear when crew complete a job.</p>
        ) : (
          <div className="table-wrap">
            <table className="jobs">
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Client</th>
                  <th scope="col">Job</th>
                  <th scope="col">Issued</th>
                  <th scope="col">Total</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">PDF</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="job-title nowrap">{r.number}</td>
                    <td>{r.client}</td>
                    <td className="nowrap">{r.code}</td>
                    <td>
                      {formatDay(r.issuedAt)} {formatTime(r.issuedAt)}
                    </td>
                    <td className="nowrap">{formatMoney(r.total)}</td>
                    <td>
                      <span className={`chip ${r.status === 'paid' ? 'chip-green' : 'chip-amber'}`}>
                        {r.status === 'paid' ? 'Paid' : 'Unpaid'}
                      </span>
                      {r.paidAt ? <div className="job-sub">{`${formatDay(r.paidAt)} ${formatTime(r.paidAt)}`}</div> : null}
                    </td>
                    <td>
                      <a href={`/api/v1/invoices/${r.id}/pdf`} target="_blank" rel="noopener">
                        PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="payroll-title">
        <div className="card-head">
          <h2 id="payroll-title" className="card-title">
            Crew pay, last 30 days
          </h2>
          <span className="small muted">{t('common.sampleData')}</span>
        </div>
        {payroll.length === 0 ? (
          <p className="empty">No completed jobs in the last 30 days.</p>
        ) : (
          <div className="table-wrap">
            <table className="jobs">
              <thead>
                <tr>
                  <th scope="col">Crew</th>
                  <th scope="col">Completed jobs</th>
                  <th scope="col">Pay</th>
                </tr>
              </thead>
              <tbody>
                {payroll.map((p) => (
                  <tr key={p.name}>
                    <td className="job-title">{p.name}</td>
                    <td>{p.jobs}</td>
                    <td>{formatMoney(p.pay)}</td>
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
