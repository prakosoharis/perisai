import 'server-only';
import { schema, type Db } from '@perisai/db';
import {
  canReadJob,
  exposesAddress,
  needsHandover,
  redactJobForViewer,
  type JobRecord,
  type RedactOptions,
  type Viewer,
} from '@perisai/rules';
import { initials, klAt, type JobView } from '@perisai/shared';
import { and, asc, eq, gte, inArray, or, type SQL } from 'drizzle-orm';
import { logAccess } from './access-log';

const { jobs, bookings, users, jobStops, jobCrew, jobTags, crewProfiles, jobEvents, handoverPhotos, handovers, returnPhotos } = schema;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Loads full job records. Only server code sees these; always redact before responding. */
export async function loadJobRecords(db: Db, where?: SQL): Promise<JobRecord[]> {
  const rows = await db
    .select({ job: jobs, booking: bookings, client: users })
    .from(jobs)
    .innerJoin(bookings, eq(bookings.id, jobs.bookingId))
    .innerJoin(users, eq(users.id, bookings.clientUserId))
    .where(where)
    .orderBy(asc(jobs.startsAt));
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.job.id);
  const [stops, crew, tags, events, photos, handoverRows, backPhotos] = await Promise.all([
    db.select().from(jobStops).where(inArray(jobStops.jobId, ids)).orderBy(asc(jobStops.seq)),
    db
      .select({
        jobId: jobCrew.jobId,
        id: users.id,
        displayName: users.displayName,
        roleTitle: crewProfiles.roleTitle,
        pay: jobCrew.pay,
      })
      .from(jobCrew)
      .innerJoin(users, eq(users.id, jobCrew.crewUserId))
      .innerJoin(crewProfiles, eq(crewProfiles.userId, users.id))
      .where(inArray(jobCrew.jobId, ids))
      .orderBy(asc(jobCrew.assignedAt), asc(users.displayName)),
    db.select().from(jobTags).where(inArray(jobTags.jobId, ids)),
    db
      .select({ jobId: jobEvents.jobId, type: jobEvents.type, at: jobEvents.at, by: users.displayName })
      .from(jobEvents)
      .leftJoin(users, eq(users.id, jobEvents.actorUserId))
      .where(inArray(jobEvents.jobId, ids))
      .orderBy(asc(jobEvents.at), asc(jobEvents.id)),
    db
      .select({ jobId: handoverPhotos.jobId, slot: handoverPhotos.slot, takenAt: handoverPhotos.takenAt })
      .from(handoverPhotos)
      .where(inArray(handoverPhotos.jobId, ids)),
    db.select().from(handovers).where(inArray(handovers.jobId, ids)),
    db
      .select({ jobId: returnPhotos.jobId, slot: returnPhotos.slot, takenAt: returnPhotos.takenAt })
      .from(returnPhotos)
      .where(inArray(returnPhotos.jobId, ids)),
  ]);

  return rows.map(({ job, booking, client }) => ({
    id: job.id,
    code: job.code,
    service: booking.service,
    mode: booking.mode,
    rider: booking.rider,
    status: job.status,
    startsAt: job.startsAt,
    endsAt: job.endsAt,
    clientUserId: client.id,
    clientName: client.displayName,
    clientFullName: client.fullName,
    clientPhone: client.phone,
    clientAlias: booking.clientAlias,
    passengerName: booking.passengerName,
    passengerPhone: booking.passengerPhone,
    children: booking.children,
    pickupArea: job.pickupArea,
    stops: stops
      .filter((s) => s.jobId === job.id)
      .map(({ seq, label, area, address, lat, lng }) => ({ seq, label, area, address, lat, lng })),
    dressCode: job.dressCode,
    vehicle: job.vehicle,
    note: booking.note,
    price: job.price,
    tags: tags.filter((t) => t.jobId === job.id).map((t) => t.tag),
    crew: crew
      .filter((c) => c.jobId === job.id)
      .map((c) => ({
        id: c.id,
        displayName: c.displayName,
        initials: initials(c.displayName),
        roleTitle: c.roleTitle,
        pay: c.pay,
      })),
    events: events.filter((e) => e.jobId === job.id).map(({ type, at, by }) => ({ type, at, by })),
    handover: needsHandover({ service: booking.service, vehicle: job.vehicle })
      ? {
          photos: photos.filter((p) => p.jobId === job.id).map(({ slot, takenAt }) => ({ slot, takenAt })),
          odometerKm: handoverRows.find((h) => h.jobId === job.id)?.odometerKm ?? null,
          fuel: handoverRows.find((h) => h.jobId === job.id)?.fuel ?? null,
          marks: handoverRows.find((h) => h.jobId === job.id)?.marks ?? null,
          confirmedAt: handoverRows.find((h) => h.jobId === job.id)?.confirmedAt ?? null,
          returnPhotos: backPhotos.filter((p) => p.jobId === job.id).map(({ slot, takenAt }) => ({ slot, takenAt })),
        }
      : null,
  }));
}

