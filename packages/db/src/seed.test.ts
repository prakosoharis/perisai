import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type DbHandle } from './client';
import { runMigrations } from './migrate';
import { verifyPassword } from './password';
import * as s from './schema';
import { demoEmail, seedDemo, stableId } from './seed';

const now = new Date('2026-12-30T06:20:00Z'); // 14:20 in Kuala Lumpur, like the design
let handle: DbHandle;

beforeAll(async () => {
  handle = createDb('pglite://memory');
  await runMigrations(handle);
  await seedDemo(handle.db, { now, password: 'test-password-1' });
});

afterAll(async () => {
  await handle.close();
});

describe('demo seed', () => {
  it('creates the roster the dashboard shows: 18 crew, 11 on duty', async () => {
    const all = await handle.db.select().from(s.crewProfiles);
    expect(all).toHaveLength(18);
    expect(all.filter((c) => c.onDuty)).toHaveLength(11);
  });

  it('creates the dashboard jobs (and yesterday\'s finished trip), one of them waiting for crew', async () => {
    const all = (await handle.db.select().from(s.jobs)).filter((j) => j.code >= 'J-0495');
    expect(all.map((j) => j.code).sort()).toEqual(
      ['J-0495', 'J-0500', 'J-0501', 'J-0503', 'J-0507', 'J-0509', 'J-0512', 'J-0516', 'J-0518', 'J-0520'].sort(),
    );
    expect(all.filter((j) => j.status === 'needs_crew').map((j) => j.code)).toEqual(['J-0516']);
    expect(all.filter((j) => j.status === 'in_progress')).toHaveLength(3);
  });

  it('puts J-0509 today from 10:00 to 15:00 Kuala Lumpur time with Hafiz paid RM 175', async () => {
    const [job] = await handle.db.select().from(s.jobs).where(eq(s.jobs.code, 'J-0509'));
    expect(job!.startsAt.toISOString()).toBe('2026-12-30T02:00:00.000Z');
    expect(job!.endsAt.toISOString()).toBe('2026-12-30T07:00:00.000Z');
    const [assignment] = await handle.db.select().from(s.jobCrew).where(eq(s.jobCrew.jobId, job!.id));
    expect(assignment!.crewUserId).toBe(stableId('hafiz'));
    expect(assignment!.pay).toBe(17_500);
  });

  it('seeds only access-log lines that are already in the past', async () => {
    const lines = await handle.db.select().from(s.accessLog);
    expect(lines.map((l) => l.summary)).toContain('Aisyah downloaded invoice INV-1230-018');
    expect(lines.filter((l) => l.outcome === 'blocked')).toHaveLength(1);
  });

  it('stores only a password hash', async () => {
    const [sofia] = await handle.db.select().from(s.users).where(eq(s.users.email, demoEmail('sofia')));
    expect(sofia!.passwordHash).not.toContain('test-password-1');
    expect(await verifyPassword('test-password-1', sofia!.passwordHash)).toBe(true);
    expect(await verifyPassword('wrong', sofia!.passwordHash)).toBe(false);
  });

  it('can run again (Reset demo) and keeps user ids and sessions', async () => {
    await handle.db.insert(s.sessions).values({
      userId: stableId('sofia'),
      tokenHash: 'abc',
      app: 'client',
      expiresAt: new Date(now.getTime() + 3_600_000),
    });
    await handle.db.insert(s.accessLog).values({ actorLabel: 'x', action: 'export', summary: 'extra' });

    await seedDemo(handle.db, { now, password: 'test-password-1' });

    expect(await handle.db.select().from(s.jobs)).toHaveLength(29);
    expect((await handle.db.select().from(s.accessLog)).map((l) => l.summary)).not.toContain('extra');
    expect(await handle.db.select().from(s.sessions)).toHaveLength(1);
  });

  it('gives Sofia her saved places for booking', async () => {
    const places = await handle.db
      .select()
      .from(s.clientPlaces)
      .where(eq(s.clientPlaces.clientUserId, stableId('sofia')));
    expect(places.map((p) => p.label)).toEqual(['Home', 'Office', 'School']);
    expect(places[0]).toMatchObject({
      area: 'damansara-heights',
      address: '18 Jalan Batai, Damansara Heights',
    });
  });

  it('continues job codes after the seeded jobs, also after a reset', async () => {
    const next = async () => {
      const r = await handle.db.execute<{ n: string }>(sql`SELECT nextval('job_code_seq') AS n`);
      return Number(((r as unknown as { rows?: { n: string }[] }).rows ?? (r as unknown as { n: string }[]))[0]!.n);
    };
    expect(await next()).toBe(521);
    await seedDemo(handle.db, { now, password: 'test-password-1' });
    expect(await next()).toBe(521);
  });

  it('starts J-0509 with its timeline and a complete car handover', async () => {
    const [job] = await handle.db.select().from(s.jobs).where(eq(s.jobs.code, 'J-0509'));
    const events = await handle.db.select().from(s.jobEvents).where(eq(s.jobEvents.jobId, job!.id));
    expect(events.map((e) => e.type)).toEqual(['on_the_way', 'arrived', 'handover_started', 'handover_confirmed', 'checked_in']);
    const photos = await handle.db.select().from(s.handoverPhotos).where(eq(s.handoverPhotos.jobId, job!.id));
    expect(photos).toHaveLength(6);
    expect(photos.every((p) => p.storagePath.startsWith('sample/'))).toBe(true);
    const [handover] = await handle.db.select().from(s.handovers).where(eq(s.handovers.jobId, job!.id));
    expect(handover).toMatchObject({ odometerKm: 31_870, fuel: 'full' });
  });

  it("finishes yesterday's J-0495 with a return report, receipts and an unpaid invoice like the design", async () => {
    const [job] = await handle.db.select().from(s.jobs).where(eq(s.jobs.code, 'J-0495'));
    const [ret] = await handle.db.select().from(s.carReturns).where(eq(s.carReturns.jobId, job!.id));
    expect(ret).toMatchObject({ odometerKm: 31_908, fuel: 'three_quarters', newMarks: null });
    const [invoice] = await handle.db.select().from(s.invoices).where(eq(s.invoices.jobId, job!.id));
    expect(invoice).toMatchObject({ status: 'unpaid', total: 42_400 });
    expect(invoice!.number).toMatch(/^INV-\d{4}-021$/);
    expect(invoice!.lines.map((l) => l.label)).toEqual(['Private driver, 5 h x RM 80', 'Parking at 3 stops, receipts attached']);
  });

  it('refuses to seed without a proper password', async () => {
    await expect(seedDemo(handle.db, { now, password: '' })).rejects.toThrow(/DEMO_PASSWORD/);
  });

  it('adds two weeks of finished, invoiced trips that end before the design invoice 021', async () => {
    const past = (await handle.db.select().from(s.jobs)).filter((j) => j.code < 'J-0495');
    expect(past).toHaveLength(19);
    expect(past.every((j) => j.status === 'completed')).toBe(true);
    const numbers = (await handle.db.select({ number: s.invoices.number }).from(s.invoices)).map((i) => Number(i.number.slice(-3)));
    expect(Math.max(...numbers.filter((n) => n < 21))).toBe(20);
    expect(new Set(numbers).size).toBe(numbers.length);
  });
});
