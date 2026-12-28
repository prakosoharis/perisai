import 'server-only';
import { randomBytes } from 'node:crypto';
import { schema, type Db } from '@perisai/db';
import {
  applyCrewAction,
  canReadJob,
  canTakeHandoverPhoto,
  confirmHandover,
  isAssignedCrew,
  needsHandover,
  type JobProgress,
  type ProgressResult,
  type Viewer,
} from '@perisai/rules';
import {
  HANDOVER_SLOTS,
  t,
  type CrewAction,
  type FuelLevel,
  type HandoverSlot,
} from '@perisai/shared';
import { and, eq } from 'drizzle-orm';
import { logAccess } from './access-log';
import { loadJobRecords } from './jobs';
import { issueInvoice } from './invoices';
import { notify } from './notify';
import { loadPhoto, samplePhotoUrl, savePhoto, type StoredFile } from './storage';

const { jobs, jobEvents, handoverPhotos, handovers, crewProfiles } = schema;
/** Phones shrink photos to about 300 KB; this leaves room for an unshrunk one. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

export type CrewResult =
  | { ok: true }
  | { ok: false; status: 400 | 403 | 404 | 409 | 413 | 415 | 422; code: string; message: string };

const MESSAGES: Record<string, string> = {
  too_early: 'You can start this job from two hours before.',
  wrong_status: 'This step does not fit where the job is now.',
  already_done: 'This step is already done.',
  handover_first: 'Finish the car handover first.',
  photos_missing: 'Take all six handover photos first.',
};

/** The job as its assigned crew member sees it, or a refusal (logged when blocked). */
async function crewJob(
  db: Db,
  viewer: Viewer,
  code: string,
  ip: string | null | undefined,
  what: string,
) {
  const [record] = await loadJobRecords(db, eq(jobs.code, code));
  if (!record)
    return {
      ok: false as const,
      result: { ok: false, status: 404, code: 'not_found', message: 'No such job.' } as const,
    };
  if (!isAssignedCrew(viewer, record)) {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'job',
      entityId: record.code,
      summary: `Blocked: ${viewer.displayName} tried to ${what} on ${record.code}, not ${viewer.role === 'crew' ? 'his' : 'their'} job`,
      ip,
    });
    return {
      ok: false as const,
      result: {
        ok: false,
        status: 403,
        code: 'forbidden',
        message: 'This job is not assigned to you.',
      } as const,
    };
  }
  const progress: JobProgress = {
    status: record.status,
    startsAt: record.startsAt,
    needsHandover: needsHandover(record),
    events: record.events.map((e) => e.type),
    photos: record.handover?.photos.length ?? 0,
  };
  return { ok: true as const, record, progress };
}

async function record(
  db: Db,
  viewer: Viewer,
  jobId: string,
  step: Extract<ProgressResult, { ok: true }>,
  coords: { lat?: number; lng?: number } = {},
) {
  await db.transaction(async (tx) => {
    await tx.update(jobs).set({ status: step.status }).where(eq(jobs.id, jobId));
    await tx.insert(jobEvents).values({
      jobId,
      type: step.event,
      actorUserId: viewer.userId,
      lat: coords.lat ?? null,
      lng: coords.lng ?? null,
    });
  });
}

/** On my way, arrived, check in, complete. Only the assigned crew member, in order. */
export async function crewAction(
  db: Db,
  viewer: Viewer,
  code: string,
  input: { action: CrewAction; lat?: number; lng?: number },
  opts: { now?: Date; ip?: string | null } = {},
): Promise<CrewResult> {
  const found = await crewJob(
    db,
    viewer,
    code,
    opts.ip,
    `update the status (${input.action.replace('_', ' ')})`,
  );
  if (!found.ok) return found.result;
  const step = applyCrewAction(found.progress, input.action, opts.now ?? new Date());
  if (!step.ok) return { ok: false, status: 409, code: step.error, message: MESSAGES[step.error]! };
  await record(db, viewer, found.record.id, step, input);
  if (step.event === 'completed') await issueInvoice(db, found.record, opts.now ?? new Date());
  if (step.event === 'on_the_way' || step.event === 'arrived') {
    const vars = {
      crew: viewer.displayName.split(' ')[0] ?? viewer.displayName,
      service: t(`services.${found.record.service}`).toLowerCase(),
      code: found.record.code,
    };
    await notify(db, [found.record.clientUserId], {
      kind: step.event === 'on_the_way' ? 'crew_on_the_way' : 'crew_arrived',
      title: t(step.event === 'on_the_way' ? 'notices.onTheWayTitle' : 'notices.arrivedTitle', vars),
      body: t(step.event === 'on_the_way' ? 'notices.onTheWayBody' : 'notices.arrivedBody', vars),
      jobCode: found.record.code,
    });
  }
  return { ok: true };
}

function sniffImage(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return 'image/png';
  return null;
}

/**
 * Stores one car handover photo (a retake replaces it). The first photo moves
 * the job to "car handover". Only the assigned crew member, while on the way.
 */
