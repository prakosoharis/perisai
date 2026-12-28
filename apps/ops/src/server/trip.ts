import 'server-only';
import { randomBytes } from 'node:crypto';
import { schema, type Db } from '@perisai/db';
import { canReadJob, confirmReturn, distanceDriven, isAssignedCrew, isLive, needsHandover, type Viewer } from '@perisai/rules';
import { initials, type ExpenseView, type PastTrip, type TripSummary } from '@perisai/shared';
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { logAccess } from './access-log';
import { invoiceView, issueInvoice } from './invoices';
import { loadJobRecords } from './jobs';
import { loadPhoto, samplePhotoUrl, savePhoto, type StoredFile } from './storage';

const {
  jobs,
  bookings,
  users,
  crewProfiles,
  jobEvents,
  carReturns,
  returnPhotos,
  jobExpenses,
  invoices,
  tripRatings,
  preferredCrew,
  handovers,
} = schema;
const RETURN_SLOTS = ['front', 'rear', 'left', 'right'] as const;
type ReturnSlot = (typeof RETURN_SLOTS)[number];

type Fail = { ok: false; status: 400 | 403 | 404 | 409 | 413 | 415; code: string; message: string };
const fail = (status: Fail['status'], code: string, message: string): Fail => ({ ok: false, status, code, message });

async function blocked(db: Db, viewer: Viewer, code: string, what: string, ip?: string | null) {
  await logAccess(db, {
    viewer,
    action: 'blocked',
    outcome: 'blocked',
    entityType: 'job',
    entityId: code,
    summary: `Blocked: ${viewer.displayName} tried to ${what} on ${code}, not theirs`,
    ip,
  });
}

function expenseView(code: string, e: typeof jobExpenses.$inferSelect): ExpenseView {
  return {
    id: e.id,
    kind: e.kind,
    amount: e.amount,
    receiptPath: e.receiptPath ? `/api/v1/jobs/${code}/expenses/${e.id}/receipt` : null,
    at: e.createdAt.toISOString(),
  };
}

/**
 * Meet your driver and Trip complete, for the client who booked and for ops.
 * Crew profiles appear only once crew is assigned (the booking is confirmed).
 */
