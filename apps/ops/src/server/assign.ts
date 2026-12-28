import 'server-only';
import { schema, type Db } from '@perisai/db';
import {
  exclusionFor,
  rankCrew,
  type CrewJob,
  type ExclusionReason,
  type Match,
  type MatchCrew,
  type MatchJob,
  type Viewer,
} from '@perisai/rules';
import { formatDay, formatTime, initials, t, type JobStatus, type RiderKey, type ServiceKey } from '@perisai/shared';
import { and, asc, eq, gt, gte, inArray, lt, ne, sql } from 'drizzle-orm';
import { readRates } from './bookings';
import { notify } from './notify';

const { jobs, bookings, jobCrew, jobStops, users, crewProfiles, preferredCrew, clientProfiles } =
  schema;
const DAY_MS = 86_400_000;
/** Jobs that have started (or are finished) keep their crew. */
const STARTED: JobStatus[] = ['en_route', 'handover', 'in_progress', 'completed', 'cancelled'];

interface JobRow {
  id: string;
  code: string;
  bookingId: string;
  startsAt: Date;
  endsAt: Date;
  status: JobStatus;
  crewNeeded: number;
  languagesNeeded: string[];
  dressCode: string | null;
  pickupArea: string;
  service: ServiceKey;
  mode: 'hourly' | 'single_trip' | 'repeat';
  rider: RiderKey;
  femaleOfficerRequested: boolean;
  clientUserId: string;
  clientLabel: string;
  accountNote: string | null;
  passengerName: string | null;
  childrenCount: number;
  note: string | null;
}

async function loadJob(db: Db, where: ReturnType<typeof eq>): Promise<JobRow | undefined> {
  const [row] = await db
    .select({
      job: jobs,
      booking: bookings,
      client: users.displayName,
      accountNote: clientProfiles.accountNote,
    })
    .from(jobs)
    .innerJoin(bookings, eq(bookings.id, jobs.bookingId))
    .innerJoin(users, eq(users.id, bookings.clientUserId))
    .leftJoin(clientProfiles, eq(clientProfiles.userId, bookings.clientUserId))
    .where(where)
    .limit(1);
  if (!row) return undefined;
  const { job, booking } = row;
  return {
    id: job.id,
    code: job.code,
    bookingId: job.bookingId,
    startsAt: job.startsAt,
    endsAt: job.endsAt,
    status: job.status,
    crewNeeded: job.crewNeeded,
    languagesNeeded: job.languagesNeeded,
    dressCode: job.dressCode,
    pickupArea: job.pickupArea,
    service: booking.service,
    mode: booking.mode,
    rider: booking.rider,
    femaleOfficerRequested: booking.femaleOfficerRequested,
    clientUserId: booking.clientUserId,
    // Ops sees the alias for hidden clients; the name needs a logged reveal.
    clientLabel: booking.clientAlias ?? row.client,
    accountNote: booking.clientAlias ? null : row.accountNote,
    passengerName: booking.passengerName,
    childrenCount: booking.children.length,
    note: booking.note,
  };
}

const byCode = (code: string) => eq(jobs.code, code);

async function assignedIds(
  db: Pick<Db, 'select'>,
  jobIds: string[],
): Promise<Map<string, string[]>> {
  const rows = jobIds.length
    ? await db
        .select({ jobId: jobCrew.jobId, crewId: jobCrew.crewUserId })
        .from(jobCrew)
        .where(inArray(jobCrew.jobId, jobIds))
    : [];
  const map = new Map<string, string[]>(jobIds.map((id) => [id, []]));
  for (const r of rows) map.get(r.jobId)!.push(r.crewId);
  return map;
}

async function pickupOf(db: Pick<Db, 'select'>, jobId: string) {
  const [first] = await db
    .select({ lat: jobStops.lat, lng: jobStops.lng })
    .from(jobStops)
    .where(eq(jobStops.jobId, jobId))
    .orderBy(asc(jobStops.seq))
    .limit(1);
  return first ?? null;
}

function toMatchJob(
  job: JobRow,
  assigned: string[],
  pickup: { lat: number; lng: number } | null,
): MatchJob {
  return {
    service: job.service,
    rider: job.rider,
    startsAt: job.startsAt,
    endsAt: job.endsAt,
    pickup,
    languagesNeeded: job.languagesNeeded,
    dressCode: job.dressCode,
    femaleOfficerRequested: job.femaleOfficerRequested,
    assignedCrewIds: assigned,
  };
}

export interface CrewCard {
  id: string;
  displayName: string;
  initials: string;
  roleTitle: string;
}

