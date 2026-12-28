import 'server-only';
import { schema, type Db } from '@perisai/db';
import { formatDay, klAt, klDateString, maskPhone, type ServiceKey } from '@perisai/shared';
import { asc, desc, eq, gte } from 'drizzle-orm';

const { bookings, jobs, jobCrew, users, crewProfiles, clientProfiles, invoices, preferredCrew } = schema;

/**
 * Read-only lists for the Bookings, Crew, Clients and Reports pages. They load
 * whole tables and count in memory: fine for the demo's sample data, to be
 * replaced by SQL aggregates and paging for real volumes.
 */

/** Every booking, newest start first, with the client hidden behind its code where the booking asks for it. */
export async function bookingsForOps(db: Db) {
  const [rows, jobRows] = await Promise.all([
    db
      .select({ booking: bookings, client: users.displayName })
      .from(bookings)
      .innerJoin(users, eq(users.id, bookings.clientUserId))
      .orderBy(desc(bookings.startsAt))
      .limit(200),
    db.select({ bookingId: jobs.bookingId, code: jobs.code, status: jobs.status, startsAt: jobs.startsAt }).from(jobs).orderBy(asc(jobs.startsAt)),
  ]);
  return rows.map(({ booking, client }) => {
    const own = jobRows.filter((j) => j.bookingId === booking.id);
    return {
      id: booking.id,
      client: booking.clientAlias ?? client,
      hidden: !!booking.clientAlias,
      service: booking.service,
      mode: booking.mode,
      rider: booking.rider,
      status: booking.status,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      planUntil: booking.recurrence?.to ?? null,
      estimate: booking.estimate,
      jobs: own.length,
      done: own.filter((j) => j.status === 'completed').length,
      firstCode: own[0]?.code ?? null,
      createdAt: booking.createdAt,
    };
  });
}

/** The crew roster: role, duty, experience and workload. No ratings, as on every crew view. */
export async function crewRoster(db: Db, now = new Date()) {
  const since = klAt(now, -29, '00:00');
  const today = klDateString(now);
  const [rows, work, prefs] = await Promise.all([
    db
      .select({ user: users, profile: crewProfiles })
      .from(crewProfiles)
      .innerJoin(users, eq(users.id, crewProfiles.userId))
      .orderBy(asc(users.displayName)),
    db
      .select({ crewId: jobCrew.crewUserId, status: jobs.status, startsAt: jobs.startsAt })
      .from(jobCrew)
      .innerJoin(jobs, eq(jobs.id, jobCrew.jobId))
      .where(gte(jobs.startsAt, since)),
    db.select({ crewId: preferredCrew.crewUserId }).from(preferredCrew),
  ]);
  return rows.map(({ user, profile }) => {
    const mine = work.filter((w) => w.crewId === user.id);
    return {
      id: user.id,
      name: user.displayName,
      code: profile.code,
      roleTitle: profile.roleTitle,
      onDuty: profile.onDuty,
      homeArea: profile.homeArea,
      yearsSecurity: profile.yearsSecurity,
      yearsCompany: profile.yearsCompany,
      languages: profile.languages,
      certifications: profile.certifications,
      childrenCleared: profile.childrenCleared,
      services: profile.services as ServiceKey[],
      jobsToday: mine.filter((w) => klDateString(w.startsAt) === today && w.status !== 'cancelled').length,
      completed30: mine.filter((w) => w.status === 'completed').length,
      preferredBy: prefs.filter((p) => p.crewId === user.id).length,
    };
  });
}

/** Clients with masked phones, booking counts and what they owe. */
export async function clientList(db: Db, now = new Date()) {
  const [rows, bookingRows, jobRows, invoiceRows] = await Promise.all([
    db
      .select({ user: users, note: clientProfiles.accountNote })
      .from(users)
      .leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
      .where(eq(users.role, 'client'))
      .orderBy(asc(users.displayName)),
    db.select({ id: bookings.id, clientId: bookings.clientUserId, alias: bookings.clientAlias }).from(bookings),
    db.select({ bookingId: jobs.bookingId, startsAt: jobs.startsAt, status: jobs.status }).from(jobs).where(gte(jobs.endsAt, now)),
    db.select({ clientId: invoices.clientUserId, status: invoices.status, total: invoices.total }).from(invoices),
  ]);
  return rows.map(({ user, note }) => {
    const own = bookingRows.filter((b) => b.clientId === user.id);
    const ids = new Set(own.map((b) => b.id));
    const upcoming = jobRows.filter((j) => ids.has(j.bookingId) && j.status !== 'cancelled');
    const unpaid = invoiceRows.filter((i) => i.clientId === user.id && i.status === 'unpaid');
    const aliases = [...new Set(own.map((b) => b.alias).filter((a): a is string => !!a))];
    return {
      id: user.id,
      // A client who books under a code stays behind it here too; the name is revealed (and logged) on a job.
      name: aliases.length ? aliases.join(', ') : user.displayName,
      hidden: aliases.length > 0,
      accountNote: aliases.length ? null : note,
      phone: maskPhone(user.phone),
      bookings: own.length,
      upcomingJobs: upcoming.length,
      unpaidCount: unpaid.length,
      unpaidTotal: unpaid.reduce((s, i) => s + i.total, 0),
    };
  });
}

/** Jobs and revenue per day for the last `days` days (today included), and per service. */
export async function reportDays(db: Db, now = new Date(), days = 14) {
  const since = klAt(now, -(days - 1), '00:00');
  const until = klAt(now, 1, '00:00');
  const rows = await db
    .select({ startsAt: jobs.startsAt, status: jobs.status, price: jobs.price, service: bookings.service })
    .from(jobs)
    .innerJoin(bookings, eq(bookings.id, jobs.bookingId))
    .where(gte(jobs.startsAt, since));
  const counted = rows.filter((r) => r.status !== 'cancelled' && r.startsAt < until);
  const daysList = Array.from({ length: days }, (_, i) => {
    const date = klAt(now, i - (days - 1), '12:00');
    const key = klDateString(date);
    const dayRows = counted.filter((r) => klDateString(r.startsAt) === key);
    return {
      key,
      label: formatDay(date),
      jobs: dayRows.length,
      completed: dayRows.filter((r) => r.status === 'completed').length,
      revenue: dayRows.reduce((s, r) => s + r.price, 0),
    };
  });
  const services = (['private_driver', 'secure_escort', 'close_protection'] as ServiceKey[]).map((service) => {
    const own = counted.filter((r) => r.service === service);
    return { service, jobs: own.length, revenue: own.reduce((s, r) => s + r.price, 0) };
  });
  const issued = await db
    .select({ total: invoices.total, status: invoices.status })
    .from(invoices)
    .where(gte(invoices.issuedAt, since));
  return {
    days: daysList,
    services,
    totals: {
      jobs: counted.length,
      revenue: counted.reduce((s, r) => s + r.price, 0),
      invoiced: issued.reduce((s, i) => s + i.total, 0),
      paid: issued.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total, 0),
    },
  };
}

