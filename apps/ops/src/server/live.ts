import 'server-only';
import { randomBytes } from 'node:crypto';
import { schema, type Db } from '@perisai/db';
import {
  canReadJob,
  etaMinutes,
  isLive,
  nextStopIndex,
  SHARE_GRACE_HOURS,
  SIMULATION_SECONDS,
  simulatedPosition,
  type JobRecord,
  type Viewer,
} from '@perisai/rules';
import {
  initials,
  type JobStatus,
  type LivePosition,
  type LiveTrip,
  type SharedTrip,
} from '@perisai/shared';
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { logAccess } from './access-log';
import { loadJobRecords } from './jobs';

const {
  jobs,
  jobCrew,
  crewPositions,
  routeSimulations,
  shareLinks,
  crewProfiles,
  users,
  accessLog,
  sosAlerts,
} = schema;
const LIVE_LIST: JobStatus[] = ['en_route', 'handover', 'in_progress'];
/** Phones report every ~10 s; closer reports are dropped to keep the table small. */
const MIN_REPORT_GAP_MS = 3000;

/**
 * A crew member's phone reports where it is. It is filed under their live job,
 * if they have one. The answer tells the app whether to keep sending.
 */
export async function reportPosition(
  db: Db,
  viewer: Viewer,
  p: { lat: number; lng: number; heading?: number; speed?: number; accuracy?: number; at?: Date },
  now = new Date(),
): Promise<{ ok: true; tracking: boolean; job: string | null } | { ok: false; status: 403 }> {
  if (viewer.role !== 'crew') return { ok: false, status: 403 };
  const [live] = await db
    .select({ id: jobs.id, code: jobs.code })
    .from(jobCrew)
    .innerJoin(jobs, eq(jobs.id, jobCrew.jobId))
    .where(and(eq(jobCrew.crewUserId, viewer.userId), inArray(jobs.status, LIVE_LIST)))
    .orderBy(jobs.startsAt)
    .limit(1);
  const [last] = await db
    .select({ at: crewPositions.at })
    .from(crewPositions)
    .where(eq(crewPositions.crewUserId, viewer.userId))
    .orderBy(desc(crewPositions.at))
    .limit(1);
  const at = p.at && Math.abs(p.at.getTime() - now.getTime()) < 10 * 60_000 ? p.at : now;
  if (!last || at.getTime() - last.at.getTime() >= MIN_REPORT_GAP_MS) {
    await db.insert(crewPositions).values({
      crewUserId: viewer.userId,
      jobId: live?.id ?? null,
      lat: p.lat,
      lng: p.lng,
      heading: p.heading ?? null,
      speed: p.speed ?? null,
      accuracy: p.accuracy ?? null,
      at,
    });
  }
  // During an open SOS the phone keeps reporting, job or not.
  const [sos] = await db
    .select({ id: sosAlerts.id })
    .from(sosAlerts)
    .where(and(eq(sosAlerts.raisedBy, viewer.userId), isNull(sosAlerts.resolvedAt), isNull(sosAlerts.cancelledAt)))
    .limit(1);
  return { ok: true, tracking: !!live || !!sos, job: live?.code ?? null };
}

/** The newest reported position of a crew member, preferring reports filed under this job. */
async function latestPosition(db: Db, crewId: string, jobId: string): Promise<LivePosition | null> {
  const forJob = await db
    .select()
    .from(crewPositions)
    .where(and(eq(crewPositions.crewUserId, crewId), eq(crewPositions.jobId, jobId)))
    .orderBy(desc(crewPositions.at))
    .limit(1);
  const row = forJob[0];
  return row
    ? {
        lat: row.lat,
        lng: row.lng,
        heading: row.heading,
        at: row.at.toISOString(),
        source: 'device',
      }
    : null;
}

/** Where the crew of a job is now: the demo simulation if one runs, else the phone's last report. */
async function jobPosition(
  db: Db,
  job: JobRecord,
  now: Date,
): Promise<{ position: LivePosition | null; leg: number | null }> {
  const [sim] = await db
    .select()
    .from(routeSimulations)
    .where(eq(routeSimulations.jobId, job.id))
    .limit(1);
  const points = job.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
  if (sim && points.length > 0) {
    const s = simulatedPosition(points, { startedAt: sim.startedAt, seconds: sim.seconds }, now);
    return {
      position: { ...s.position, heading: s.heading, at: now.toISOString(), source: 'simulated' },
      leg: s.leg,
    };
  }
  const crewId = job.crew[0]?.id;
  return { position: crewId ? await latestPosition(db, crewId, job.id) : null, leg: null };
}