/** Every crew member, with what the match score needs to know around these dates. */
async function loadMatchCrew(
  db: Pick<Db, 'select' | 'selectDistinct'>,
  job: Pick<JobRow, 'clientUserId' | 'startsAt' | 'endsAt'>,
  excludeJobIds: string[],
): Promise<{ crew: MatchCrew[]; cards: Map<string, CrewCard> }> {
  const profiles = await db
    .select({ user: users, profile: crewProfiles })
    .from(crewProfiles)
    .innerJoin(users, eq(users.id, crewProfiles.userId));

  // Their other jobs from a day before to a day after (for rest hours and the free window).
  const from = new Date(job.startsAt.getTime() - DAY_MS);
  const until = new Date(job.endsAt.getTime() + DAY_MS);
  const theirJobs = await db
    .select({
      crewId: jobCrew.crewUserId,
      jobId: jobs.id,
      startsAt: jobs.startsAt,
      endsAt: jobs.endsAt,
    })
    .from(jobCrew)
    .innerJoin(jobs, eq(jobs.id, jobCrew.jobId))
    .where(and(ne(jobs.status, 'cancelled'), lt(jobs.startsAt, until), gt(jobs.endsAt, from)));
  const others = theirJobs.filter((j) => !excludeJobIds.includes(j.jobId));
  const lastStops = others.length
    ? await db
        .select({ jobId: jobStops.jobId, seq: jobStops.seq, lat: jobStops.lat, lng: jobStops.lng })
        .from(jobStops)
        .where(inArray(jobStops.jobId, [...new Set(others.map((j) => j.jobId))]))
    : [];
  const endOf = (jobId: string) =>
    lastStops.filter((s) => s.jobId === jobId).sort((a, b) => b.seq - a.seq)[0] ?? null;

  const preferred = await db
    .select({ crewId: preferredCrew.crewUserId })
    .from(preferredCrew)
    .where(eq(preferredCrew.clientUserId, job.clientUserId));
  const childCrew = await db
    .selectDistinct({ crewId: jobCrew.crewUserId })
    .from(jobCrew)
    .innerJoin(jobs, eq(jobs.id, jobCrew.jobId))
    .innerJoin(bookings, eq(bookings.id, jobs.bookingId))
    .where(and(eq(bookings.clientUserId, job.clientUserId), eq(bookings.rider, 'children')));

  const cards = new Map<string, CrewCard>();
  const crew = profiles.map(({ user, profile }): MatchCrew => {
    cards.set(user.id, {
      id: user.id,
      displayName: user.displayName,
      initials: initials(user.displayName),
      roleTitle: profile.roleTitle,
    });
    return {
      id: user.id,
      services: profile.services,
      languages: profile.languages,
      dressCodes: profile.dressCodes,
      gender: profile.gender,
      childrenCleared: profile.childrenCleared,
      onDuty: profile.onDuty,
      home: { lat: profile.homeLat, lng: profile.homeLng },
      lastShiftEnd: profile.lastShiftEnd,
      jobs: others
        .filter((j) => j.crewId === user.id)
        .map((j): CrewJob => {
          const end = endOf(j.jobId);
          return {
            startsAt: j.startsAt,
            endsAt: j.endsAt,
            end: end ? { lat: end.lat, lng: end.lng } : null,
          };
        }),
      preferredByClient: preferred.some((p) => p.crewId === user.id),
      knowsChildren: childCrew.some((c) => c.crewId === user.id),
    };
  });
  return { crew, cards };
}

export interface MatchView extends Match, CrewCard {}

export interface AssignPanel {
  job: JobRow;
  assigned: CrewCard[];
  /** Best first; the dashboard shows the top 3. */
  matches: MatchView[];
  checked: number;
  excluded: { crewId: string; reason: ExclusionReason }[];
  /** Other jobs in the same booking that still need crew (a repeat plan). */
  seriesOpen: number;
  /** Areas along the route, pickup first. */
  routeAreas: string[];
}

