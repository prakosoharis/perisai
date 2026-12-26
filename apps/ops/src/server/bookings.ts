import 'server-only';
import { areas, brand, findArea, type ServiceRates } from '@perisai/config';
import { schema, type Db } from '@perisai/db';
import {
  crewNeeded,
  DEFAULT_REPEAT_WEEKS,
  estimateBooking,
  MAX_DAYS_AHEAD,
  MAX_REPEAT_WEEKS,
  MIN_LEAD_MINUTES,
  riderDetails,
  scheduleWindows,
  SINGLE_TRIP_HOURS,
  validateBooking,
  type BookingIssue,
  type Viewer,
} from '@perisai/rules';
import {
  klAt,
  type BookingOptions,
  type BookingRequest,
  type BookingSummary,
  type ClientRates,
  type PlaceInput,
  type ServiceKey,
} from '@perisai/shared';
import { and, asc, desc, eq, gte, inArray, ne, sql, type SQL } from 'drizzle-orm';

const { bookings, jobs, jobStops, jobCrew, users, clientPlaces, settings } = schema;

/** Current rates: the ops settings, or the brand defaults if none are saved. */
export async function readRates(db: Db): Promise<Record<ServiceKey, ServiceRates>> {
  const [row] = await db.select().from(settings).where(eq(settings.key, 'rates')).limit(1);
  return (row?.value as Record<ServiceKey, ServiceRates> | undefined) ?? brand.rates;
}

/** Drops what crew earn; the apps only ever see client prices. */
function clientRates(rates: Record<ServiceKey, ServiceRates>): Record<ServiceKey, ClientRates> {
  const out = {} as Record<ServiceKey, ClientRates>;
  for (const [service, { crewHourly: _crewHourly, ...rest }] of Object.entries(rates)) {
    out[service as ServiceKey] = rest;
  }
  return out;
}

export async function bookingOptions(db: Db, viewer: Viewer): Promise<BookingOptions> {
  const [rates, places] = await Promise.all([
    readRates(db),
    db
      .select({
        id: clientPlaces.id,
        label: clientPlaces.label,
        address: clientPlaces.address,
        area: clientPlaces.area,
      })
      .from(clientPlaces)
      .where(eq(clientPlaces.clientUserId, viewer.userId))
      .orderBy(asc(clientPlaces.seq)),
  ]);
  return {
    rates: clientRates(rates),
    places,
    rules: {
      minLeadMinutes: MIN_LEAD_MINUTES,
      maxDaysAhead: MAX_DAYS_AHEAD,
      maxRepeatWeeks: MAX_REPEAT_WEEKS,
      defaultRepeatWeeks: DEFAULT_REPEAT_WEEKS,
      singleTripHours: SINGLE_TRIP_HOURS,
    },
  };
}

interface ResolvedPlace {
  label: string | null;
  address: string;
  areaName: string;
  lat: number;
  lng: number;
}

/**
 * A saved place is taken from the database (only the client's own places count);
 * a typed address gets its area's centre as its map position.
 */
async function resolvePlaces(
  db: Db,
  viewer: Viewer,
  inputs: PlaceInput[],
): Promise<ResolvedPlace[]> {
  const ids = inputs.map((p) => p.placeId).filter((id): id is string => !!id);
  const saved = ids.length
    ? await db
        .select()
        .from(clientPlaces)
        .where(and(eq(clientPlaces.clientUserId, viewer.userId), inArray(clientPlaces.id, ids)))
    : [];
  return inputs.map((p) => {
    const own = p.placeId ? saved.find((s) => s.id === p.placeId) : undefined;
    const area = findArea(own?.area ?? p.area)!;
    if (own)
      return {
        label: own.label,
        address: own.address,
        areaName: area.name,
        lat: own.lat,
        lng: own.lng,
      };
    return {
      label: p.label || null,
      address: p.address,
      areaName: area.name,
      lat: area.lat,
      lng: area.lng,
    };
  });
}

/** The next job number from the job_code_seq sequence. */
async function nextJobNumber(tx: Pick<Db, 'execute'>): Promise<string> {
  const result: unknown = await tx.execute(sql`SELECT nextval('job_code_seq')::text AS n`);
  // node-postgres, Neon and PGlite all return { rows }.
  return (result as { rows: { n: string }[] }).rows[0]!.n;
}

