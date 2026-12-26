import { createHash } from 'node:crypto';
import { brand } from '@perisai/config';
import { addDays, klAt, klDate, klDateString } from '@perisai/shared';
import { sql } from 'drizzle-orm';
import type { Db } from './client';
import { hashPassword } from './password';
import * as s from './schema';
import {
  accessLogLines,
  clientPlaces,
  clients,
  crew,
  DEMO_EMAIL_DOMAIN,
  jobs,
  opsUsers,
  type SeedUser,
} from './seed-data';

/**
 * Stable UUID for a seed key, so users keep the same id across "Reset demo"
 * and the phones stay signed in.
 */
export function stableId(key: string): string {
  const h = createHash('sha256').update(`perisai-demo:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const demoEmail = (key: string) => `${key}@${DEMO_EMAIL_DOMAIN}`;

export interface SeedOptions {
  /** Treated as "now"; the demo day is the Kuala Lumpur date of this instant. */
  now?: Date;
  /** Password for every demo account. Comes from DEMO_PASSWORD, never from code. */
  password: string;
}

const HOUR = 3_600_000;

/**
 * Restores the demo data. Safe to run again at any time ("Reset demo"):
 * it clears every job, booking and log row, then upserts the demo users with
 * stable ids so existing sessions keep working.
 */
export async function seedDemo(db: Db, { now = new Date(), password }: SeedOptions): Promise<void> {
  if (!password || password.length < 8) {
    throw new Error('DEMO_PASSWORD must be set and at least 8 characters long.');
  }
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    await tx.execute(sql`
      TRUNCATE access_log, preferred_crew, job_tags, job_crew, job_stops, jobs, bookings,
        settings, crew_profiles, client_places, client_profiles RESTART IDENTITY
    `);

    const upsertUser = (u: SeedUser, role: 'client' | 'ops' | 'crew') =>
      tx
        .insert(s.users)
        .values({
          id: stableId(u.key),
          role,
          email: demoEmail(u.key),
          passwordHash,
          fullName: u.fullName,
          displayName: u.displayName,
          phone: u.phone,
        })
        .onConflictDoUpdate({
          target: s.users.id,
          set: {
            role,
            email: demoEmail(u.key),
            passwordHash,
            fullName: u.fullName,
            displayName: u.displayName,
            phone: u.phone,
          },
        });

    for (const u of opsUsers) await upsertUser(u, 'ops');
    for (const c of clients) {
      await upsertUser(c, 'client');
      await tx.insert(s.clientProfiles).values({ userId: stableId(c.key), accountNote: c.accountNote ?? null });
    }
    for (const c of crew) {
      await upsertUser(c, 'crew');
      await tx.insert(s.crewProfiles).values({
        userId: stableId(c.key),
        code: c.code,
        roleTitle: c.roleTitle,
        bio: c.bio,
        yearsSecurity: c.yearsSecurity,
        yearsCompany: c.yearsCompany,
        certifications: c.certifications,
        languages: c.languages,
        gender: c.gender,
        services: c.services,
        dressCodes: c.dressCodes,
        childrenCleared: c.childrenCleared,
        homeArea: c.homeArea,
        homeLat: c.homeLat,
        homeLng: c.homeLng,
        onDuty: c.onDuty,
        dutySince: c.dutySince ? klAt(now, 0, c.dutySince) : null,
        lastShiftEnd: new Date(now.getTime() - c.lastShiftEndHoursAgo * HOUR),
      });
    }

    const aisyahId = stableId('aisyah');
    for (const j of jobs) {
      const startsAt = klAt(now, j.day, j.start);
      const endsAt = klAt(now, j.endDay ?? j.day, j.end);
      const [booking] = await tx
        .insert(s.bookings)
        .values({
          clientUserId: stableId(j.client),
          service: j.service,
          mode: j.mode,
          rider: j.rider,
          passengerName: j.passengerName ?? null,
          passengerPhone: j.passengerPhone ?? null,
          children: j.children ?? [],
          femaleOfficerRequested: j.femaleOfficerRequested ?? false,
          clientAlias: j.clientAlias ?? null,
          note: j.note ?? null,
          recurrence: j.recurrence
            ? { from: klDateString(now), to: addDays(klDateString(now), 27), ...j.recurrence }
            : null,
          startsAt,
          endsAt,
          estimate: j.price,
          // Confirmed once every job has its crew.
          status: j.status === 'needs_crew' ? 'requested' : 'confirmed',
          createdAt: new Date(startsAt.getTime() - 3 * 24 * HOUR),
        })
        .returning({ id: s.bookings.id });

      const [job] = await tx
        .insert(s.jobs)
        .values({
          code: j.code,
          bookingId: booking!.id,
          startsAt,
          endsAt,
          status: j.status,
          pickupArea: j.pickupArea,
          dressCode: j.dressCode ?? null,
          vehicle: j.vehicle ?? null,
          crewNeeded: j.crewNeeded ?? 1,
          languagesNeeded: j.languagesNeeded ?? [],
          price: j.price,
        })
        .returning({ id: s.jobs.id });

      await tx.insert(s.jobStops).values(j.stops.map((st, i) => ({ jobId: job!.id, seq: i + 1, ...st })));

      const hours = (endsAt.getTime() - startsAt.getTime()) / HOUR;
      const pay = Math.round(hours * brand.rates[j.service].crewHourly);
      if (j.crew.length > 0) {
        await tx.insert(s.jobCrew).values(
          j.crew.map((key) => ({ jobId: job!.id, crewUserId: stableId(key), pay, assignedBy: aisyahId })),
        );
      }
      if (j.tags?.length) {
        await tx.insert(s.jobTags).values(j.tags.map((tag) => ({ jobId: job!.id, tag })));
      }
    }

    await tx.insert(s.preferredCrew).values({ clientUserId: stableId('sofia'), crewUserId: stableId('hafiz') });

    await tx.insert(s.clientPlaces).values(
      clientPlaces.map(({ client, ...p }, i) => ({ clientUserId: stableId(client), seq: i + 1, ...p })),
    );

    // New bookings continue after the highest seeded job code.
    await tx.execute(sql`SELECT setval('job_code_seq', (SELECT max(substring(code from 3)::int) FROM jobs))`);

    await tx.insert(s.settings).values([
      { key: 'rates', value: brand.rates },
      { key: 'demo', value: { sampleData: true, seededAt: now.toISOString() } },
    ]);

    const { month, day } = klDate(now);
    const mmdd = `${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
    const names = new Map([...opsUsers, ...clients, ...crew].map((u) => [u.key, u.displayName]));
    const pastLines = accessLogLines.filter((l) => klAt(now, 0, l.time).getTime() <= now.getTime());
    if (pastLines.length > 0) {
      await tx.insert(s.accessLog).values(
        pastLines.map((l) => ({
          at: klAt(now, 0, l.time),
          actorUserId: stableId(l.actor),
          actorLabel: names.get(l.actor) ?? l.actor,
          action: l.action,
          outcome: l.outcome,
          entityType: l.entityType,
          entityId: l.entityId.replace('{MMDD}', mmdd),
          summary: l.summary.replace('{MMDD}', mmdd),
        })),
      );
    }
  });
}