/** Everything the "Needs crew" panel shows for one job. */
export async function assignPanel(
  db: Db,
  code: string,
  now = new Date(),
): Promise<AssignPanel | null> {
  const job = await loadJob(db, byCode(code));
  if (!job) return null;
  const assigned = (await assignedIds(db, [job.id])).get(job.id)!;
  const pickup = await pickupOf(db, job.id);
  const { crew, cards } = await loadMatchCrew(db, job, [job.id]);
  const { matches, excluded } = rankCrew(toMatchJob(job, assigned, pickup), crew, now);
  const series = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(
      and(
        eq(jobs.bookingId, job.bookingId),
        eq(jobs.status, 'needs_crew'),
        gt(jobs.endsAt, now),
        ne(jobs.id, job.id),
      ),
    );
  const stops = await db
    .select({ area: jobStops.area })
    .from(jobStops)
    .where(eq(jobStops.jobId, job.id))
    .orderBy(asc(jobStops.seq));
  return {
    job,
    routeAreas: stops.map((s) => s.area),
    assigned: assigned.map((id) => cards.get(id)!).filter(Boolean),
    matches: matches.map((m) => ({ ...m, ...cards.get(m.crewId)! })),
    checked: crew.length - assigned.length,
    excluded: excluded.filter((e) => e.reason !== 'already_assigned'),
    seriesOpen: series.length,
  };
}

/** Jobs waiting for crew, soonest first, one line per booking (a repeat plan shows its next job). */
export async function needsCrewQueue(db: Db, now = new Date()) {
  const rows = await db
    .select({
      code: jobs.code,
      bookingId: jobs.bookingId,
      startsAt: jobs.startsAt,
      service: bookings.service,
      mode: bookings.mode,
      bookedAt: bookings.createdAt,
    })
    .from(jobs)
    .innerJoin(bookings, eq(bookings.id, jobs.bookingId))
    .where(and(eq(jobs.status, 'needs_crew'), gt(jobs.endsAt, now)))
    .orderBy(asc(jobs.startsAt));
  const seen = new Map<string, Omit<(typeof rows)[number], 'bookingId'> & { open: number }>();
  for (const { bookingId, ...r } of rows) {
    const entry = seen.get(bookingId);
    if (entry) entry.open += 1;
    else seen.set(bookingId, { ...r, open: 1 });
  }
  return [...seen.values()];
}

export type AssignResult =
  | { ok: true; assigned: string[]; skipped: string[] }
  | { ok: false; status: 403 | 404 | 409 | 422; code: string; message: string };

/**
 * Puts a crew member on a job. Ops only. The rules are checked again here, in
 * one transaction, so a stale dashboard cannot double-book anyone. On a repeat
 * plan the same person takes every later job of the series they are free for
 * (children keep the same crew); the others stay "needs crew".
 */
export async function assignCrew(
  db: Db,
  viewer: Viewer,
  code: string,
  crewId: string,
  now = new Date(),
): Promise<AssignResult> {
  if (viewer.role !== 'ops')
    return { ok: false, status: 403, code: 'forbidden', message: 'Only ops can assign crew.' };
  const job = await loadJob(db, byCode(code));
  if (!job) return { ok: false, status: 404, code: 'not_found', message: 'No such job.' };
  if (STARTED.includes(job.status) || job.startsAt.getTime() <= now.getTime()) {
    return { ok: false, status: 409, code: 'started', message: 'This job has already started.' };
  }
  const rates = await readRates(db);

  return db.transaction(async (tx) => {
    // Lock this booking's jobs so two dashboards cannot fill the same seat.
    const series = await tx
      .select()
      .from(jobs)
      .where(and(eq(jobs.bookingId, job.bookingId), gte(jobs.startsAt, job.startsAt)))
      .orderBy(asc(jobs.startsAt))
      .for('update');
    const targets = job.mode === 'repeat' ? series : series.filter((j) => j.id === job.id);
    const seats = await assignedIds(
      tx,
      targets.map((j) => j.id),
    );
    if ((seats.get(job.id)?.length ?? 0) >= job.crewNeeded) {
      return {
        ok: false,
        status: 409,
        code: 'full',
        message: 'This job already has all the crew it needs.',
      } as const;
    }

    const { crew } = await loadMatchCrew(
      tx,
      job,
      targets.map((j) => j.id),
    );
    const person = crew.find((c) => c.id === crewId);
    if (!person)
      return {
        ok: false,
        status: 404,
        code: 'not_found',
        message: 'No such crew member.',
      } as const;

    const assigned: string[] = [];
    const skipped: string[] = [];
    for (const target of targets) {
      const onJob = seats.get(target.id) ?? [];
      const open = target.status === 'needs_crew' && onJob.length < target.crewNeeded;
      const pickup = await pickupOf(tx, target.id);
      const reason = exclusionFor(toMatchJob({ ...job, ...target }, onJob, pickup), person, now);
      if (target.id === job.id && reason) {
        return {
          ok: false,
          status: 422,
          code: reason,
          message: `This crew member cannot take ${job.code} (${reason}).`,
        } as const;
      }
      if (!open) continue;
      if (reason) {
        skipped.push(target.code);
        continue;
      }
      const hours = (target.endsAt.getTime() - target.startsAt.getTime()) / 3_600_000;
      await tx.insert(jobCrew).values({
        jobId: target.id,
        crewUserId: crewId,
        pay: Math.round(hours * rates[job.service].crewHourly),
        assignedBy: viewer.userId,
      });
      if (onJob.length + 1 >= target.crewNeeded) {
        await tx.update(jobs).set({ status: 'scheduled' }).where(eq(jobs.id, target.id));
      }
      // The person is now busy at this time for the rest of the series.
      person.jobs.push({ startsAt: target.startsAt, endsAt: target.endsAt, end: null });
      assigned.push(target.code);
    }
    await syncBookingStatus(tx, job.bookingId);
    if (assigned.length) {
      const vars = {
        code: job.code,
        service: t(`services.${job.service}`),
        when: `${formatDay(job.startsAt)} ${formatTime(job.startsAt)}`,
        area: job.pickupArea,
        count: assigned.length - 1,
      };
      const [person] = await tx.select({ name: users.displayName }).from(users).where(eq(users.id, crewId));
      await notify(tx, [job.clientUserId], {
        kind: 'crew_confirmed',
        title: t('notices.crewConfirmedTitle', { crew: t(`book.crewWord.${job.service}`) }),
        body: t('notices.crewConfirmedBody', { name: person?.name ?? '', when: vars.when }),
        jobCode: job.code,
      });
      await notify(tx, [crewId], {
        kind: 'job_assigned',
        title: t('notices.jobAssignedTitle', vars),
        body: assigned.length > 1 ? t('notices.jobAssignedMore', vars) : t('notices.jobAssignedBody', vars),
        jobCode: job.code,
      });
    }
    return { ok: true, assigned, skipped } as const;
  });
}

