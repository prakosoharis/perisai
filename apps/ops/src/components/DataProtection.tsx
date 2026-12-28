import { brand } from '@perisai/config';
import { formatTime } from '@perisai/shared';

/** The dark "Client data protection" card on the Today page: what is protected today, and the latest log lines. */
export function DataProtection({
  hiddenClients,
  childrenRides,
  log,
}: {
  hiddenClients: number;
  childrenRides: number;
  log: { at: Date; summary: string; outcome: 'allowed' | 'blocked' }[];
}) {
  const facts = [
    `VIP routes unlock for crew only ${brand.routeUnlockHours} hours before the job starts`,
    `Client names hidden on ${hiddenClients} ${hiddenClients === 1 ? 'job' : 'jobs'} today, phone numbers masked both ways`,
    childrenRides > 0
      ? `Rides with children (${childrenRides} today): their names and school shown only to their own driver`
      : 'Rides with children: their names and school shown only to their own driver',
  ];
  return (
    <section className="card protection" aria-labelledby="protection-title">
      <h2 id="protection-title" className="card-title">
        Client data protection
      </h2>
      <ul className="facts">
        {facts.map((f) => (
          <li key={f}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <h3 className="section-label">
        Access log{' '}
        <a href="/security" className="protection-link">
          Open full log
        </a>
      </h3>
      {log.length === 0 ? (
        <p className="fine">Nothing logged yet today.</p>
      ) : (
        <ul className="log">
          {log.map((l, i) => (
            <li key={i} className={l.outcome === 'blocked' ? 'log-blocked' : undefined}>
              <time>{formatTime(l.at)}</time>
              <span>{l.summary}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