function stopLabel(kind: 'pickup' | 'stop' | 'dropoff', place: ResolvedPlace, n: number): string {
  if (kind === 'pickup') return place.label ? `Pickup at ${place.label}` : 'Pickup';
  if (kind === 'dropoff') return place.label ?? 'Drop-off';
  return place.label ? `Stop ${n}, ${place.label}` : `Stop ${n}`;
}

/** Splits a total over the jobs so the job prices add up to it exactly. */
function splitPrice(total: number, count: number): number[] {
  const each = Math.floor(total / count);
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? total - each * (count - 1) : each,
  );
}

export type CreateBookingResult =
  { ok: true; created: boolean; booking: BookingSummary } | { ok: false; issues: BookingIssue[] };

/**
 * Creates a booking and its jobs (status "needs crew") for a client. The price
 * is computed here from the current rates; the app's estimate is only a preview.
 * Sending the same requestId again returns the first booking instead of a copy.
 */
export async function createBooking(
  db: Db,
  viewer: Viewer,
  req: BookingRequest,
  now = new Date(),
): Promise<CreateBookingResult> {
  const existing = await findByRequestId(db, viewer, req.requestId);
  if (existing) return { ok: true, created: false, booking: existing };

  const issues = validateBooking(
    req,
    now,
    areas.map((a) => a.key),
  );
  if (issues.length > 0) return { ok: false, issues };

  const rates = await readRates(db);
  const estimate = estimateBooking(req.service, req.schedule, rates);
  const windows = scheduleWindows(req.schedule);
  const rider = riderDetails(req);
  const { route, schedule } = req;
  const placeInputs = [route.pickup, ...route.stops, ...(route.dropoff ? [route.dropoff] : [])];
  const places = await resolvePlaces(db, viewer, placeInputs);
  const stops = places.map((place, i) => ({
    seq: i + 1,
    label: stopLabel(
      i === 0 ? 'pickup' : route.dropoff && i === places.length - 1 ? 'dropoff' : 'stop',
      place,
      i + 1,
    ),
    area: place.areaName,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
  }));
  const prices = splitPrice(estimate.total, windows.length);

  try {
    const bookingId = await db.transaction(async (tx) => {
      const [booking] = await tx
        .insert(bookings)
        .values({
          clientUserId: viewer.userId,
          service: req.service,
          mode: schedule.kind,
          rider: req.rider,
          passengerName: rider.passenger?.name ?? null,
          passengerPhone: rider.passenger?.phone ?? null,
          children: rider.children,
          femaleOfficerRequested: rider.femaleOfficer,
          note: req.note || null,
          recurrence:
            schedule.kind === 'repeat'
              ? {
                  from: schedule.from,
                  to: schedule.to,
                  weekdays: schedule.weekdays,
                  slots: schedule.slots,
                }
              : null,
          startsAt: windows[0]!.startsAt,
          endsAt: windows[windows.length - 1]!.endsAt,
          estimate: estimate.total,
          status: 'requested',
          requestId: req.requestId,
        })
        .returning({ id: bookings.id });

      for (const [i, w] of windows.entries()) {
        const n = await nextJobNumber(tx);
        const [job] = await tx
          .insert(jobs)
          .values({
            code: `J-${n.padStart(4, '0')}`,
            bookingId: booking!.id,
            startsAt: w.startsAt,
            endsAt: w.endsAt,
            status: 'needs_crew',
            pickupArea: stops[0]!.area,
            crewNeeded: crewNeeded(req.service),
            price: prices[i]!,
          })
          .returning({ id: jobs.id });
        await tx.insert(jobStops).values(stops.map((s) => ({ jobId: job!.id, ...s })));
      }
      return booking!.id;
    });
    const [booking] = await bookingSummaries(db, eq(bookings.id, bookingId), now);
    return { ok: true, created: true, booking: booking! };
  } catch (err) {
    // A second request with the same id that raced the first one.
    const raced = await findByRequestId(db, viewer, req.requestId);
    if (raced) return { ok: true, created: false, booking: raced };
    throw err;
  }
}

