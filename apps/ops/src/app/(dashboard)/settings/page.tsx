import { brand, type ServiceRates } from '@perisai/config';
import { schema, DEMO_EMAIL_DOMAIN } from '@perisai/db';
import { formatMoney, t, type ServiceKey } from '@perisai/shared';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/server/db';
import { ResetDemoButton } from '@/components/ResetDemoButton';
import { requireOps } from '@/server/dashboard-session';
import { resetDemoAction } from '../actions';

export const dynamic = 'force-dynamic';
// Reset demo reseeds the database from this page's server action.
export const maxDuration = 120;

const RESET_MESSAGES: Record<string, { text: string; warn?: boolean }> = {
  done: { text: 'The demo is back to the sample data. Phones that were signed in stay signed in.' },
  not_configured: { text: 'Reset is not set up: DEMO_PASSWORD is missing on the server.', warn: true },
  forbidden: { text: 'Only ops can reset the demo.', warn: true },
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  await requireOps();
  const { reset } = await searchParams;
  const resetMessage = reset ? RESET_MESSAGES[reset] : undefined;
  const db = getDb();
  const [ratesRow] = await db.select().from(schema.settings).where(eq(schema.settings.key, 'rates'));
  const rates = (ratesRow?.value ?? brand.rates) as Record<ServiceKey, ServiceRates>;
  const accounts = await db
    .select({ email: schema.users.email, role: schema.users.role, name: schema.users.displayName })
    .from(schema.users)
    .orderBy(asc(schema.users.role), asc(schema.users.displayName));
  const demoAccounts = accounts.filter((a) => a.email.endsWith(`@${DEMO_EMAIL_DOMAIN}`));

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Brand, rates and demo data</p>
        </div>
      </header>

      <div className="notice" role="note">
        <span aria-hidden="true">●</span>
        <div>
          <strong>{t('common.sampleData')}</strong>
          Every person, job, price and number in this system is sample data for the demo. Do not enter real client
          details until there is a production security review.
        </div>
      </div>

      {resetMessage ? (
        <div className={`flash ${resetMessage.warn ? 'flash-warn' : ''}`} role="status">
          {resetMessage.text}
        </div>
      ) : null}

      <section className="card danger-zone" aria-labelledby="reset-title">
        <div className="card-head">
          <div>
            <h2 id="reset-title" className="card-title">
              Reset demo
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Restores every booking, job, invoice, SOS alert, live position and access log line to the sample data, so
              the demo can be run again. Demo accounts and signed-in phones are kept.
            </p>
          </div>
          <ResetDemoButton action={resetDemoAction} />
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Brand</h2>
        <dl className="kv">
          <dt>Company name</dt>
          <dd>{brand.companyName}</dd>
          <dt>Licence line</dt>
          <dd>{brand.licenceText}</dd>
          <dt>Currency</dt>
          <dd>
            {brand.currency.code} ({brand.currency.symbol})
          </dd>
          <dt>Time zone</dt>
          <dd>{brand.timeZone}</dd>
          <dt>Route unlock for crew</dt>
          <dd>{brand.routeUnlockHours} hours before the job starts</dd>
        </dl>
      </section>

      <section className="card">
        <h2 className="card-title">Rates (sample)</h2>
        <div className="table-wrap">
          <table className="jobs">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Per hour</th>
                <th scope="col">Minimum</th>
                <th scope="col">Overtime per hour</th>
                <th scope="col">Single trip</th>
                <th scope="col">Repeat, per day</th>
                <th scope="col">Crew pay per hour</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(rates) as ServiceKey[]).map((key) => {
                const r = rates[key];
                return (
                  <tr key={key}>
                    <td className="job-title">{t(`services.${key}`)}</td>
                    <td>{formatMoney(r.hourly)}</td>
                    <td>{r.minimumHours} h</td>
                    <td>{formatMoney(r.overtimeHourly)}</td>
                    <td>{formatMoney(r.singleTrip)}</td>
                    <td>{formatMoney(r.repeatPerDay)}</td>
                    <td>{formatMoney(r.crewHourly)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Demo accounts</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          All demo accounts share the password set in the <code>DEMO_PASSWORD</code> environment variable.
        </p>
        <div className="table-wrap">
          <table className="jobs">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Email</th>
              </tr>
            </thead>
            <tbody>
              {demoAccounts.map((a) => (
                <tr key={a.email}>
                  <td>{a.name}</td>
                  <td>{a.role}</td>
                  <td>{a.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
