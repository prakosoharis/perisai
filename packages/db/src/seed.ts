import { createHash } from 'node:crypto';
import { brand } from '@perisai/config';
import { computeInvoice, labelInvoiceLines, needsHandover } from '@perisai/rules';
import { addDays, HANDOVER_SLOTS, klAt, klDate, klDateString, type JobEventType } from '@perisai/shared';
import { sql } from 'drizzle-orm';
import type { Db } from './client';
import { hashPassword } from './password';
import { samplePhotoPath } from './sample-photos';
import * as s from './schema';
import {
  accessLogLines,
  clientPlaces,
  clients,
  crew,
  DEMO_EMAIL_DOMAIN,
  historyJobs,
  jobs,
  opsUsers,
  type SeedJob,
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

const MINUTE = 60_000;

/**
 * The timeline (and car handover with sample photos) for a seeded job that is
 * already under way or done, so the demo opens on a day in progress.
 */
async function seedProgress(
  tx: Pick<Db, 'insert'>,
  j: SeedJob,
  jobId: string,
  startsAt: Date,
  endsAt: Date,
  now: Date,
) {
  const started = ['handover', 'in_progress', 'completed'].includes(j.status);
  if (j.status !== 'en_route' && !started) return;
  const crewId = j.crew[0] ? stableId(j.crew[0]) : null;
  const t = (minutes: number) => new Date(startsAt.getTime() + minutes * MINUTE);
  const handover = needsHandover({ service: j.service, vehicle: j.vehicle ?? null });
  const events: [JobEventType, Date][] = [['on_the_way', t(-40)]];
  if (started) {
    events.push(['arrived', t(-22)]);
    if (handover) events.push(['handover_started', t(-19)], ['handover_confirmed', t(-16)]);
    events.push(['checked_in', t(2)]);
    if (j.status === 'completed') events.push(['completed', j.finished ? klAt(now, j.day, j.finished.completed) : endsAt]);
  }
  await tx.insert(s.jobEvents).values(events.map(([type, at]) => ({ jobId, type, at, actorUserId: crewId })));
  // A last known position for each crew member on a live job: part way along the first leg.
  if (j.status !== 'completed' && j.stops.length > 0) {
    const [a, b = a] = j.stops;
    const share = j.status === 'en_route' ? 0.3 : 0.7;
    await tx.insert(s.crewPositions).values(
      j.crew.map((key, i) => ({
        crewUserId: stableId(key),
        jobId,
        lat: a!.lat + (b!.lat - a!.lat) * share + i * 0.0004,
        lng: a!.lng + (b!.lng - a!.lng) * share + i * 0.0004,
        at: new Date(Math.min(now.getTime() - 20_000, endsAt.getTime())),
      })),
    );
  }
  if (!started || !handover) return;
  await tx.insert(s.handoverPhotos).values(
    HANDOVER_SLOTS.map((slot, i) => ({
      jobId,
      slot,
      storagePath: samplePhotoPath(slot),
      contentType: 'image/jpeg',
      bytes: 0,
      takenAt: t(-19 + Math.floor(i / 2)),
      uploadedBy: crewId,
    })),
  );
  await tx.insert(s.handovers).values({
    jobId,
    odometerKm: j.handover?.odometerKm ?? 20_000 + Number(j.code.slice(2)) * 7,
    fuel: j.handover?.fuel ?? 'three_quarters',
    marks: j.handover?.marks ?? null,
    confirmedAt: t(-16),
    confirmedBy: crewId,
  });
}

/**
 * A finished job: the car return report and parking receipts (if given) and
 * its invoice. Repeat plans are billed as a plan, so they get no invoice.
 */
async function seedFinish(
  tx: Pick<Db, 'insert' | 'execute'>,
  j: SeedJob,
  jobId: string,
  startsAt: Date,
  endsAt: Date,
  now: Date,
) {
  if (j.status !== 'completed') return;
  const crewId = j.crew[0] ? stableId(j.crew[0]) : null;
  const f = j.finished;
  const completedAt = f ? klAt(now, j.day, f.completed) : endsAt;
  if (f) {
    await tx.insert(s.carReturns).values({
      jobId,
      odometerKm: f.odometerEndKm,
      fuel: f.fuelEnd,
      newMarks: null,
      keysHandedAt: klAt(now, j.day, f.keysHanded),
      confirmedBy: crewId,
    });
    await tx.insert(s.returnPhotos).values(
      (['front', 'rear', 'left', 'right'] as const).map((slot) => ({
        jobId,
        slot,
        storagePath: samplePhotoPath(slot),
        contentType: 'image/jpeg',
        bytes: 0,
        takenAt: new Date(completedAt.getTime() - 4 * MINUTE),
        uploadedBy: crewId,
      })),
    );
    if (f.parking.length) {
      await tx.insert(s.jobExpenses).values(
        f.parking.map((amount, i) => ({
          jobId,
          kind: 'parking' as const,
          amount,
          receiptPath: 'sample/receipt.jpg',
          receiptType: 'image/jpeg',
          addedBy: crewId,
          createdAt: new Date(startsAt.getTime() + (i + 1) * 60 * MINUTE),
        })),
      );
    }
  }
  const invoice = computeInvoice({
    service: j.service,
    mode: j.mode,
    rates: brand.rates,
    bookedStart: startsAt,
    bookedEnd: endsAt,
    completedAt,
    expenses: (f?.parking ?? []).map((amount) => ({ kind: 'parking' as const, amount, hasReceipt: true })),
  });
  if (!invoice) return;
  const result: unknown = await tx.execute(sql`SELECT nextval('invoice_seq')::int AS n`);
  const n = (result as { rows: { n: number }[] }).rows[0]!.n;
  const { month, day } = klDate(startsAt);
  const paid = f ? f.paid : true;
  await tx.insert(s.invoices).values({
    number: `INV-${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}-${String(n).padStart(3, '0')}`,
    jobId,
    clientUserId: stableId(j.client),
    lines: labelInvoiceLines(invoice.lines, j.service),
    total: invoice.total,
    status: paid ? 'paid' : 'unpaid',
    issuedAt: completedAt,
    paidAt: paid ? new Date(completedAt.getTime() + 2 * 60 * MINUTE) : null,
  });
}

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
      TRUNCATE access_log, preferred_crew, job_events, handover_photos, handovers, crew_positions, route_simulations,
        share_links, sos_alerts, notifications, car_returns, return_photos, job_expenses, payments, invoices,
        trip_ratings, job_tags, job_crew, job_stops, jobs, bookings,
        settings, crew_profiles, client_places, client_profiles RESTART IDENTITY
    `);
    // Invoice numbers run as one series: the two weeks of history end at 020, so
    // Sofia's trip yesterday is 021, as on the design (INV-1230-021).
    const historyInvoices = historyJobs.filter((j) => j.status === 'completed' && j.mode !== 'repeat').length;
    await tx.execute(sql`SELECT setval('invoice_seq', ${Math.max(1, 20 - historyInvoices)})`);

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
    for (const j of [...historyJobs, ...jobs]) {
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
      await seedProgress(tx, j, job!.id, startsAt, endsAt, now);
      await seedFinish(tx, j, job!.id, startsAt, endsAt, now);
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
