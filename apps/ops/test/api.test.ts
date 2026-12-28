import { schema, seedDemo, demoEmail, stableId } from '@perisai/db';
import { runMigrations } from '@perisai/db/migrate';
import { addDays, klAt, klDateString, type BookingOptions, type BookingSummary } from '@perisai/shared';
import { and, desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as health } from '@/app/api/v1/health/route';
import { POST as loginRoute } from '@/app/api/v1/auth/login/route';
import { POST as logoutRoute } from '@/app/api/v1/auth/logout/route';
import { GET as me } from '@/app/api/v1/me/route';
import { GET as listJobs } from '@/app/api/v1/jobs/route';
import { GET as getJob } from '@/app/api/v1/jobs/[id]/route';
import { GET as getBookingOptions } from '@/app/api/v1/booking-options/route';
import { DELETE as unassignRoute, POST as assignRoute } from '@/app/api/v1/jobs/[id]/assign/route';
import { GET as getMatches } from '@/app/api/v1/jobs/[id]/matches/route';
import { POST as progressRoute } from '@/app/api/v1/jobs/[id]/progress/route';
import { POST as handoverRoute } from '@/app/api/v1/jobs/[id]/handover/route';
import { GET as getPhoto, PUT as putPhoto } from '@/app/api/v1/jobs/[id]/photos/[slot]/route';
import { POST as dutyRoute } from '@/app/api/v1/me/duty/route';
import { POST as locationRoute } from '@/app/api/v1/me/location/route';
import { GET as liveRoute } from '@/app/api/v1/jobs/[id]/live/route';
import { POST as shareRoute } from '@/app/api/v1/jobs/[id]/share/route';
import { DELETE as stopSimRoute, POST as simRoute } from '@/app/api/v1/jobs/[id]/simulation/route';
import { GET as sharedRoute } from '@/app/api/v1/share/[token]/route';
import { POST as raiseSosRoute } from '@/app/api/v1/sos/route';
import { GET as mySosRoute } from '@/app/api/v1/sos/mine/route';
import { POST as cancelSosRoute } from '@/app/api/v1/sos/[id]/cancel/route';
import { POST as ackSosRoute } from '@/app/api/v1/sos/[id]/acknowledge/route';
import { POST as resolveSosRoute } from '@/app/api/v1/sos/[id]/resolve/route';
import { GET as noticesRoute, POST as readNoticesRoute } from '@/app/api/v1/me/notifications/route';
import { openSosAlerts } from '@/server/sos';
import { GET as exportLogRoute } from '@/app/api/v1/audit/export/route';
import { resetDemo } from '@/server/demo';
import { GET as summaryRoute } from '@/app/api/v1/jobs/[id]/summary/route';
import { POST as expenseRoute } from '@/app/api/v1/jobs/[id]/expenses/route';
import { PUT as returnPhotoRoute } from '@/app/api/v1/jobs/[id]/return-photos/[slot]/route';
import { POST as returnRoute } from '@/app/api/v1/jobs/[id]/return/route';
import { POST as ratingRoute } from '@/app/api/v1/jobs/[id]/rating/route';
import { POST as preferredRoute } from '@/app/api/v1/jobs/[id]/preferred/route';
import { POST as pdfLinkRoute } from '@/app/api/v1/invoices/[id]/pdf-link/route';
import { GET as pdfRoute } from '@/app/api/v1/invoices/[id]/pdf/route';
import { POST as payRoute } from '@/app/api/v1/invoices/[id]/pay/route';
import { GET as listBookings, POST as postBooking } from '@/app/api/v1/bookings/route';
import { getDbHandle } from '@/server/db';
import type { AppNotification, JobView, LiveTrip, SharedTrip, SosStatus, TripSummary } from '@perisai/shared';
import { randomUUID } from 'node:crypto';

const PASSWORD = 'test-password-1';
// The demo day, as the dashboard design shows it: today at 14:20 in Kuala Lumpur.
const DEMO_NOW = klAt(new Date(), 0, '14:20');
const db = () => getDbHandle().db;

function req(path: string, init: RequestInit & { token?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.token) headers.set('Authorization', `Bearer ${init.token}`);
  return new Request(`http://localhost${path}`, { ...init, headers });
}

async function signIn(key: string, app: 'client' | 'crew' | 'ops'): Promise<string> {
  const res = await loginRoute(
    req('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: demoEmail(key), password: PASSWORD, app }),
    }),
  );
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}

async function openJob(token: string, code: string, query = '') {
  const res = await getJob(req(`/api/v1/jobs/${code}${query}`, { token }), {
    params: Promise.resolve({ id: code }),
  });
  return { status: res.status, body: (await res.json()) as { job: JobView; error?: { code: string } } };
}

async function lastLog() {
  const [row] = await db().select().from(schema.accessLog).orderBy(desc(schema.accessLog.id)).limit(1);
  return row!;
}

const tokens: Record<string, string> = {};

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(DEMO_NOW);
  await runMigrations(getDbHandle());
  await seedDemo(db(), { now: DEMO_NOW, password: PASSWORD });
  tokens.aisyah = await signIn('aisyah', 'ops');
  tokens.sofia = await signIn('sofia', 'client');
  tokens.lim = await signIn('lim', 'client');
  for (const key of ['hafiz', 'daniel', 'nurul', 'faizal', 'rahman', 'kumar']) tokens[key] = await signIn(key, 'crew');
});

beforeEach(() => {
  vi.setSystemTime(DEMO_NOW);
});

afterAll(async () => {
  vi.useRealTimers();
  await getDbHandle().close();
});

describe('health', () => {
  it('reports the database is reachable', async () => {
    const res = await health();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });
});

describe('sign-in', () => {
  it('rejects a wrong password and logs the attempt', async () => {
    const res = await loginRoute(
      req('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail('sofia'), password: 'nope', app: 'client' }),
      }),
    );
    expect(res.status).toBe(401);
    expect(await lastLog()).toMatchObject({ action: 'login_failed', outcome: 'blocked' });
  });

  it('keeps each role in its own app', async () => {
    const res = await loginRoute(
      req('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail('hafiz'), password: PASSWORD, app: 'client' }),
      }),
    );
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('wrong_app');
  });

  it('rejects malformed requests', async () => {
    const res = await loginRoute(req('/api/v1/auth/login', { method: 'POST', body: '{"email":1}' }));
    expect(res.status).toBe(400);
  });

  it('stores only a hash of the session token', async () => {
    const rows = await db().select().from(schema.sessions);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => Object.values(tokens).includes(r.tokenHash))).toBe(false);
  });

  it('returns the signed-in user with a masked phone', async () => {
    const res = await me(req('/api/v1/me', { token: tokens.hafiz }));
    const { user } = (await res.json()) as { user: Record<string, unknown> };
    expect(user).toMatchObject({ role: 'crew', displayName: 'Hafiz R.', crewCode: 'P-0231', onDuty: true });
    expect(user.phoneMasked).toBe('+60 •• ••• ••31');
  });

  it('requires a session', async () => {
    expect((await me(req('/api/v1/me'))).status).toBe(401);
    expect((await me(req('/api/v1/me', { token: 'made-up' }))).status).toBe(401);
    expect((await listJobs(req('/api/v1/jobs'))).status).toBe(401);
  });

  it('signs out by revoking the token', async () => {
    const token = await signIn('sofia', 'client');
    expect((await logoutRoute(req('/api/v1/auth/logout', { method: 'POST', token }))).status).toBe(200);
    expect((await me(req('/api/v1/me', { token }))).status).toBe(401);
  });

  it('accepts the dashboard cookie on reads', async () => {
    const res = await me(req('/api/v1/me', { headers: { cookie: `perisai_session=${tokens.aisyah}` } }));
    expect(res.status).toBe(200);
  });
});

