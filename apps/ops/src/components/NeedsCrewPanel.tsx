import { formatDay, formatTime, t } from '@perisai/shared';
import Link from 'next/link';
import { assignAction, unassignAction } from '@/app/(dashboard)/actions';
import type { AssignPanel, MatchView } from '@/server/assign';
import type { Queue } from '@/server/dashboard';

const RESULT_TEXT: Record<string, string> = {
  assigned: 'Assigned. The job is now in their crew app.',
  removed: 'Removed. The job is waiting for crew again.',
  full: 'Someone else filled this job a moment ago.',
  started: 'This job has already started, so its crew stays.',
  busy: 'This person has just been booked for another job at that time.',
  not_assigned: 'That person was not on this job any more.',
};

function when(date: Date, now: Date): string {
  const day = formatDay(date) === formatDay(now) ? 'today' : formatDay(date);
  return `${day} ${formatTime(date)}`;
}

/** One line on why this person fits: "Mandarin, free 15:00 to 20:00, 6 km away". */
function reasonLine(m: MatchView, panel: AssignPanel): string {
  const { job } = panel;
  const parts: string[] = [];
  if (job.languagesNeeded.length) {
    parts.push(
      m.languagesMissing.length
        ? `No ${m.languagesMissing.join(' or ')}`
        : m.languagesSpoken.join(', '),
    );
  }
  if (m.preferredByClient) parts.push('preferred by the client');
  else if (job.rider === 'children' && m.knowsChildren) parts.push('already drives the children');
  if (m.freeFrom && m.freeUntil)
    parts.push(`free ${formatTime(m.freeFrom)} to ${formatTime(m.freeUntil)}`);
  else if (m.freeFrom) parts.push(`free from ${formatTime(m.freeFrom)}`);
  else if (m.freeUntil) parts.push(`free until ${formatTime(m.freeUntil)}`);
  else parts.push('free all day');
  parts.push(`${Math.round(m.distanceKm)} km away`);
  if (job.dressCode && m.points.dressCode === 0) parts.push(`no ${job.dressCode.toLowerCase()}`);
  const line = parts.join(', ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function tags(panel: AssignPanel): string[] {
  const { job } = panel;
  return [
    ...job.languagesNeeded,
    ...(job.dressCode ? [job.dressCode] : []),
    ...(job.rider === 'someone_else' ? ['Name sign at pickup'] : []),
    ...(job.rider === 'children' ? ['Children, same crew'] : []),
    ...(job.femaleOfficerRequested ? ['Female officer'] : []),
    ...(job.crewNeeded > 1 ? [`${job.crewNeeded} crew`] : []),
    ...(panel.seriesOpen > 0 ? [`Repeat, ${panel.seriesOpen + 1} trips open`] : []),
  ];
}

const tone = (score: number) =>
  score >= 85 ? 'match-high' : score >= 70 ? 'match-mid' : 'match-low';

export function NeedsCrewPanel({
  panel,
  queue,
  result,
  now,
}: {
  panel: AssignPanel | null;
  queue: Queue;
  result?: string;
  now: Date;
}) {
  if (!panel) {
    return (
      <section className="card" aria-labelledby="needs-title">
        <h2 id="needs-title" className="card-title">
          Needs crew
        </h2>
        <p className="empty">All jobs have their crew.</p>
      </section>
    );
  }
  const { job } = panel;
  const seatsLeft = job.crewNeeded - panel.assigned.length;
  const route =
    panel.routeAreas.length > 1
      ? `${panel.routeAreas[0]} to ${panel.routeAreas.at(-1)}`
      : panel.routeAreas[0];
  const top = panel.matches.slice(0, 3);

  return (
    <section className="card needs" aria-labelledby="needs-title">
      <div className="card-head">
        <h2 id="needs-title" className="card-title">
          Needs crew
        </h2>
        <span className="muted small">{job.code}</span>
      </div>

      {queue.length > 1 ? (
        <nav className="queue" aria-label="Jobs waiting for crew">
          {queue.map((q) => (
            <Link
              key={q.code}
              href={`/?assign=${q.code}`}
              className="queue-item"
              aria-current={q.code === job.code ? 'true' : undefined}
              scroll={false}
            >
              {q.code} · {when(q.startsAt, now)}
              {now.getTime() - q.bookedAt.getTime() < 15 * 60_000 ? (
                <span className="badge-new">New</span>
              ) : null}
            </Link>
          ))}
        </nav>
      ) : null}

      <div className="needs-job">
        <div className="job-title">
          {t(`services.${job.service}`)}, {t(`modes.${job.mode}`).toLowerCase()},{' '}
          {when(job.startsAt, now)}
        </div>
        <div className="job-sub">{job.note ?? route}</div>
        <div className="job-sub">{job.accountNote ?? job.clientLabel}</div>
        <div className="tags">
          {tags(panel).map((tag) => (
            <span key={tag} className="tag">
              {tag}
            </span>
          ))}
        </div>
      </div>

      {result && RESULT_TEXT[result] ? (
        <p
          className={result === 'assigned' || result === 'removed' ? 'flash' : 'flash flash-warn'}
          role="status"
        >
          {RESULT_TEXT[result]}
        </p>
      ) : result ? (
        <p className="flash flash-warn" role="status">
          This person cannot take the job any more ({result.replace(/_/g, ' ')}).
        </p>
      ) : null}

      {panel.assigned.length > 0 ? (
        <ul className="assigned">
          {panel.assigned.map((c) => (
            <li key={c.id}>
              <span className="avatar avatar-sm">{c.initials}</span>
              <span className="grow">
                <strong>{c.displayName}</strong> <span className="muted">assigned</span>
              </span>
              <form action={unassignAction}>
                <input type="hidden" name="job" value={job.code} />
                <input type="hidden" name="crew" value={c.id} />
                <button type="submit" className="btn-outline">
                  Undo
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : null}

      {seatsLeft > 0 ? (
        <>
          <h3 className="section-label">
            Best matches
            {job.crewNeeded > 1 ? `, ${seatsLeft} of ${job.crewNeeded} still needed` : ''}
          </h3>
          {top.length === 0 ? (
            <p className="empty">Nobody on the roster can take this job right now.</p>
          ) : (
            <ul className="matches">
              {top.map((m) => (
                <li key={m.id}>
                  <span className="avatar avatar-sm">{m.initials}</span>
                  <span className="grow">
                    <span className="match-name">
                      <strong>{m.displayName}</strong>{' '}
                      <span className={tone(m.score)}>{m.score}% match</span>
                    </span>
                    <span className="job-sub">{reasonLine(m, panel)}</span>
                  </span>
                  <form action={assignAction}>
                    <input type="hidden" name="job" value={job.code} />
                    <input type="hidden" name="crew" value={m.id} />
                    <button type="submit" className="btn-dark">
                      Assign
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}

      <p className="fine">
        Matched on language, dress code, distance and rest hours since last shift. {panel.checked}{' '}
        crew checked, {panel.excluded.length} not eligible (busy, off duty, resting or not cleared).
      </p>
    </section>
  );
}