export async function uploadHandoverPhoto(
  db: Db,
  viewer: Viewer,
  code: string,
  input: { slot: string; bytes: Uint8Array; takenAt?: Date; lat?: number; lng?: number },
  opts: { now?: Date; ip?: string | null } = {},
): Promise<CrewResult> {
  if (!HANDOVER_SLOTS.includes(input.slot as HandoverSlot)) {
    return { ok: false, status: 400, code: 'invalid_slot', message: 'Unknown photo position.' };
  }
  const found = await crewJob(db, viewer, code, opts.ip, 'upload a handover photo');
  if (!found.ok) return found.result;
  if (!canTakeHandoverPhoto(found.progress)) {
    return {
      ok: false,
      status: 409,
      code: 'wrong_status',
      message: 'Handover photos are taken once you are on the way.',
    };
  }
  if (input.bytes.byteLength > MAX_PHOTO_BYTES) {
    return { ok: false, status: 413, code: 'too_large', message: 'This photo is too large.' };
  }
  const contentType = sniffImage(input.bytes);
  if (!contentType)
    return { ok: false, status: 415, code: 'not_an_image', message: 'Send a JPEG or PNG photo.' };

  const now = opts.now ?? new Date();
  const slot = input.slot as HandoverSlot;
  const ext = contentType === 'image/png' ? 'png' : 'jpg';
  // A new name for every photo, so a retake never serves an old cached file.
  const storagePath = `jobs/${found.record.id}/${slot}-${now.getTime()}-${randomBytes(6).toString('hex')}.${ext}`;
  await savePhoto(storagePath, input.bytes, contentType);

  const takenAt =
    input.takenAt && Math.abs(input.takenAt.getTime() - now.getTime()) < 15 * 60_000
      ? input.takenAt
      : now;
  const values = {
    storagePath,
    contentType,
    bytes: input.bytes.byteLength,
    takenAt,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    uploadedBy: viewer.userId,
  };
  await db.transaction(async (tx) => {
    await tx
      .insert(handoverPhotos)
      .values({ jobId: found.record.id, slot, ...values })
      .onConflictDoUpdate({ target: [handoverPhotos.jobId, handoverPhotos.slot], set: values });
    if (found.record.status === 'en_route') {
      await tx.update(jobs).set({ status: 'handover' }).where(eq(jobs.id, found.record.id));
      await tx.insert(jobEvents).values({
        jobId: found.record.id,
        type: 'handover_started',
        actorUserId: viewer.userId,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
      });
    }
  });
  return { ok: true };
}

/** Finishes the handover (odometer, fuel, existing marks) and starts the job. */
export async function confirmCarHandover(
  db: Db,
  viewer: Viewer,
  code: string,
  input: { odometerKm: number; fuel: FuelLevel; marks?: string },
  opts: { ip?: string | null } = {},
): Promise<CrewResult> {
  const found = await crewJob(db, viewer, code, opts.ip, 'confirm the handover');
  if (!found.ok) return found.result;
  const step = confirmHandover(found.progress);
  if (!step.ok) return { ok: false, status: 409, code: step.error, message: MESSAGES[step.error]! };
  const values = {
    odometerKm: input.odometerKm,
    fuel: input.fuel,
    marks: input.marks || null,
    confirmedAt: new Date(),
    confirmedBy: viewer.userId,
  };
  await db
    .insert(handovers)
    .values({ jobId: found.record.id, ...values })
    .onConflictDoUpdate({ target: handovers.jobId, set: values });
  await record(db, viewer, found.record.id, step);
  return { ok: true };
}

/**
 * A handover photo, for the assigned crew, the booking client and ops. Anyone
 * else is refused and the attempt is logged.
 */
export async function readHandoverPhoto(
  db: Db,
  viewer: Viewer,
  code: string,
  slot: string,
  opts: { ip?: string | null } = {},
): Promise<
  | { ok: true; file: StoredFile }
  | { ok: true; redirect: string }
  | Extract<CrewResult, { ok: false }>
> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return { ok: false, status: 404, code: 'not_found', message: 'No such job.' };
  if (!canReadJob(viewer, job)) {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'job',
      entityId: job.code,
      summary: `Blocked: ${viewer.displayName} tried to open a handover photo of ${job.code}`,
      ip: opts.ip,
    });
    return {
      ok: false,
      status: 403,
      code: 'forbidden',
      message: 'This photo is not yours to see.',
    };
  }
  const [photo] = await db
    .select({ storagePath: handoverPhotos.storagePath })
    .from(handoverPhotos)
    .where(and(eq(handoverPhotos.jobId, job.id), eq(handoverPhotos.slot, slot as HandoverSlot)))
    .limit(1);
  const sample = photo ? samplePhotoUrl(photo.storagePath) : null;
  if (sample) return { ok: true, redirect: sample };
  const file = photo ? await loadPhoto(photo.storagePath) : null;
  if (!file) return { ok: false, status: 404, code: 'not_found', message: 'No photo here yet.' };
  return { ok: true, file };
}

/** Crew go on or off duty. Going off duty ends the shift (the rest period starts). */
export async function setDuty(db: Db, viewer: Viewer, onDuty: boolean): Promise<CrewResult> {
  if (viewer.role !== 'crew')
    return { ok: false, status: 403, code: 'forbidden', message: 'Only crew have a duty status.' };
  const now = new Date();
  await db
    .update(crewProfiles)
    .set(
      onDuty
        ? { onDuty: true, dutySince: now }
        : { onDuty: false, dutySince: null, lastShiftEnd: now },
    )
    .where(eq(crewProfiles.userId, viewer.userId));
  return { ok: true };
}