describe('job lists are scoped on the server', () => {
  async function codes(token: string) {
    const res = await listJobs(req('/api/v1/jobs', { token }));
    const { jobs } = (await res.json()) as { jobs: JobView[] };
    return jobs;
  }

  it('gives ops every job', async () => {
    expect((await codes(tokens.aisyah!)).map((j) => j.code)).toHaveLength(9);
  });

  it('gives a client only their own bookings, without internal tags', async () => {
    const jobs = await codes(tokens.sofia!);
    expect(jobs.map((j) => j.code)).toEqual(['J-0509']);
    expect(jobs[0]!.tags).toBeUndefined();
  });

  it('gives crew only their own jobs, without addresses', async () => {
    const jobs = await codes(tokens.hafiz!);
    expect(jobs.map((j) => j.code)).toEqual(['J-0509']);
    expect(jobs[0]!.stops.every((s) => s.address === null)).toBe(true);
    expect((await codes(tokens.daniel!)).map((j) => j.code)).toEqual(['J-0518']);
  });
});

describe('crew can open only their own jobs', () => {
  it('blocks and logs an attempt to open another job', async () => {
    const { status, body } = await openJob(tokens.daniel!, 'J-0501');
    expect(status).toBe(403);
    expect(body.error?.code).toBe('forbidden');
    expect(await lastLog()).toMatchObject({
      action: 'blocked',
      outcome: 'blocked',
      entityId: 'J-0501',
      summary: 'Blocked: Daniel T. tried to open J-0501, not his job',
    });
  });

  it('blocks a client from another client’s booking', async () => {
    const { status } = await openJob(tokens.lim!, 'J-0509');
    expect(status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', entityId: 'J-0509' });
  });

  it('returns 404 for a job that does not exist', async () => {
    expect((await openJob(tokens.aisyah!, 'J-9999')).status).toBe(404);
  });
});

describe('route unlocks at T-2h', () => {
  it('shows only the pickup area before the unlock', async () => {
    vi.setSystemTime(klAt(DEMO_NOW, 0, '07:59'));
    const { body } = await openJob(tokens.hafiz!, 'J-0509');
    expect(body.job.routeLocked).toBe(true);
    expect(body.job.stops).toEqual([]);
    expect(body.job.pickupArea).toBe('Damansara Heights');
    expect(JSON.stringify(body)).not.toContain('Jalan Batai');
  });

  it('shows the full route from T-2h and logs the address view once', async () => {
    vi.setSystemTime(klAt(DEMO_NOW, 0, '08:00'));
    const before = (await db().select().from(schema.accessLog).where(eq(schema.accessLog.action, 'address_view'))).length;
    const { body } = await openJob(tokens.hafiz!, 'J-0509');
    await openJob(tokens.hafiz!, 'J-0509'); // polling again does not add a second line
    expect(body.job.routeLocked).toBe(false);
    expect(body.job.stops[0]!.address).toBe('18 Jalan Batai, Damansara Heights');
    const after = await db().select().from(schema.accessLog).where(eq(schema.accessLog.action, 'address_view'));
    expect(after.length).toBe(before + 1);
    expect(after.at(-1)!.summary).toBe('Hafiz R. viewed the route and addresses for J-0509');
  });

  it("keeps tomorrow's job locked today", async () => {
    const { body } = await openJob(tokens.faizal!, 'J-0520');
    expect(body.job.routeLocked).toBe(true);
    expect(body.job.stops).toEqual([]);
  });
});

describe("children's details", () => {
  it('are shown to the assigned crew member', async () => {
    const { body } = await openJob(tokens.nurul!, 'J-0501');
    expect(body.job.children?.map((c) => c.name)).toEqual(['Ethan Lim', 'Chloe Lim']);
  });

  it('are hidden from ops until revealed, and the reveal is logged', async () => {
    const hidden = await openJob(tokens.aisyah!, 'J-0501');
    expect(hidden.body.job.children).toBeNull();
    expect(hidden.body.job.childrenCount).toBe(2);

    const shown = await openJob(tokens.aisyah!, 'J-0501', '?reveal=children');
    expect(shown.body.job.children).toHaveLength(2);
    const log = await db().select().from(schema.accessLog).where(eq(schema.accessLog.action, 'children_reveal'));
    expect(log.at(-1)!.summary).toBe("Aisyah opened the children's details on J-0501");
  });
});

describe('hidden client names', () => {
  it('show the alias to crew and ops', async () => {
    expect((await openJob(tokens.rahman!, 'J-0507')).body.job.clientLabel).toBe('VIP-07');
    expect((await openJob(tokens.aisyah!, 'J-0507')).body.job.clientLabel).toBe('VIP-07');
  });

  it('can be revealed by ops only, with a log line', async () => {
    const { body } = await openJob(tokens.aisyah!, 'J-0507', '?reveal=client');
    expect(body.job.clientLabel).toBe('Nadia Rahman');
    const reveals = await db().select().from(schema.accessLog).where(eq(schema.accessLog.action, 'client_name_reveal'));
    expect(reveals).toHaveLength(1);

    const crewTry = await openJob(tokens.rahman!, 'J-0507', '?reveal=client');
    expect(crewTry.body.job.clientLabel).toBe('VIP-07');
  });
});

describe('phone numbers', () => {
  it('are never sent unmasked', async () => {
    const raw = ['345 6789', '3456789', '2218 4410', '22184410', '1024 5566', '10245566'];
    for (const [key, code] of [
      ['aisyah', 'J-0512'],
      ['aisyah', 'J-0516'],
      ['sofia', 'J-0509'],
      ['hafiz', 'J-0509'],
    ] as const) {
      const text = JSON.stringify((await openJob(tokens[key]!, code)).body);
      for (const r of raw) expect(text).not.toContain(r);
    }
  });
});

describe('booking', () => {
  const tomorrow = () => addDays(klDateString(DEMO_NOW), 1);
  const book = async (token: string, body: Record<string, unknown>) => {
    const res = await postBooking(req('/api/v1/bookings', { method: 'POST', token, body: JSON.stringify(body) }));
    return {
      status: res.status,
      body: (await res.json()) as { booking: BookingSummary; issues?: { code: string }[] },
    };
  };
  const hourly = (overrides: Record<string, unknown> = {}) => ({
    requestId: randomUUID(),
    service: 'private_driver',
    rider: 'me',
    schedule: { kind: 'hourly', date: tomorrow(), start: '10:00', end: '15:00' },
    route: { pickup: { address: '18 Jalan Batai', area: 'damansara-heights' } },
    ...overrides,
  });
  const jobsOf = (bookingId: string) =>
    db().select().from(schema.jobs).where(eq(schema.jobs.bookingId, bookingId)).orderBy(schema.jobs.startsAt);

  it('gives the client rates without crew pay, and their saved places', async () => {
    const res = await getBookingOptions(req('/api/v1/booking-options', { token: tokens.sofia }));
    const body = (await res.json()) as BookingOptions;
    expect(res.status).toBe(200);
    expect(body.rates.private_driver).toEqual({
      hourly: 8000,
      minimumHours: 3,
      overtimeHourly: 10000,
      singleTrip: 18000,
      repeatPerDay: 8000,
    });
    expect(JSON.stringify(body)).not.toContain('crewHourly');
    expect(body.places.map((p) => p.label)).toEqual(['Home', 'Office', 'School']);
    const crew = await getBookingOptions(req('/api/v1/booking-options', { token: tokens.hafiz }));
    expect(crew.status).toBe(403);
  });

  it('creates a booking with jobs waiting for crew, priced on the server', async () => {
    const res = await book(tokens.sofia, { ...hourly(), estimate: 1, price: 1 });
    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      status: 'requested',
      estimate: 40_000,
      jobCount: 1,
      pickupArea: 'Damansara Heights',
    });
    expect(res.body.booking.next).toMatchObject({ status: 'needs_crew', crew: [] });
    const [job] = await jobsOf(res.body.booking.id);
    expect(job).toMatchObject({
      status: 'needs_crew',
      price: 40_000,
      crewNeeded: 1,
      pickupArea: 'Damansara Heights',
    });
    expect(job!.code).toMatch(/^J-05\d\d$/);
  });

  it('shows the new booking to ops and to the client', async () => {
    const res = await book(tokens.sofia, hourly());
    const code = res.body.booking.next!.code;
    const ops = (await (await listJobs(req('/api/v1/jobs', { token: tokens.aisyah }))).json()) as {
      jobs: JobView[];
    };
    expect(ops.jobs.find((j) => j.code === code)).toMatchObject({
      status: 'needs_crew',
      clientLabel: 'Sofia A.',
    });
    const mine = await (await listBookings(req('/api/v1/bookings', { token: tokens.sofia }))).json();
    expect((mine as { bookings: BookingSummary[] }).bookings.some((b) => b.id === res.body.booking.id)).toBe(true);
  });

  it('does not book twice when the same request is sent again', async () => {
    const body = hourly();
    const first = await book(tokens.sofia, body);
    const again = await book(tokens.sofia, body);
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body.booking.id).toBe(first.body.booking.id);
    const rows = await db().select().from(schema.bookings).where(eq(schema.bookings.requestId, body.requestId));
    expect(rows).toHaveLength(1);
  });

  it('lets only clients book, and logs the blocked attempt', async () => {
    expect((await book(tokens.hafiz, hourly())).status).toBe(403);
    expect(await lastLog()).toMatchObject({
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'booking',
    });
    expect((await book(tokens.aisyah, hourly())).status).toBe(403);
  });

  it('refuses bookings that break a rule, and malformed ones', async () => {
    const soon = await book(
      tokens.sofia,
      hourly({
        schedule: { kind: 'hourly', date: klDateString(DEMO_NOW), start: '14:45', end: '18:00' },
      }),
    );
    expect(soon.status).toBe(422);
    expect(soon.body.issues).toEqual([{ field: 'schedule', code: 'too_soon' }]);
    const bad = await book(tokens.sofia, { ...hourly(), service: 'helicopter' });
    expect(bad.status).toBe(422);
  });

  it('turns a repeat plan into one job per slot per day, with codes in sequence', async () => {
    const from = tomorrow();
    const res = await book(tokens.sofia, {
      ...hourly(),
      schedule: {
        kind: 'repeat',
        from,
        to: addDays(from, 6),
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        slots: [
          { start: '07:00', end: '08:00' },
          { start: '13:30', end: '14:30' },
        ],
      },
      route: {
        pickup: { address: 'Home', area: 'damansara-heights' },
        stops: [],
        dropoff: { address: 'Office', area: 'klcc' },
      },
    });
    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({ mode: 'repeat', jobCount: 14, estimate: 7 * 8000 });
    const jobs = await jobsOf(res.body.booking.id);
    const numbers = jobs.map((j) => Number(j.code.slice(2)));
    expect(numbers).toEqual(numbers.map((_, i) => numbers[0]! + i));
    expect(jobs.reduce((sum, j) => sum + j.price, 0)).toBe(7 * 8000);
  });

  it("uses a saved place only when it is the client's own", async () => {
    const [limPlace] = await db()
      .select()
      .from(schema.clientPlaces)
      .where(eq(schema.clientPlaces.label, 'Home'))
      .orderBy(schema.clientPlaces.seq)
      .offset(1);
    const res = await book(
      tokens.sofia,
      hourly({
        route: {
          pickup: { placeId: limPlace!.id, address: 'Lobby, Pavilion KL', area: 'bukit-bintang' },
        },
      }),
    );
    expect(res.status).toBe(201);
    const [job] = await jobsOf(res.body.booking.id);
    const stops = await db().select().from(schema.jobStops).where(eq(schema.jobStops.jobId, job!.id));
    expect(stops[0]).toMatchObject({
      address: 'Lobby, Pavilion KL',
      area: 'Bukit Bintang',
      label: 'Pickup',
    });
  });

  it("keeps children's details for the client and hides them from ops", async () => {
    const res = await book(
      tokens.sofia,
      hourly({
        rider: 'children',
        children: [{ name: 'Aina', school: 'Kiara Hills International School' }],
        femaleOfficer: true,
      }),
    );
    expect(res.status).toBe(201);
    const code = res.body.booking.next!.code;
    const asOps = await openJob(tokens.aisyah, code);
    expect(asOps.body.job).toMatchObject({ children: null, childrenCount: 1 });
    const asClient = await openJob(tokens.sofia, code);
    expect(asClient.body.job.children).toEqual([{ name: 'Aina', school: 'Kiara Hills International School' }]);
  });

  it('sends two crew on a secure escort', async () => {
    const res = await book(tokens.sofia, hourly({ service: 'secure_escort' }));
    const [job] = await jobsOf(res.body.booking.id);
    expect(job!.crewNeeded).toBe(2);
    expect(res.body.booking.estimate).toBe(5 * 16_000);
  });
});