/** SQL filter for the jobs a viewer may list. Enforced in the query, not after it. */
function scopeFor(db: Db, viewer: Viewer): SQL | undefined {
  switch (viewer.role) {
    case 'ops':
      return undefined;
    case 'client':
      return eq(bookings.clientUserId, viewer.userId);
    case 'crew':
      return inArray(
        jobs.id,
        db.select({ id: jobCrew.jobId }).from(jobCrew).where(eq(jobCrew.crewUserId, viewer.userId)),
      );
  }
}

/**
 * Jobs for a list screen: from the start of today (Kuala Lumpur) onwards.
 * Lists never include full addresses, so they do not write address-view logs;
 * open a single job for that.
 */
export async function listJobsForViewer(db: Db, viewer: Viewer, now = new Date()): Promise<JobView[]> {
  const records = await loadJobRecords(db, and(gte(jobs.endsAt, klAt(now, 0, '00:00')), scopeFor(db, viewer)));
  return records
    .filter((r) => canReadJob(viewer, r)) // defence in depth; the query already scoped it
    .map((r) => {
      const view = redactJobForViewer(r, viewer, now);
      if (viewer.role === 'client') return view;
      return { ...view, stops: view.stops.map((s) => ({ ...s, address: null, lat: null, lng: null })) };
    });
}

export type JobLookup =
  | { ok: true; job: JobView }
  | { ok: false; status: 403 | 404; code: string; message: string };

/**
 * Opens one job for a viewer. Blocked attempts and address views are logged.
 * `idOrCode` may be the job's id or its code, e.g. "J-0509".
 */
export async function getJobForViewer(
  db: Db,
  viewer: Viewer,
  idOrCode: string,
  opts: { now?: Date; reveal?: 'client' | 'children'; ip?: string | null } = {},
): Promise<JobLookup> {
  const now = opts.now ?? new Date();
  const match = UUID.test(idOrCode) ? or(eq(jobs.id, idOrCode), eq(jobs.code, idOrCode)) : eq(jobs.code, idOrCode);
  const [record] = await loadJobRecords(db, match);
  if (!record) return { ok: false, status: 404, code: 'not_found', message: 'No such job.' };

  if (!canReadJob(viewer, record)) {
    const reason = viewer.role === 'crew' ? 'not his job' : 'not their booking';
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'job',
      entityId: record.code,
      summary: `Blocked: ${viewer.displayName} tried to open ${record.code}, ${reason}`,
      ip: opts.ip,
    });
    return {
      ok: false,
      status: 403,
      code: 'forbidden',
      message: viewer.role === 'crew' ? 'This job is not assigned to you.' : 'This booking is not yours.',
    };
  }

  const redact: RedactOptions = {};
  if (viewer.role === 'ops' && opts.reveal === 'client') {
    redact.revealClientName = true;
    await logAccess(db, {
      viewer,
      action: 'client_name_reveal',
      entityType: 'job',
      entityId: record.code,
      summary: record.clientAlias
        ? `${viewer.displayName} revealed the client name behind ${record.clientAlias}, ${record.code}`
        : `${viewer.displayName} revealed the full client name on ${record.code}`,
      ip: opts.ip,
    });
  }
  if (viewer.role === 'ops' && opts.reveal === 'children' && record.children.length > 0) {
    redact.revealChildren = true;
    await logAccess(db, {
      viewer,
      action: 'children_reveal',
      entityType: 'job',
      entityId: record.code,
      summary: `${viewer.displayName} opened the children's details on ${record.code}`,
      ip: opts.ip,
    });
  }

  const job = redactJobForViewer(record, viewer, now, redact);
  if (viewer.role !== 'client' && exposesAddress(job)) {
    await logAccess(db, {
      viewer,
      action: 'address_view',
      entityType: 'job',
      entityId: record.code,
      summary: `${viewer.displayName} viewed the route and addresses for ${record.code}`,
      ip: opts.ip,
      dedupeMinutes: 30,
    });
  }
  return { ok: true, job };
}