/**
 * Takes a crew member off a job that has not started, and off the later jobs
 * of the same series they were put on together.
 */
export async function unassignCrew(
  db: Db,
  viewer: Viewer,
  code: string,
  crewId: string,
  now = new Date(),
): Promise<AssignResult> {
  if (viewer.role !== 'ops')
    return { ok: false, status: 403, code: 'forbidden', message: 'Only ops can change crew.' };
  const job = await loadJob(db, byCode(code));
  if (!job) return { ok: false, status: 404, code: 'not_found', message: 'No such job.' };
  if (STARTED.includes(job.status) || job.startsAt.getTime() <= now.getTime()) {
    return { ok: false, status: 409, code: 'started', message: 'This job has already started.' };
  }
  return db.transaction(async (tx) => {
    const series = await tx
      .select({ id: jobs.id, code: jobs.code })
      .from(jobs)
      .where(
        and(
          eq(jobs.bookingId, job.bookingId),
          job.mode === 'repeat' ? gte(jobs.startsAt, job.startsAt) : eq(jobs.id, job.id),
          eq(jobs.status, 'scheduled'),
        ),
      )
      .for('update');
    const ids = series.map((s) => s.id).concat(job.status === 'needs_crew' ? [job.id] : []);
    const removed = await tx
      .delete(jobCrew)
      .where(and(inArray(jobCrew.jobId, ids), eq(jobCrew.crewUserId, crewId)))
      .returning({ jobId: jobCrew.jobId });
    if (removed.length === 0) {
      return {
        ok: false,
        status: 404,
        code: 'not_assigned',
        message: 'This crew member is not on the job.',
      } as const;
    }
    await tx
      .update(jobs)
      .set({ status: 'needs_crew' })
      .where(
        inArray(
          jobs.id,
          removed.map((r) => r.jobId),
        ),
      );
    await syncBookingStatus(tx, job.bookingId);
    const codes = await tx
      .select({ code: jobs.code })
      .from(jobs)
      .where(
        inArray(
          jobs.id,
          removed.map((r) => r.jobId),
        ),
      );
    return { ok: true, assigned: codes.map((c) => c.code), skipped: [] } as const;
  });
}

/** A booking is confirmed once none of its jobs is waiting for crew. */
async function syncBookingStatus(
  tx: Pick<Db, 'select' | 'update'>,
  bookingId: string,
): Promise<void> {
  const [{ open }] = (await tx
    .select({ open: sql<number>`count(*)::int` })
    .from(jobs)
    .where(and(eq(jobs.bookingId, bookingId), eq(jobs.status, 'needs_crew')))) as [
    { open: number },
  ];
  await tx
    .update(bookings)
    .set({ status: open === 0 ? 'confirmed' : 'requested' })
    .where(and(eq(bookings.id, bookingId), ne(bookings.status, 'cancelled')));
}