export async function tripSummary(
  db: Db,
  viewer: Viewer,
  code: string,
  ip?: string | null,
): Promise<{ ok: true; summary: TripSummary } | Fail> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (viewer.role === 'crew' || !canReadJob(viewer, job)) {
    await blocked(db, viewer, job.code, 'open the trip summary', ip);
    return fail(403, 'forbidden', 'This trip is not yours.');
  }
  const crewIds = job.crew.map((c) => c.id);
  const [profiles, ret, photos, expenses, [invoice], [rating], preferred, [completed]] = await Promise.all([
    crewIds.length
      ? db
          .select({ user: users, profile: crewProfiles })
          .from(crewProfiles)
          .innerJoin(users, eq(users.id, crewProfiles.userId))
          .where(inArray(users.id, crewIds))
      : Promise.resolve([]),
    db.select().from(carReturns).where(eq(carReturns.jobId, job.id)),
    db.select().from(returnPhotos).where(eq(returnPhotos.jobId, job.id)),
    db.select().from(jobExpenses).where(eq(jobExpenses.jobId, job.id)).orderBy(asc(jobExpenses.createdAt)),
    db.select().from(invoices).where(eq(invoices.jobId, job.id)),
    db.select().from(tripRatings).where(eq(tripRatings.jobId, job.id)),
    crewIds[0]
      ? db
          .select()
          .from(preferredCrew)
          .where(and(eq(preferredCrew.clientUserId, job.clientUserId), eq(preferredCrew.crewUserId, crewIds[0])))
      : Promise.resolve([]),
    db
      .select({ at: jobEvents.at })
      .from(jobEvents)
      .where(and(eq(jobEvents.jobId, job.id), eq(jobEvents.type, 'completed')))
      .orderBy(desc(jobEvents.at))
      .limit(1),
  ]);
  const [handover] = await db.select({ odometerKm: handovers.odometerKm, fuel: handovers.fuel }).from(handovers).where(eq(handovers.jobId, job.id));
  const r = ret[0];
  return {
    ok: true,
    summary: {
      code: job.code,
      status: job.status,
      service: job.service,
      mode: job.mode,
      startsAt: job.startsAt.toISOString(),
      endsAt: job.endsAt.toISOString(),
      completedAt: completed?.at.toISOString() ?? null,
      crew: crewIds
        .map((id) => profiles.find((p) => p.user.id === id))
        .filter((p): p is NonNullable<typeof p> => !!p)
        .map(({ user, profile }) => ({
          id: user.id,
          name: user.displayName,
          initials: initials(user.displayName),
          roleTitle: profile.roleTitle,
          bio: profile.bio,
          yearsSecurity: profile.yearsSecurity,
          yearsCompany: profile.yearsCompany,
          certifications: profile.certifications,
          languages: profile.languages,
        })),
      returnReport: r
        ? {
            photos: RETURN_SLOTS.map((slot) => photos.find((p) => p.slot === slot))
              .filter((p): p is NonNullable<typeof p> => !!p)
              .map((p) => ({
                slot: p.slot,
                takenAt: p.takenAt.toISOString(),
                path: `/api/v1/jobs/${job.code}/return-photos/${p.slot}?v=${p.takenAt.getTime()}`,
              })),
            odometerKm: r.odometerKm,
            fuel: r.fuel,
            fuelAtHandover: handover?.fuel ?? null,
            newMarks: r.newMarks,
            keysHandedAt: r.keysHandedAt.toISOString(),
            distanceKm: distanceDriven(handover?.odometerKm ?? null, r.odometerKm),
          }
        : null,
      expenses: expenses.map((e) => expenseView(job.code, e)),
      invoice: invoice ? invoiceView(invoice) : null,
      rating: rating?.stars ?? null,
      preferred: preferred.length > 0,
      coveredByPlan: job.mode === 'repeat',
    },
  };
}

/** Finished trips of the last 30 days for "My bookings", with their invoice status. */
export async function pastTrips(db: Db, viewer: Viewer, now = new Date()): Promise<PastTrip[]> {
  const rows = await db
    .select({ code: jobs.code, service: bookings.service, endsAt: jobs.endsAt, invoice: invoices })
    .from(jobs)
    .innerJoin(bookings, eq(bookings.id, jobs.bookingId))
    .leftJoin(invoices, eq(invoices.jobId, jobs.id))
    .where(
      and(
        eq(bookings.clientUserId, viewer.userId),
        eq(jobs.status, 'completed'),
        gte(jobs.endsAt, new Date(now.getTime() - 30 * 24 * 3_600_000)),
      ),
    )
    .orderBy(desc(jobs.endsAt))
    .limit(20);
  return rows.map((r) => ({
    code: r.code,
    service: r.service,
    completedAt: (r.invoice?.issuedAt ?? r.endsAt).toISOString(),
    invoice: r.invoice ? { number: r.invoice.number, status: r.invoice.status, total: r.invoice.total } : null,
  }));
}

/** Expenses on a job, for its crew, its client and ops. */
export async function listExpenses(db: Db, viewer: Viewer, code: string): Promise<{ ok: true; expenses: ExpenseView[] } | Fail> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (!canReadJob(viewer, job)) return fail(403, 'forbidden', 'This job is not yours.');
  const rows = await db.select().from(jobExpenses).where(eq(jobExpenses.jobId, job.id)).orderBy(asc(jobExpenses.createdAt));
  return { ok: true, expenses: rows.map((e) => expenseView(job.code, e)) };
}

const sniff = (b: Uint8Array) =>
  b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : null;
const MAX_BYTES = 4 * 1024 * 1024;