async function findByRequestId(
  db: Db,
  viewer: Viewer,
  requestId: string,
): Promise<BookingSummary | undefined> {
  const [found] = await bookingSummaries(
    db,
    and(eq(bookings.clientUserId, viewer.userId), eq(bookings.requestId, requestId)),
    new Date(),
  );
  return found;
}

/** The client's bookings that have not ended before today (Kuala Lumpur), soonest first. */
export async function listBookingsForClient(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<BookingSummary[]> {
  return bookingSummaries(
    db,
    and(
      eq(bookings.clientUserId, viewer.userId),
      ne(bookings.status, 'cancelled'),
      gte(bookings.endsAt, klAt(now, 0, '00:00')),
    ),
    now,
  );
}

async function bookingSummaries(
  db: Db,
  where: SQL | undefined,
  now: Date,
): Promise<BookingSummary[]> {
  const rows = await db.select().from(bookings).where(where).orderBy(asc(bookings.startsAt));
  if (rows.length === 0) return [];
  const ids = rows.map((b) => b.id);
  const jobRows = await db
    .select({
      id: jobs.id,
      bookingId: jobs.bookingId,
      code: jobs.code,
      startsAt: jobs.startsAt,
      endsAt: jobs.endsAt,
      status: jobs.status,
      pickupArea: jobs.pickupArea,
    })
    .from(jobs)
    .where(inArray(jobs.bookingId, ids))
    .orderBy(asc(jobs.startsAt));
  const nextJobs = new Map<string, (typeof jobRows)[number]>();
  for (const j of jobRows) {
    if (
      !nextJobs.has(j.bookingId) &&
      j.endsAt.getTime() >= now.getTime() &&
      j.status !== 'cancelled'
    ) {
      nextJobs.set(j.bookingId, j);
    }
  }
  const nextIds = [...nextJobs.values()].map((j) => j.id);
  const crew = nextIds.length
    ? await db
        .select({ jobId: jobCrew.jobId, name: users.displayName })
        .from(jobCrew)
        .innerJoin(users, eq(users.id, jobCrew.crewUserId))
        .where(inArray(jobCrew.jobId, nextIds))
    : [];

  return rows.map((b) => {
    const own = jobRows.filter((j) => j.bookingId === b.id);
    const next = nextJobs.get(b.id);
    return {
      id: b.id,
      service: b.service,
      mode: b.mode,
      rider: b.rider,
      status: b.status,
      startsAt: b.startsAt.toISOString(),
      endsAt: b.endsAt.toISOString(),
      estimate: b.estimate,
      pickupArea: own[0]?.pickupArea ?? '',
      jobCount: own.length,
      next: next
        ? {
            code: next.code,
            startsAt: next.startsAt.toISOString(),
            endsAt: next.endsAt.toISOString(),
            status: next.status,
            crew: crew.filter((c) => c.jobId === next.id).map((c) => c.name),
          }
        : null,
      createdAt: b.createdAt.toISOString(),
    };
  });
}

/** For the dashboard: bookings waiting for crew, newest first, with the client's display name. */
export async function listRequestedBookings(db: Db, now = new Date()) {
  const rows = await db
    .select({ booking: bookings, client: users.displayName })
    .from(bookings)
    .innerJoin(users, eq(users.id, bookings.clientUserId))
    .where(and(eq(bookings.status, 'requested'), gte(bookings.endsAt, now)))
    .orderBy(desc(bookings.createdAt))
    .limit(20);
  if (rows.length === 0) return [];
  const firstJobs = await db
    .select({
      bookingId: jobs.bookingId,
      code: jobs.code,
      pickupArea: jobs.pickupArea,
      startsAt: jobs.startsAt,
    })
    .from(jobs)
    .where(
      inArray(
        jobs.bookingId,
        rows.map((r) => r.booking.id),
      ),
    )
    .orderBy(asc(jobs.startsAt));
  return rows.map(({ booking, client }) => {
    const own = firstJobs.filter((j) => j.bookingId === booking.id);
    return {
      id: booking.id,
      firstCode: own[0]?.code ?? '',
      jobCount: own.length,
      client: booking.clientAlias ?? client,
      service: booking.service,
      mode: booking.mode,
      rider: booking.rider,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      pickupArea: own[0]?.pickupArea ?? '',
      estimate: booking.estimate,
      createdAt: booking.createdAt,
    };
  });
}