const pickedUp = (job: JobRecord) =>
  job.status === 'in_progress' ||
  job.events.some((e) => e.type === 'handover_confirmed' || e.type === 'checked_in');

function nextStop(job: JobRecord, position: LivePosition | null, leg: number | null) {
  if (job.stops.length === 0) return null;
  const points = job.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
  const index =
    leg !== null && pickedUp(job)
      ? Math.min(leg + 1, points.length - 1)
      : position
        ? nextStopIndex(points, position, pickedUp(job))
        : 0;
  const stop = job.stops[index]!;
  return {
    index,
    stop,
    etaMinutes: position ? etaMinutes(position, { lat: stop.lat, lng: stop.lng }) : null,
  };
}

export type LiveResult =
  { ok: true; trip: LiveTrip } | { ok: false; status: 403 | 404; code: string; message: string };

/**
 * The live trip for the client who booked it, or for ops. Crew see their own
 * route on the job screen instead. The position is only shared while the job
 * is under way.
 */
export async function liveTrip(
  db: Db,
  viewer: Viewer,
  code: string,
  opts: { now?: Date; ip?: string | null } = {},
): Promise<LiveResult> {
  const now = opts.now ?? new Date();
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return { ok: false, status: 404, code: 'not_found', message: 'No such job.' };
  if (viewer.role === 'crew' || !canReadJob(viewer, job)) {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'job',
      entityId: job.code,
      summary: `Blocked: ${viewer.displayName} tried to watch ${job.code} live`,
      ip: opts.ip,
    });
    return {
      ok: false,
      status: 403,
      code: 'forbidden',
      message: 'This trip is not yours to watch.',
    };
  }
  const live = isLive(job.status);
  const { position, leg } = live ? await jobPosition(db, job, now) : { position: null, leg: null };
  const next = live ? nextStop(job, position, leg) : null;
  return {
    ok: true,
    trip: {
      code: job.code,
      status: job.status,
      live,
      position,
      stops: job.stops.map(({ seq, label, area, lat, lng }) => ({ seq, label, area, lat, lng })),
      next: next
        ? {
            seq: next.stop.seq,
            label: next.stop.label,
            area: next.stop.area,
            etaMinutes: next.etaMinutes,
          }
        : null,
    },
  };
}

/** Ops starts the demo route simulation on a job that is under way (or restarts it). */
export async function startSimulation(db: Db, viewer: Viewer, code: string, now = new Date()) {
  if (viewer.role !== 'ops') return { ok: false as const, status: 403 as const, code: 'forbidden' };
  const [job] = await db
    .select({ id: jobs.id, status: jobs.status })
    .from(jobs)
    .where(eq(jobs.code, code))
    .limit(1);
  if (!job) return { ok: false as const, status: 404 as const, code: 'not_found' };
  if (!isLive(job.status)) return { ok: false as const, status: 409 as const, code: 'not_live' };
  const values = { startedAt: now, seconds: SIMULATION_SECONDS, startedBy: viewer.userId };
  await db
    .insert(routeSimulations)
    .values({ jobId: job.id, ...values })
    .onConflictDoUpdate({ target: routeSimulations.jobId, set: values });
  return { ok: true as const };
}

export async function stopSimulation(db: Db, viewer: Viewer, code: string) {
  if (viewer.role !== 'ops') return { ok: false as const, status: 403 as const, code: 'forbidden' };
  const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.code, code)).limit(1);
  if (!job) return { ok: false as const, status: 404 as const, code: 'not_found' };
  await db.delete(routeSimulations).where(eq(routeSimulations.jobId, job.id));
  return { ok: true as const };
}

export interface MapCrew {
  id: string;
  initials: string;
  name: string;
  state: 'on_job' | 'available';
  job: string | null;
  lat: number;
  lng: number;
  simulated: boolean;
}

