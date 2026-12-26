import { schema, seedDemo, demoEmail } from '@perisai/db';
import { runMigrations } from '@perisai/db/migrate';
import { klAt } from '@perisai/shared';
import { desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as health } from '@/app/api/v1/health/route';
import { POST as loginRoute } from '@/app/api/v1/auth/login/route';
import { POST as logoutRoute } from '@/app/api/v1/auth/logout/route';
import { GET as me } from '@/app/api/v1/me/route';
import { GET as listJobs } from '@/app/api/v1/jobs/route';
import { GET as getJob } from '@/app/api/v1/jobs/[id]/route';
import { getDbHandle } from '@/server/db';
import type { JobView } from '@perisai/shared';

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
  for (const key of ['hafiz', 'daniel', 'nurul', 'faizal', 'rahman']) tokens[key] = await signIn(key, 'crew');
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