describe('assigning crew', () => {
  type Matches = { matches: { id: string; displayName: string; score: number }[]; excluded: { crewId: string; reason: string }[]; checked: number };
  const matchesFor = async (code: string, token = tokens.aisyah) => {
    const res = await getMatches(req(`/api/v1/jobs/${code}/matches`, { token }), { params: Promise.resolve({ id: code }) });
    return { status: res.status, body: (await res.json()) as Matches };
  };
  const change = async (route: typeof assignRoute, code: string, crewId: string, token = tokens.aisyah) => {
    const res = await route(req(`/api/v1/jobs/${code}/assign`, { method: 'POST', token, body: JSON.stringify({ crewId }) }), {
      params: Promise.resolve({ id: code }),
    });
    return { status: res.status, body: (await res.json()) as { assigned: string[]; skipped: string[]; error?: { code: string } } };
  };
  const jobByCode = async (code: string) => {
    const [row] = await db().select({ job: schema.jobs, booking: schema.bookings }).from(schema.jobs)
      .innerJoin(schema.bookings, eq(schema.bookings.id, schema.jobs.bookingId)).where(eq(schema.jobs.code, code));
    return row!;
  };
  const crewOn = (jobId: string) => db().select().from(schema.jobCrew).where(eq(schema.jobCrew.jobId, jobId));
  const tomorrow = () => addDays(klDateString(DEMO_NOW), 1);
  const book = async (body: Record<string, unknown>) => {
    const res = await postBooking(req('/api/v1/bookings', { method: 'POST', token: tokens.sofia, body: JSON.stringify({ requestId: randomUUID(), ...body }) }));
    return ((await res.json()) as { booking: BookingSummary }).booking;
  };

  it('ranks crew for J-0516: Mandarin speakers first, the rest left out with a reason', async () => {
    const { status, body } = await matchesFor('J-0516');
    expect(status).toBe(200);
    expect(body.matches.length).toBeGreaterThanOrEqual(3);
    const top3 = body.matches.slice(0, 3).map((m) => m.displayName);
    expect(top3).toEqual(expect.arrayContaining(['Daniel T.', 'Siti N.']));
    expect(body.matches[0]!.score).toBeGreaterThan(body.matches[2]!.score);
    expect(body.excluded.some((e) => e.reason === 'off_duty')).toBe(true);
    expect((await matchesFor('J-0516', tokens.hafiz)).status).toBe(403);
  });

  it('lets ops assign: the job is scheduled, the booking confirmed and the crew member paid by the hour', async () => {
    const res = await change(assignRoute, 'J-0516', stableId('daniel'));
    expect(res.status).toBe(200);
    expect(res.body.assigned).toEqual(['J-0516']);
    const { job, booking } = await jobByCode('J-0516');
    expect(job.status).toBe('scheduled');
    expect(booking.status).toBe('confirmed');
    const [seat] = await crewOn(job.id);
    expect(seat).toMatchObject({ crewUserId: stableId('daniel'), pay: Math.round(1.5 * 3500), assignedBy: stableId('aisyah') });
  });

  it('shows the job in the crew app of the person assigned', async () => {
    const list = (await (await listJobs(req('/api/v1/jobs', { token: tokens.daniel }))).json()) as { jobs: JobView[] };
    expect(list.jobs.map((j) => j.code)).toContain('J-0516');
  });

  it('refuses a second person once the job has its crew', async () => {
    const res = await change(assignRoute, 'J-0516', stableId('siti'));
    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('full');
  });

  it('undoes an assignment until the job starts', async () => {
    const res = await change(unassignRoute, 'J-0516', stableId('daniel'));
    expect(res.status).toBe(200);
    const { job, booking } = await jobByCode('J-0516');
    expect(job.status).toBe('needs_crew');
    expect(booking.status).toBe('requested');
    expect(await crewOn(job.id)).toHaveLength(0);
  });

  it('refuses crew who may not take the job', async () => {
    const [offDuty] = await db().select().from(schema.crewProfiles).where(eq(schema.crewProfiles.onDuty, false)).limit(1);
    const res = await change(assignRoute, 'J-0516', offDuty!.userId);
    expect(res.status).toBe(422);
    expect(res.body.error?.code).toBe('off_duty');
  });

  it('lets only ops change crew, and logs the attempt', async () => {
    expect((await change(assignRoute, 'J-0516', stableId('daniel'), tokens.daniel)).status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', outcome: 'blocked', entityId: 'J-0516' });
    expect((await change(assignRoute, 'J-0516', stableId('daniel'), tokens.sofia)).status).toBe(403);
  });

  it('keeps a job that has started with its crew', async () => {
    const res = await change(unassignRoute, 'J-0509', stableId('hafiz'));
    expect(res.status).toBe(409);
  });

  it('puts the same person on the whole repeat plan for children', async () => {
    const from = tomorrow();
    const booking = await book({
      service: 'private_driver',
      rider: 'children',
      children: [{ name: 'Aina', school: 'Kiara Hills International School' }],
      schedule: { kind: 'repeat', from, to: addDays(from, 6), weekdays: [1, 2, 3, 4, 5, 6, 7], slots: [{ start: '07:00', end: '07:45' }] },
      route: { pickup: { address: 'Home', area: 'damansara-heights' }, stops: [], dropoff: { address: 'School', area: 'mont-kiara' } },
    });
    const code = booking.next!.code;
    const { body } = await matchesFor(code);
    expect(body.excluded.some((e) => e.reason === 'not_cleared_for_children')).toBe(true);
    const pick = body.matches[0]!;
    const res = await change(assignRoute, code, pick.id);
    expect(res.status).toBe(200);
    expect(res.body.assigned.length + res.body.skipped.length).toBe(7);
    const rows = await db().select().from(schema.jobs).where(eq(schema.jobs.bookingId, booking.id));
    const seats = await db().select().from(schema.jobCrew).where(eq(schema.jobCrew.crewUserId, pick.id));
    expect(rows.filter((r) => r.status === 'scheduled')).toHaveLength(res.body.assigned.length);
    expect(seats.filter((s) => rows.some((r) => r.id === s.jobId))).toHaveLength(res.body.assigned.length);
  });

  it('needs two crew on a secure escort before it is scheduled', async () => {
    const booking = await book({
      service: 'secure_escort',
      rider: 'me',
      schedule: { kind: 'hourly', date: addDays(klDateString(DEMO_NOW), 2), start: '09:00', end: '13:00' },
      route: { pickup: { address: 'Showroom', area: 'bukit-bintang' } },
    });
    const code = booking.next!.code;
    const first = (await matchesFor(code)).body.matches[0]!;
    await change(assignRoute, code, first.id);
    expect((await jobByCode(code)).job.status).toBe('needs_crew');
    const next = (await matchesFor(code)).body;
    expect(next.matches.some((m) => m.id === first.id)).toBe(false);
    await change(assignRoute, code, next.matches[0]!.id);
    const after = await jobByCode(code);
    expect(after.job.status).toBe('scheduled');
    expect(after.booking.status).toBe('confirmed');
    const seats = await db().select().from(schema.jobCrew).where(and(eq(schema.jobCrew.jobId, after.job.id)));
    expect(seats).toHaveLength(2);
  });
});

describe('crew app: job flow, car handover and photos', () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
  const progress = async (token: string, code: string, action: string) => {
    const res = await progressRoute(req(`/api/v1/jobs/${code}/progress`, { method: 'POST', token, body: JSON.stringify({ action }) }), {
      params: Promise.resolve({ id: code }),
    });
    return { status: res.status, body: (await res.json()) as { job: JobView; error?: { code: string } } };
  };
  const upload = async (token: string, code: string, slot: string, bytes: Uint8Array = JPEG) => {
    const form = new FormData();
    form.set('photo', new Blob([bytes], { type: 'image/jpeg' }), `${slot}.jpg`);
    form.set('lat', '3.1517');
    form.set('lng', '101.662');
    const res = await putPhoto(req(`/api/v1/jobs/${code}/photos/${slot}`, { method: 'PUT', token, body: form }), {
      params: Promise.resolve({ id: code, slot }),
    });
    return { status: res.status, body: (await res.json()) as { error?: { code: string } } };
  };
  const photo = async (token: string, code: string, slot: string) =>
    getPhoto(req(`/api/v1/jobs/${code}/photos/${slot}`, { token }), { params: Promise.resolve({ id: code, slot }) });
  const confirm = async (token: string, code: string) => {
    const res = await handoverRoute(
      req(`/api/v1/jobs/${code}/handover`, { method: 'POST', token, body: JSON.stringify({ odometerKm: 41_250, fuel: 'half', marks: 'Dent on the left door' }) }),
      { params: Promise.resolve({ id: code }) },
    );
    return { status: res.status, body: (await res.json()) as { job: JobView; error?: { code: string } } };
  };

  it("gives J-0509 its timeline and handover photos, to the client and the assigned crew", async () => {
    const asSofia = await openJob(tokens.sofia, 'J-0509');
    expect(asSofia.body.job.events.map((e) => e.type)).toEqual(['on_the_way', 'arrived', 'handover_started', 'handover_confirmed', 'checked_in']);
    expect(asSofia.body.job.handover).toMatchObject({ odometerKm: 31_870, fuel: 'full' });
    expect(asSofia.body.job.handover!.photos).toHaveLength(6);
    // Seeded jobs point at the public sample drawings; real photos are streamed from private storage.
    for (const token of [tokens.sofia, tokens.hafiz, tokens.aisyah]) {
      const res = await photo(token, 'J-0509', 'rear');
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe('/sample-photos/rear.jpg');
    }
  });

  it('refuses handover photos to anyone else, and logs it', async () => {
    expect((await photo(tokens.daniel, 'J-0509', 'front')).status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', entityId: 'J-0509' });
    expect((await photo(tokens.lim, 'J-0509', 'front')).status).toBe(403);
  });

  it('lets only the assigned crew member move a job on', async () => {
    const res = await progress(tokens.daniel, 'J-0509', 'complete');
    expect(res.status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', outcome: 'blocked', entityId: 'J-0509' });
    expect((await progress(tokens.sofia, 'J-0509', 'complete')).status).toBe(403);
  });

  it('keeps "on my way" closed until two hours before the start', async () => {
    const res = await progress(tokens.faizal, 'J-0520', 'on_the_way');
    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('too_early');
  });

  it('walks a job from on the way through the handover to done', async () => {
    // Sofia books for later today; ops assigns Hafiz.
    const booked = await postBooking(
      req('/api/v1/bookings', {
        method: 'POST',
        token: tokens.sofia,
        body: JSON.stringify({
          requestId: randomUUID(),
          service: 'private_driver',
          rider: 'me',
          schedule: { kind: 'hourly', date: klDateString(DEMO_NOW), start: '16:00', end: '19:00' },
          route: { pickup: { address: '18 Jalan Batai', area: 'damansara-heights' } },
        }),
      }),
    );
    const code = ((await booked.json()) as { booking: BookingSummary }).booking.next!.code;
    const assigned = await assignRoute(
      req(`/api/v1/jobs/${code}/assign`, { method: 'POST', token: tokens.aisyah, body: JSON.stringify({ crewId: stableId('hafiz') }) }),
      { params: Promise.resolve({ id: code }) },
    );
    expect(assigned.status).toBe(200);

    expect((await upload(tokens.hafiz, code, 'front')).status).toBe(409); // not on the way yet
    const onTheWay = await progress(tokens.hafiz, code, 'on_the_way');
    expect(onTheWay.status).toBe(200);
    expect(onTheWay.body.job.status).toBe('en_route');
    expect((await progress(tokens.hafiz, code, 'arrived')).body.job.events.map((e) => e.type)).toEqual(['on_the_way', 'arrived']);

    expect((await upload(tokens.hafiz, code, 'front', new Uint8Array([1, 2, 3, 4]))).status).toBe(415);
    for (const slot of ['front', 'rear', 'left', 'right', 'dashboard']) expect((await upload(tokens.hafiz, code, slot)).status).toBe(200);
    const early = await confirm(tokens.hafiz, code);
    expect(early.status).toBe(409);
    expect(early.body.error?.code).toBe('photos_missing');
    expect((await progress(tokens.hafiz, code, 'check_in')).body.error?.code).toBe('handover_first');

    expect((await upload(tokens.hafiz, code, 'keys')).status).toBe(200);
    expect((await upload(tokens.hafiz, code, 'front')).status).toBe(200); // a retake replaces the photo
    const done = await confirm(tokens.hafiz, code);
    expect(done.status).toBe(200);
    expect(done.body.job.status).toBe('in_progress');
    expect(done.body.job.handover).toMatchObject({ odometerKm: 41_250, fuel: 'half', marks: 'Dent on the left door' });
    expect(done.body.job.handover!.photos).toHaveLength(6);

    expect((await progress(tokens.hafiz, code, 'check_in')).status).toBe(200);

    // Parking on the way, with a receipt photo; other crew cannot add to this job.
    const addParking = async (token: string) => {
      const form = new FormData();
      form.set('kind', 'parking');
      form.set('amount', '800');
      form.set('receipt', new Blob([JPEG], { type: 'image/jpeg' }), 'receipt.jpg');
      return expenseRoute(req(`/api/v1/jobs/${code}/expenses`, { method: 'POST', token, body: form }), {
        params: Promise.resolve({ id: code }),
      });
    };
    expect((await addParking(tokens.hafiz)).status).toBe(201);
    expect((await addParking(tokens.daniel)).status).toBe(403);

    // With the client's car, "complete" waits for the car return.
    expect((await progress(tokens.hafiz, code, 'complete')).body.error?.code).toBe('return_first');
    const returnBack = async () =>
      returnRoute(
        req(`/api/v1/jobs/${code}/return`, { method: 'POST', token: tokens.hafiz, body: JSON.stringify({ odometerKm: 41_290, fuel: 'half' }) }),
        { params: Promise.resolve({ id: code }) },
      );
    expect((await returnBack()).status).toBe(409); // photos first
    for (const slot of ['front', 'rear', 'left', 'right']) {
      const form = new FormData();
      form.set('photo', new Blob([JPEG], { type: 'image/jpeg' }), `${slot}.jpg`);
      const res = await returnPhotoRoute(req(`/api/v1/jobs/${code}/return-photos/${slot}`, { method: 'PUT', token: tokens.hafiz, body: form }), {
        params: Promise.resolve({ id: code, slot }),
      });
      expect(res.status).toBe(200);
    }
    expect((await openJob(tokens.hafiz, code)).body.job.handover?.returnPhotos.map((p) => p.slot)).toEqual(['front', 'rear', 'left', 'right']);
    const back = await returnBack();
    expect(back.status).toBe(200);
    expect(((await back.json()) as { job: JobView }).job.status).toBe('completed');

    const summary = (await (await summaryRoute(req(`/api/v1/jobs/${code}/summary`, { token: tokens.sofia }), {
      params: Promise.resolve({ id: code }),
    })).json()) as { summary: TripSummary };
    expect(summary.summary.returnReport).toMatchObject({ odometerKm: 41_290, fuel: 'half', distanceKm: 40 });
    expect(summary.summary.invoice?.lines.map((l) => l.label)).toEqual(['Private driver, 3 h x RM 80', 'Parking, receipt attached']);
    expect(summary.summary.invoice?.total).toBe(3 * 8000 + 800);
    const sofiaNotices = await db().select().from(schema.notifications).where(eq(schema.notifications.userId, stableId('sofia')));
    expect(sofiaNotices.some((n) => n.kind === 'crew_confirmed')).toBe(true);
    expect(sofiaNotices.some((n) => n.kind === 'trip_complete')).toBe(true);

    const asSofia = await openJob(tokens.sofia, code);
    expect(asSofia.body.job.events.map((e) => e.type)).toEqual([
      'on_the_way',
      'arrived',
      'handover_started',
      'handover_confirmed',
      'checked_in',
      'completed',
    ]);
    const photoRes = await photo(tokens.sofia, code, 'front');
    expect(photoRes.status).toBe(200);
    expect(new Uint8Array(await photoRes.arrayBuffer())).toEqual(JPEG);
  });

  it('lets crew go off and on duty, which ends and starts a shift', async () => {
    const duty = async (token: string, onDuty: boolean) =>
      dutyRoute(req('/api/v1/me/duty', { method: 'POST', token, body: JSON.stringify({ onDuty }) }));
    const off = await duty(tokens.rahman, false);
    expect(((await off.json()) as { user: { onDuty: boolean } }).user.onDuty).toBe(false);
    const [profile] = await db().select().from(schema.crewProfiles).where(eq(schema.crewProfiles.userId, stableId('rahman')));
    expect(profile!.lastShiftEnd?.getTime()).toBe(DEMO_NOW.getTime());
    const on = await duty(tokens.rahman, true);
    expect(((await on.json()) as { user: { onDuty: boolean } }).user.onDuty).toBe(true);
    expect((await duty(tokens.sofia, true)).status).toBe(403);
  });
});

describe('live location', () => {
  const live = async (token: string, code: string) => {
    const res = await liveRoute(req(`/api/v1/jobs/${code}/live`, { token }), { params: Promise.resolve({ id: code }) });
    return { status: res.status, body: (await res.json()) as { trip: LiveTrip } };
  };
  const report = async (token: string, lat: number, lng: number) => {
    const res = await locationRoute(req('/api/v1/me/location', { method: 'POST', token, body: JSON.stringify({ lat, lng }) }));
    return { status: res.status, body: (await res.json()) as { tracking: boolean; job: string | null } };
  };
  const simulate = async (token: string, code: string, stop = false) => {
    const route = stop ? stopSimRoute : simRoute;
    const res = await route(req(`/api/v1/jobs/${code}/simulation`, { method: stop ? 'DELETE' : 'POST', token }), {
      params: Promise.resolve({ id: code }),
    });
    return res.status;
  };
  const share = async (token: string, code: string) => {
    const res = await shareRoute(req(`/api/v1/jobs/${code}/share`, { method: 'POST', token }), { params: Promise.resolve({ id: code }) });
    return { status: res.status, body: (await res.json()) as { path: string; url: string } };
  };
  const shared = async (path: string) => {
    const token = path.split('/').pop()!;
    const res = await sharedRoute(req(`/api/v1/share/${token}`), { params: Promise.resolve({ token }) });
    return { status: res.status, body: (await res.json()) as { trip: SharedTrip } };
  };

  it('shows the client their crew live, with the next stop and an ETA', async () => {
    const { status, body } = await live(tokens.sofia, 'J-0509');
    expect(status).toBe(200);
    expect(body.trip).toMatchObject({ live: true, status: 'in_progress' });
    expect(body.trip.position).toMatchObject({ source: 'device' });
    expect(body.trip.stops).toHaveLength(4);
    expect(body.trip.next?.etaMinutes).toBeGreaterThan(0);
    expect((await live(tokens.aisyah, 'J-0509')).status).toBe(200);
  });

  it('keeps other clients and crew out, and logs it', async () => {
    expect((await live(tokens.lim, 'J-0509')).status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', entityId: 'J-0509' });
    expect((await live(tokens.hafiz, 'J-0509')).status).toBe(403);
  });

  it('shares no position before the crew is on the way', async () => {
    const { body } = await live(tokens.aisyah, 'J-0518');
    expect(body.trip).toMatchObject({ live: false, position: null, next: null });
  });

  it("files a crew phone's position under the live job and shows it to the client", async () => {
    vi.setSystemTime(new Date(DEMO_NOW.getTime() + 60_000));
    const res = await report(tokens.hafiz, 3.149, 101.71);
    expect(res).toEqual({ status: 200, body: { tracking: true, job: 'J-0509' } });
    const { body } = await live(tokens.sofia, 'J-0509');
    expect(body.trip.position).toMatchObject({ lat: 3.149, lng: 101.71, source: 'device' });
    // A second report within three seconds is dropped.
    await report(tokens.hafiz, 3.0, 101.0);
    expect((await live(tokens.sofia, 'J-0509')).body.trip.position).toMatchObject({ lat: 3.149 });
  });

  it('tells crew without a live job to stop sending, and refuses clients', async () => {
    expect((await report(tokens.daniel, 3.1, 101.7)).body).toEqual({ tracking: false, job: null });
    expect((await report(tokens.sofia, 3.1, 101.7)).status).toBe(403);
  });

  it('lets ops run the demo route simulation, which moves the marker along the route', async () => {
    expect(await simulate(tokens.sofia, 'J-0509')).toBe(403);
    expect(await simulate(tokens.aisyah, 'J-0518')).toBe(409); // not under way
    expect(await simulate(tokens.aisyah, 'J-0509')).toBe(200);
    const start = (await live(tokens.sofia, 'J-0509')).body.trip;
    expect(start.position).toMatchObject({ source: 'simulated', lat: start.stops[0]!.lat, lng: start.stops[0]!.lng });
    vi.setSystemTime(new Date(Date.now() + 60_000));
    const later = (await live(tokens.sofia, 'J-0509')).body.trip;
    expect(later.position!.lat).not.toBe(start.position!.lat);
    expect(later.next?.seq).toBeGreaterThan(1);
    expect(await simulate(tokens.aisyah, 'J-0509', true)).toBe(200);
    expect((await live(tokens.sofia, 'J-0509')).body.trip.position).toMatchObject({ source: 'device' });
  });

  it('gives the client one share-trip link that shows family the trip without addresses', async () => {
    const first = await share(tokens.sofia, 'J-0509');
    expect(first.status).toBe(200);
    expect(first.body.path).toMatch(/^\/share\/[A-Za-z0-9_-]{20,}$/);
    expect((await share(tokens.sofia, 'J-0509')).body.path).toBe(first.body.path);
    expect((await share(tokens.lim, 'J-0509')).status).toBe(403);

    const before = (await db().select().from(schema.accessLog).where(eq(schema.accessLog.action, 'live_view'))).length;
    const view = await shared(first.body.path);
    expect(view.status).toBe(200);
    expect(view.body.trip).toMatchObject({ crewFirstName: 'Hafiz', status: 'in_progress' });
    const text = JSON.stringify(view.body);
    expect(text).not.toContain('Jalan Batai');
    expect(text).not.toContain('Sofia');
    expect(text).not.toMatch(/\+60/);
    await shared(first.body.path);
    const after = await db().select().from(schema.accessLog).where(eq(schema.accessLog.action, 'live_view'));
    expect(after.length).toBe(before + 1);
    expect(after.at(-1)?.summary).toContain('J-0509');
  });

  it('stops a share link an hour after the trip, and refuses made-up links', async () => {
    const lim = await share(tokens.lim, 'J-0500'); // done this morning
    expect((await shared(lim.body.path)).status).toBe(410);
    expect((await shared('/share/not-a-real-token-at-all-123')).status).toBe(404);
  });
});

describe('SOS and notices', () => {
  const raise = async (token: string, body: Record<string, unknown> = {}) => {
    const res = await raiseSosRoute(req('/api/v1/sos', { method: 'POST', token, body: JSON.stringify(body) }));
    return { status: res.status, body: (await res.json()) as { sos: SosStatus } };
  };
  const act = async (route: typeof ackSosRoute, token: string, id: string) => {
    const res = await route(req(`/api/v1/sos/${id}/x`, { method: 'POST', token }), { params: Promise.resolve({ id }) });
    return { status: res.status, body: (await res.json()) as { sos: SosStatus } };
  };
  const notices = async (token: string) =>
    ((await (await noticesRoute(req('/api/v1/me/notifications', { token }))).json()) as { notifications: AppNotification[] })
      .notifications;
  const report = async (token: string) => {
    const res = await locationRoute(req('/api/v1/me/location', { method: 'POST', token, body: JSON.stringify({ lat: 3.16, lng: 101.72 }) }));
    return ((await res.json()) as { tracking: boolean }).tracking;
  };
  let kumarSos = '';

  it('lets crew raise an SOS on their job; a second press returns the same alert', async () => {
    const first = await raise(tokens.kumar, { job: 'J-0512', lat: 3.161, lng: 101.719 });
    expect(first.status).toBe(201);
    expect(first.body.sos).toMatchObject({ state: 'sent', jobCode: 'J-0512' });
    kumarSos = first.body.sos.id;
    expect((await raise(tokens.kumar, { job: 'J-0512' })).body.sos.id).toBe(kumarSos);
    const open = await openSosAlerts(db());
    expect(open.find((a) => a.id === kumarSos)).toMatchObject({ who: 'Kumar S.', place: 'Jalan Tun Razak', state: 'sent' });
  });

  it("refuses an SOS on someone else's job, and logs it", async () => {
    expect((await raise(tokens.daniel, { job: 'J-0512' })).status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', entityId: 'J-0512' });
    expect((await raise(tokens.aisyah, {})).status).toBe(403);
  });

  it('lets crew raise an SOS without a job, keeps their location going, and cancel a mistaken press', async () => {
    const sos = await raise(tokens.daniel);
    expect(sos.body.sos).toMatchObject({ state: 'sent', jobCode: null });
    expect(await report(tokens.daniel)).toBe(true);
    const cancelled = await act(cancelSosRoute, tokens.daniel, sos.body.sos.id);
    expect(cancelled.body.sos.state).toBe('cancelled');
    vi.setSystemTime(new Date(DEMO_NOW.getTime() + 10_000));
    expect(await report(tokens.daniel)).toBe(false);
  });

  it('lets a client raise an emergency on their own trip under way only', async () => {
    const sofia = await raise(tokens.sofia, { job: 'J-0509' });
    expect(sofia.status).toBe(201);
    expect(sofia.body.sos.state).toBe('sent');
    expect((await raise(tokens.lim, { job: 'J-0509' })).status).toBe(403);
    await act(resolveSosRoute, tokens.aisyah, sofia.body.sos.id);
  });

  it('lets only ops acknowledge; the two nearest free crew go as backup and everyone is told', async () => {
    expect((await act(ackSosRoute, tokens.kumar, kumarSos)).status).toBe(403);
    const ack = await act(ackSosRoute, tokens.aisyah, kumarSos);
    expect(ack.status).toBe(200);
    expect(ack.body.sos).toMatchObject({ state: 'acknowledged', acknowledgedBy: 'Aisyah' });
    expect(ack.body.sos.backup).toHaveLength(2);
    expect(ack.body.sos.backup.map((b) => b.name)).not.toContain('Kumar S.');
    const kumarNotices = await notices(tokens.kumar);
    expect(kumarNotices[0]).toMatchObject({ kind: 'sos_acknowledged', jobCode: 'J-0512' });
    expect(kumarNotices[0]!.body).toContain(ack.body.sos.backup[0]!.name);
    expect((await act(cancelSosRoute, tokens.kumar, kumarSos)).status).toBe(409);
    const mine = (await (await mySosRoute(req('/api/v1/sos/mine', { token: tokens.kumar }))).json()) as { sos: SosStatus };
    expect(mine.sos).toMatchObject({ id: kumarSos, state: 'acknowledged' });
  });

  it('lets ops resolve the alert, which leaves the open list', async () => {
    const done = await act(resolveSosRoute, tokens.aisyah, kumarSos);
    expect(done.body.sos.state).toBe('resolved');
    expect((await openSosAlerts(db())).some((a) => a.id === kumarSos)).toBe(false);
    expect((await notices(tokens.kumar)).some((n) => n.kind === 'sos_resolved')).toBe(true);
  });

  it('tells crew about a new job and the client when crew are on the way, until read', async () => {
    // Earlier tests assigned Hafiz to a job and moved it on the way.
    const hafiz = await notices(tokens.hafiz);
    expect(hafiz.some((n) => n.kind === 'job_assigned' && n.title.startsWith('New job J-'))).toBe(true);
    const sofia = await notices(tokens.sofia);
    const onTheWay = sofia.find((n) => n.kind === 'crew_on_the_way');
    expect(onTheWay?.title).toBe('Hafiz is on the way');
    await readNoticesRoute(req('/api/v1/me/notifications', { method: 'POST', token: tokens.sofia, body: JSON.stringify({ ids: sofia.map((n) => n.id) }) }));
    expect(await notices(tokens.sofia)).toHaveLength(0);
  });
});

describe('trip complete: profile, invoice, payment, rating, preferred driver', () => {
  const summary = async (token: string, code = 'J-0495') => {
    const res = await summaryRoute(req(`/api/v1/jobs/${code}/summary`, { token }), { params: Promise.resolve({ id: code }) });
    return { status: res.status, body: (await res.json()) as { summary: TripSummary } };
  };
  const post = async (route: typeof ratingRoute, token: string, id: string, body?: unknown) => {
    const res = await route(req(`/x/${id}`, { method: 'POST', token, body: body ? JSON.stringify(body) : undefined }), {
      params: Promise.resolve({ id }),
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };

  it("shows Sofia yesterday's trip: her driver's profile without ratings, the return report and the invoice", async () => {
    const { status, body } = await summary(tokens.sofia);
    expect(status).toBe(200);
    const s = body.summary;
    expect(s.crew[0]).toMatchObject({ name: 'Hafiz R.', roleTitle: 'Licensed security driver', yearsSecurity: 9, yearsCompany: 5 });
    expect(s.crew[0]!.certifications).toContain('KDN vetted');
    expect(JSON.stringify(s.crew)).not.toMatch(/rating|stars|phone/i);
    expect(s.returnReport).toMatchObject({ odometerKm: 31_908, distanceKm: 38, fuel: 'three_quarters', newMarks: null });
    expect(s.returnReport!.photos).toHaveLength(4);
    expect(s.expenses).toHaveLength(3);
    expect(s.invoice).toMatchObject({ status: 'unpaid', total: 42_400 });
    expect(s.invoice!.lines.map((l) => l.label)).toEqual(['Private driver, 5 h x RM 80', 'Parking at 3 stops, receipts attached']);
  });

  it('keeps the summary to the client who booked and ops, and logs others', async () => {
    expect((await summary(tokens.lim)).status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', entityId: 'J-0495' });
    expect((await summary(tokens.hafiz)).status).toBe(403);
    expect((await summary(tokens.aisyah)).status).toBe(200);
  });

  it('opens the invoice PDF through a short-lived link, and logs every download', async () => {
    const { body } = await summary(tokens.sofia);
    const id = body.summary.invoice!.id;
    expect((await post(pdfLinkRoute, tokens.lim, id)).status).toBe(403);
    const link = await post(pdfLinkRoute, tokens.sofia, id);
    const url = new URL(link.body.url as string);
    const open = (u: URL) => pdfRoute(req(u.pathname + u.search), { params: Promise.resolve({ id }) });
    const pdf = await open(url);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe('%PDF-');
    expect(await lastLog()).toMatchObject({ action: 'invoice_download', actorLabel: 'Sofia A.', outcome: 'allowed' });
    url.searchParams.set('sig', 'forged');
    expect((await open(url)).status).toBe(410);
    const asOps = await pdfRoute(req(`/api/v1/invoices/${id}/pdf`, { token: tokens.aisyah }), { params: Promise.resolve({ id }) });
    expect(asOps.status).toBe(200);
  });

  it('pays with mocked FPX once; only the client pays', async () => {
    const id = (await summary(tokens.sofia)).body.summary.invoice!.id;
    expect((await post(payRoute, tokens.lim, id, { bank: 'Maybank2u' })).status).toBe(403);
    expect((await post(payRoute, tokens.aisyah, id, { bank: 'Maybank2u' })).status).toBe(403);
    expect((await post(payRoute, tokens.sofia, id, { bank: 'Not a bank' })).status).toBe(400);
    const paid = await post(payRoute, tokens.sofia, id, { bank: 'Maybank2u' });
    expect(paid.status).toBe(200);
    const ref = (paid.body.invoice as { reference: string }).reference;
    expect(ref).toMatch(/^FPX-DEMO-[0-9A-F]{8}$/);
    expect(((await post(payRoute, tokens.sofia, id, { bank: 'CIMB Clicks' })).body.invoice as { reference: string }).reference).toBe(ref);
    expect((await summary(tokens.sofia)).body.summary.invoice!.status).toBe('paid');
  });

  it('takes one rating per finished trip, from its client only', async () => {
    expect((await post(ratingRoute, tokens.sofia, 'J-0509', { stars: 5 })).status).toBe(409); // not finished
    expect((await post(ratingRoute, tokens.lim, 'J-0495', { stars: 1 })).status).toBe(403);
    expect((await post(ratingRoute, tokens.sofia, 'J-0495', { stars: 5, comment: 'Lovely, on time' })).status).toBe(201);
    expect((await post(ratingRoute, tokens.sofia, 'J-0495', { stars: 4 })).status).toBe(409);
    expect((await summary(tokens.sofia)).body.summary.rating).toBe(5);
  });

  it('saves and removes the preferred driver', async () => {
    expect((await summary(tokens.sofia)).body.summary.preferred).toBe(true); // seeded
    expect((await post(preferredRoute, tokens.sofia, 'J-0495', { on: false })).body).toEqual({ preferred: false });
    expect((await summary(tokens.sofia)).body.summary.preferred).toBe(false);
    await post(preferredRoute, tokens.sofia, 'J-0495', { on: true });
    expect((await summary(tokens.sofia)).body.summary.preferred).toBe(true);
    expect((await post(preferredRoute, tokens.lim, 'J-0495', { on: true })).status).toBe(403);
  });

  it('issues an invoice when a job without a car is completed', async () => {
    const res = await progressRoute(req('/api/v1/jobs/J-0507/progress', { method: 'POST', token: tokens.rahman, body: JSON.stringify({ action: 'complete' }) }), {
      params: Promise.resolve({ id: 'J-0507' }),
    });
    expect(res.status).toBe(200);
    const [job] = await db().select().from(schema.jobs).where(eq(schema.jobs.code, 'J-0507'));
    const [invoice] = await db().select().from(schema.invoices).where(eq(schema.invoices.jobId, job!.id));
    expect(invoice).toMatchObject({ status: 'unpaid' });
    expect(invoice!.lines[0]!.label).toMatch(/^Close protection, \d+(\.\d)? h x RM 150$/);
  });

  it("lists finished trips in the client's bookings", async () => {
    const res = await listBookings(req('/api/v1/bookings', { token: tokens.sofia }));
    const body = (await res.json()) as { past: { code: string; invoice: { status: string } | null }[] };
    expect(body.past.find((p) => p.code === 'J-0495')?.invoice?.status).toBe('paid');
  });
});

describe('security and audit', () => {
  const exportLog = (token: string, query = '') => exportLogRoute(req(`/api/v1/audit/export${query}`, { token }));

  it('logs every sign-in', async () => {
    await signIn('kumar', 'crew');
    expect(await lastLog()).toMatchObject({ action: 'login', actorLabel: 'Kumar S.', outcome: 'allowed', entityId: 'crew' });
  });

  it('exports the access log as CSV for ops, and logs the export', async () => {
    const res = await exportLog(tokens.aisyah);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    const lines = (await res.text()).trim().split('\r\n');
    expect(lines[0]).toBe('"Time (UTC)","Who","Event","Outcome","Item","Details"');
    expect(lines.length).toBeGreaterThan(5);
    expect(await lastLog()).toMatchObject({ action: 'export', actorLabel: 'Aisyah', entityType: 'access_log' });
    expect((await lastLog()).summary).toBe(`Aisyah exported ${lines.length - 1} access log lines`);
  });

  it('filters the export, e.g. blocked attempts only', async () => {
    const csv = await (await exportLog(tokens.aisyah, '?outcome=blocked&period=30d')).text();
    const rows = csv.trim().split('\r\n').slice(1);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.includes('"blocked"'))).toBe(true);
  });

  it('blocks and logs anyone else who tries to export', async () => {
    expect((await exportLog(tokens.hafiz)).status).toBe(403);
    expect(await lastLog()).toMatchObject({ action: 'blocked', outcome: 'blocked', entityType: 'access_log' });
    expect((await exportLog(tokens.sofia)).status).toBe(403);
    expect((await exportLogRoute(req('/api/v1/audit/export'))).status).toBe(401);
  });

  it('resets the demo for ops only, keeping accounts and sessions', async () => {
    const ops = { userId: stableId('aisyah'), role: 'ops' as const, displayName: 'Aisyah' };
    const crew = { userId: stableId('hafiz'), role: 'crew' as const, displayName: 'Hafiz R.' };
    const saved = process.env.DEMO_PASSWORD;
    process.env.DEMO_PASSWORD = PASSWORD;
    try {
      expect(await resetDemo(db(), crew)).toEqual({ ok: false, code: 'forbidden' });
      expect(await resetDemo(db(), ops, null, DEMO_NOW)).toEqual({ ok: true });
    } finally {
      process.env.DEMO_PASSWORD = saved;
    }
    // Back to the sample data: J-0495 unpaid again and no rating.
    const [job] = await db().select().from(schema.jobs).where(eq(schema.jobs.code, 'J-0495'));
    const [invoice] = await db().select().from(schema.invoices).where(eq(schema.invoices.jobId, job!.id));
    expect(invoice!.status).toBe('unpaid');
    expect(await db().select().from(schema.tripRatings)).toHaveLength(0);
    // The log starts again from the sample lines, plus who reset it.
    const log = await db().select().from(schema.accessLog);
    expect(log.some((l) => l.action === 'export')).toBe(false);
    expect(await lastLog()).toMatchObject({ action: 'demo_reset', actorLabel: 'Aisyah' });
    // The phones stay signed in.
    expect((await openJob(tokens.sofia, 'J-0495')).status).toBe(200);
    expect((await openJob(tokens.hafiz, 'J-0509')).status).toBe(200);
  });

  it('refuses to reset without DEMO_PASSWORD on the server', async () => {
    const saved = process.env.DEMO_PASSWORD;
    delete process.env.DEMO_PASSWORD;
    try {
      const ops = { userId: stableId('aisyah'), role: 'ops' as const, displayName: 'Aisyah' };
      expect(await resetDemo(db(), ops)).toEqual({ ok: false, code: 'not_configured' });
    } finally {
      if (saved !== undefined) process.env.DEMO_PASSWORD = saved;
    }
  });
});