/** Crew add parking or a toll while a job is under way, with an optional receipt photo. */
export async function addExpense(
  db: Db,
  viewer: Viewer,
  code: string,
  input: { kind: 'parking' | 'toll'; amount: number; receipt?: Uint8Array },
  ip?: string | null,
): Promise<{ ok: true; expenses: ExpenseView[] } | Fail> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (!isAssignedCrew(viewer, job)) {
    await blocked(db, viewer, job.code, 'add an expense', ip);
    return fail(403, 'forbidden', 'This job is not assigned to you.');
  }
  if (!isLive(job.status)) return fail(409, 'wrong_status', 'Expenses are added while the job is under way.');
  if (!Number.isInteger(input.amount) || input.amount < 10 || input.amount > 100_000) {
    return fail(400, 'invalid_amount', 'Enter an amount between RM 0.10 and RM 1,000.');
  }
  let receiptPath: string | null = null;
  let receiptType: string | null = null;
  if (input.receipt?.byteLength) {
    if (input.receipt.byteLength > MAX_BYTES) return fail(413, 'too_large', 'This photo is too large.');
    receiptType = sniff(input.receipt);
    if (!receiptType) return fail(415, 'not_an_image', 'Send a JPEG or PNG photo.');
    receiptPath = `jobs/${job.id}/receipt-${Date.now()}-${randomBytes(6).toString('hex')}.${receiptType === 'image/png' ? 'png' : 'jpg'}`;
    await savePhoto(receiptPath, input.receipt, receiptType);
  }
  await db.insert(jobExpenses).values({ jobId: job.id, kind: input.kind, amount: input.amount, receiptPath, receiptType, addedBy: viewer.userId });
  return listExpenses(db, viewer, code);
}

/** One return photo (a retake replaces it), while the job is running. Assigned crew only. */
export async function uploadReturnPhoto(
  db: Db,
  viewer: Viewer,
  code: string,
  input: { slot: string; bytes: Uint8Array; takenAt?: Date; lat?: number; lng?: number },
  ip?: string | null,
): Promise<{ ok: true } | Fail> {
  if (!RETURN_SLOTS.includes(input.slot as ReturnSlot)) return fail(400, 'invalid_slot', 'Unknown photo position.');
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (!isAssignedCrew(viewer, job)) {
    await blocked(db, viewer, job.code, 'upload a return photo', ip);
    return fail(403, 'forbidden', 'This job is not assigned to you.');
  }
  if (!needsHandover(job) || job.status !== 'in_progress') return fail(409, 'wrong_status', 'Return photos are taken at the end of the job.');
  if (input.bytes.byteLength > MAX_BYTES) return fail(413, 'too_large', 'This photo is too large.');
  const type = sniff(input.bytes);
  if (!type) return fail(415, 'not_an_image', 'Send a JPEG or PNG photo.');
  const now = new Date();
  const storagePath = `jobs/${job.id}/return-${input.slot}-${now.getTime()}-${randomBytes(6).toString('hex')}.${type === 'image/png' ? 'png' : 'jpg'}`;
  await savePhoto(storagePath, input.bytes, type);
  const takenAt = input.takenAt && Math.abs(input.takenAt.getTime() - now.getTime()) < 15 * 60_000 ? input.takenAt : now;
  const values = { storagePath, contentType: type, bytes: input.bytes.byteLength, takenAt, lat: input.lat ?? null, lng: input.lng ?? null, uploadedBy: viewer.userId };
  await db
    .insert(returnPhotos)
    .values({ jobId: job.id, slot: input.slot as ReturnSlot, ...values })
    .onConflictDoUpdate({ target: [returnPhotos.jobId, returnPhotos.slot], set: values });
  return { ok: true };
}

/**
 * Crew give the car back: odometer, fuel and any new marks after the four
 * return photos. This completes the job and issues the invoice.
 */
