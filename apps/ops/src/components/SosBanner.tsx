import { formatTime, t, type ServiceKey } from '@perisai/shared';
import Link from 'next/link';
import { acknowledgeSosAction, resolveSosAction } from '@/app/(dashboard)/actions';
import type { OpenSos } from '@/server/sos';
import { SosAlarm } from './SosAlarm';

/** The red SOS banner at the top of every dashboard page; amber once acknowledged, with the backup team. */
export function SosBanner({ alerts }: { alerts: OpenSos[] }) {
  if (alerts.length === 0) return null;
  return (
    <div className="sos-stack" role="alert" aria-live="assertive">
      <SosAlarm ids={alerts.filter((a) => a.state === 'sent').map((a) => a.id)} />
      {alerts.map((a) => {
        const kind = a.raisedRole === 'client' ? 'Emergency' : 'SOS';
        const job = a.jobCode
          ? `, ${a.service ? t(`services.${a.service as ServiceKey}`) : ''} ${a.jobCode}`
          : '';
        const eta = a.backup.length ? Math.max(...a.backup.map((b) => b.etaMinutes)) : null;
        return a.state === 'sent' ? (
          <section key={a.id} className="sos-banner">
            <span className="sos-dot">SOS</span>
            <div className="sos-text">
              <strong>
                {kind} from {a.who}
                {job}
              </strong>
              <span>
                {a.place ? `${a.place}, ` : ''}
                {formatTime(a.raisedAt)}. Live location is being shared with ops.
              </span>
            </div>
            <div className="sos-actions">
              <Link className="btn-outline" href={`/?focus=${a.whoId}#map`}>
                Open live location
              </Link>
              <span
                className="btn-outline sos-call"
                title="Calls go through Perisai; the number stays masked."
              >
                Call {a.phoneMasked ?? ''}
              </span>
              <form action={acknowledgeSosAction}>
                <input type="hidden" name="id" value={a.id} />
                <button type="submit" className="btn-sos">
                  Acknowledge and send backup
                </button>
              </form>
            </div>
          </section>
        ) : (
          <section key={a.id} className="sos-banner sos-acked">
            <span className="sos-dot sos-dot-acked">✓</span>
            <div className="sos-text">
              <strong>
                {kind} acknowledged by {a.acknowledgedBy ?? 'ops'} at{' '}
                {a.acknowledgedAt ? formatTime(a.acknowledgedAt) : ''}
              </strong>
              <span>
                {eta
                  ? `Backup team of ${a.backup.length} (${a.backup.map((b) => b.name).join(', ')}) is ${eta} min away from ${a.who.replace(/\.$/, '')}.`
                  : `No free crew nearby; call ${a.who} now.`}
              </span>
            </div>
            <div className="sos-actions">
              <Link className="btn-outline" href={`/?focus=${a.whoId}#map`}>
                Open live location
              </Link>
              <form action={resolveSosAction}>
                <input type="hidden" name="id" value={a.id} />
                <button type="submit" className="btn-dark">
                  Resolve
                </button>
              </form>
            </div>
          </section>
        );
      })}
    </div>
  );
}