/** Crew on duty for the dashboard's live map: on a job at their live position, available at their last known spot. */
export async function crewMap(
  db: Db,
  now = new Date(),
): Promise<{ crew: MapCrew[]; simulating: string[] }> {
  const roster = await db
    .select({
      id: users.id,
      name: users.displayName,
      homeLat: crewProfiles.homeLat,
      homeLng: crewProfiles.homeLng,
    })
    .from(crewProfiles)
    .innerJoin(users, eq(users.id, crewProfiles.userId))
    .where(eq(crewProfiles.onDuty, true));
  const liveJobs = await loadJobRecords(db, inArray(jobs.status, LIVE_LIST));
  const sims = await db.select({ jobId: routeSimulations.jobId }).from(routeSimulations);
  const out: MapCrew[] = [];
  for (const c of roster) {
    const job = liveJobs.find((j) => j.crew.some((x) => x.id === c.id));
    let lat = c.homeLat;
    let lng = c.homeLng;
    let simulated = false;
    if (job) {
      const seat = job.crew.findIndex((x) => x.id === c.id);
      const { position } =
        seat === 0
          ? await jobPosition(db, job, now)
          : { position: await latestPosition(db, c.id, job.id) };
      const fallback = job.stops[0];
      lat = position?.lat ?? fallback?.lat ?? lat;
      lng = (position?.lng ?? fallback?.lng ?? lng) + seat * 0.0005;
      simulated = position?.source === 'simulated';
    } else {
      const [last] = await db
        .select({ lat: crewPositions.lat, lng: crewPositions.lng })
        .from(crewPositions)
        .where(
          and(
            eq(crewPositions.crewUserId, c.id),
            gte(crewPositions.at, new Date(now.getTime() - 2 * 3_600_000)),
          ),
        )
        .orderBy(desc(crewPositions.at))
        .limit(1);
      if (last) ({ lat, lng } = last);
    }
    out.push({
      id: c.id,
      initials: initials(c.name),
      name: c.name,
      state: job ? 'on_job' : 'available',
      job: job?.code ?? null,
      lat,
      lng,
      simulated,
    });
  }
  const simCodes = liveJobs.filter((j) => sims.some((s) => s.jobId === j.id)).map((j) => j.code);
  return { crew: out, simulating: simCodes };
}

/**
 * The client creates (or gets back) the share-trip link for their job. The
 * token is random and long; the page shows only what family needs.
 */
export async function createShareLink(db: Db, viewer: Viewer, code: string) {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return { ok: false as const, status: 404 as const, code: 'not_found' };
  if (viewer.role !== 'client' || job.clientUserId !== viewer.userId) {
    return { ok: false as const, status: 403 as const, code: 'forbidden' };
  }
  const [existing] = await db
    .select({ token: shareLinks.token })
    .from(shareLinks)
    .where(and(eq(shareLinks.jobId, job.id), isNull(shareLinks.revokedAt)))
    .limit(1);
  const token = existing?.token ?? randomBytes(18).toString('base64url');
  if (!existing)
    await db.insert(shareLinks).values({ token, jobId: job.id, createdBy: viewer.userId });
  return { ok: true as const, path: `/share/${token}` };
}

/**
 * What a share-trip link shows: the crew member's first name, the status, the
 * live position and the next area with an ETA. No addresses, no phone numbers,
 * no client name. It works until an hour after the trip ends; each view is logged.
 */
export async function sharedTrip(
  db: Db,
  token: string,
  opts: { now?: Date; ip?: string | null } = {},
): Promise<{ ok: true; trip: SharedTrip } | { ok: false; status: 404 | 410 }> {
  const now = opts.now ?? new Date();
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return { ok: false, status: 404 };
  const [link] = await db.select().from(shareLinks).where(eq(shareLinks.token, token)).limit(1);
  if (!link || link.revokedAt) return { ok: false, status: 404 };
  const [job] = await loadJobRecords(db, eq(jobs.id, link.jobId));
  if (!job) return { ok: false, status: 404 };
  const over = job.status === 'completed' || job.status === 'cancelled';
  if (over && now.getTime() > job.endsAt.getTime() + SHARE_GRACE_HOURS * 3_600_000)
    return { ok: false, status: 410 };

  // One log line per viewer and trip every 30 minutes; the page polls every few seconds.
  const since = new Date(now.getTime() - 30 * 60_000);
  const [recent] = await db
    .select({ id: accessLog.id })
    .from(accessLog)
    .where(
      and(
        eq(accessLog.action, 'live_view'),
        eq(accessLog.entityId, job.code),
        opts.ip ? eq(accessLog.ip, opts.ip) : isNull(accessLog.ip),
        gte(accessLog.at, since),
      ),
    )
    .limit(1);
  if (!recent) {
    await logAccess(db, {
      viewer: null,
      actorLabel: `Share link from ${job.clientName}`,
      action: 'live_view',
      entityType: 'job',
      entityId: job.code,
      summary: `${job.clientName}'s family watched ${job.code} live`,
      ip: opts.ip,
    });
  }

  const live = isLive(job.status);
  const { position, leg } = live ? await jobPosition(db, job, now) : { position: null, leg: null };
  const next = live ? nextStop(job, position, leg) : null;
  return {
    ok: true,
    trip: {
      crewFirstName: job.crew[0]?.displayName.split(' ')[0] ?? '',
      status: job.status,
      startsAt: job.startsAt.toISOString(),
      endsAt: job.endsAt.toISOString(),
      position,
      next: next ? { area: next.stop.area, etaMinutes: next.etaMinutes } : null,
    },
  };
}