export async function confirmCarReturn(
  db: Db,
  viewer: Viewer,
  code: string,
  input: { odometerKm: number; fuel: 'empty' | 'quarter' | 'half' | 'three_quarters' | 'full'; newMarks?: string },
  ip?: string | null,
  now = new Date(),
): Promise<{ ok: true } | Fail> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (!isAssignedCrew(viewer, job)) {
    await blocked(db, viewer, job.code, 'return the car', ip);
    return fail(403, 'forbidden', 'This job is not assigned to you.');
  }
  const photos = await db.select({ slot: returnPhotos.slot }).from(returnPhotos).where(eq(returnPhotos.jobId, job.id));
  const step = confirmReturn({ status: job.status, needsHandover: needsHandover(job) }, photos.length);
  if (!step.ok) {
    return fail(409, step.error, step.error === 'photos_missing' ? 'Take all four return photos first.' : 'This step does not fit where the job is now.');
  }
  await db.transaction(async (tx) => {
    await tx
      .insert(carReturns)
      .values({ jobId: job.id, odometerKm: input.odometerKm, fuel: input.fuel, newMarks: input.newMarks || null, keysHandedAt: now, confirmedBy: viewer.userId })
      .onConflictDoNothing();
    await tx.update(jobs).set({ status: 'completed' }).where(eq(jobs.id, job.id));
    await tx.insert(jobEvents).values({ jobId: job.id, type: 'completed', at: now, actorUserId: viewer.userId });
  });
  await issueInvoice(db, job, now);
  return { ok: true };
}

/** A return photo or receipt, for the assigned crew, the client and ops. */
export async function readJobFile(
  db: Db,
  viewer: Viewer,
  code: string,
  which: { returnSlot: string } | { expenseId: number },
  ip?: string | null,
): Promise<{ ok: true; file: StoredFile } | { ok: true; redirect: string } | Fail> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (!canReadJob(viewer, job)) {
    await blocked(db, viewer, job.code, 'open a photo', ip);
    return fail(403, 'forbidden', 'This photo is not yours to see.');
  }
  let path: string | null | undefined;
  if ('returnSlot' in which) {
    const [p] = await db
      .select({ path: returnPhotos.storagePath })
      .from(returnPhotos)
      .where(and(eq(returnPhotos.jobId, job.id), eq(returnPhotos.slot, which.returnSlot as ReturnSlot)));
    path = p?.path;
  } else {
    const [e] = await db
      .select({ path: jobExpenses.receiptPath })
      .from(jobExpenses)
      .where(and(eq(jobExpenses.jobId, job.id), eq(jobExpenses.id, which.expenseId)));
    path = e?.path;
  }
  if (!path) return fail(404, 'not_found', 'No photo here.');
  const sample = samplePhotoUrl(path);
  if (sample) return { ok: true, redirect: sample };
  const file = await loadPhoto(path);
  return file ? { ok: true, file } : fail(404, 'not_found', 'No photo here.');
}

/** The client rates a finished trip, once. Internal only: never shown on crew profiles. */
export async function rateTrip(db: Db, viewer: Viewer, code: string, input: { stars: number; comment?: string }): Promise<{ ok: true } | Fail> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (viewer.role !== 'client' || job.clientUserId !== viewer.userId) return fail(403, 'forbidden', 'Only the client rates the trip.');
  if (job.status !== 'completed') return fail(409, 'not_finished', 'Rate the trip once it is complete.');
  const [row] = await db
    .insert(tripRatings)
    .values({ jobId: job.id, clientUserId: viewer.userId, stars: input.stars, comment: input.comment || null })
    .onConflictDoNothing()
    .returning();
  return row ? { ok: true } : fail(409, 'already_rated', 'You have rated this trip.');
}

/** The client saves (or removes) the job's crew member as their preferred driver; matching favours them. */
export async function setPreferred(db: Db, viewer: Viewer, code: string, on: boolean): Promise<{ ok: true; preferred: boolean } | Fail> {
  const [job] = await loadJobRecords(db, eq(jobs.code, code));
  if (!job) return fail(404, 'not_found', 'No such job.');
  if (viewer.role !== 'client' || job.clientUserId !== viewer.userId) return fail(403, 'forbidden', 'Not your trip.');
  const crewId = job.crew[0]?.id;
  if (!crewId) return fail(409, 'no_crew', 'This trip has no crew yet.');
  if (on) {
    await db.insert(preferredCrew).values({ clientUserId: viewer.userId, crewUserId: crewId }).onConflictDoNothing();
  } else {
    await db.delete(preferredCrew).where(and(eq(preferredCrew.clientUserId, viewer.userId), eq(preferredCrew.crewUserId, crewId)));
  }
  return { ok: true, preferred: on };
}
