import 'server-only';
import { nearestArea } from '@perisai/config';
import { schema, type Db } from '@perisai/db';
import { isAssignedCrew, pickBackup, type Viewer } from '@perisai/rules';
import { maskPhone, t, type SosStatus } from '@perisai/shared';
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { logAccess } from './access-log';
import { loadJobRecords } from './jobs';
import { notify } from './notify';

const { sosAlerts, jobs, jobCrew, crewPositions, crewProfiles, users } = schema;
type Row = typeof sosAlerts.$inferSelect;
const LIVE = ['en_route', 'handover', 'in_progress'] as const;

function stateOf(row: Row): SosStatus['state'] {
  if (row.cancelledAt) return 'cancelled';
  if (row.resolvedAt) return 'resolved';
  if (row.acknowledgedAt) return 'acknowledged';
  return 'sent';
}

async function toStatus(db: Db, row: Row): Promise<SosStatus> {
  const [job] = row.jobId
    ? await db.select({ code: jobs.code }).from(jobs).where(eq(jobs.id, row.jobId))
    : [];
  const [ack] = row.acknowledgedBy
    ? await db
        .select({ name: users.displayName })
        .from(users)
        .where(eq(users.id, row.acknowledgedBy))
    : [];
  return {
    id: row.id,
    state: stateOf(row),
    jobCode: job?.code ?? null,
    raisedAt: row.raisedAt.toISOString(),
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
    acknowledgedBy: ack?.name ?? null,
    backup: (row.backup ?? []).map(({ name, etaMinutes }) => ({ name, etaMinutes })),
  };
}

/** The person's latest SOS that is still open (or was closed in the last 10 minutes, so the app can show the outcome). */
export async function mySos(db: Db, viewer: Viewer, now = new Date()): Promise<SosStatus | null> {
  const [row] = await db
    .select()
    .from(sosAlerts)
    .where(
      and(
        eq(sosAlerts.raisedBy, viewer.userId),
        gte(sosAlerts.raisedAt, new Date(now.getTime() - 12 * 3_600_000)),
      ),
    )
    .orderBy(desc(sosAlerts.raisedAt))
    .limit(1);
  if (!row) return null;
  const closedAt = row.cancelledAt ?? row.resolvedAt;
  if (closedAt && now.getTime() - closedAt.getTime() > 10 * 60_000) return null;
  return toStatus(db, row);
}

/** The crew member's latest reported position, if recent. */
async function lastPosition(db: Db, crewId: string, now: Date) {
  const [p] = await db
    .select({ lat: crewPositions.lat, lng: crewPositions.lng })
    .from(crewPositions)
    .where(
      and(
        eq(crewPositions.crewUserId, crewId),
        gte(crewPositions.at, new Date(now.getTime() - 2 * 3_600_000)),
      ),
    )
    .orderBy(desc(crewPositions.at))
    .limit(1);
  return p ?? null;
}

export type SosResult =
  | { ok: true; sos: SosStatus }
  | { ok: false; status: 403 | 404 | 409; code: string; message: string };

/**
 * Raises an SOS. Crew may raise one at any time (on their own job or without
 * one); a client only on their own trip while it is under way. A second press
 * returns the alert already open.
 */
export async function raiseSos(
  db: Db,
  viewer: Viewer,
  input: { job?: string; lat?: number; lng?: number },
  opts: { now?: Date; ip?: string | null } = {},
): Promise<SosResult> {
  const now = opts.now ?? new Date();
  if (viewer.role === 'ops')
    return { ok: false, status: 403, code: 'forbidden', message: 'Ops do not raise an SOS.' };

  const [record] = input.job ? await loadJobRecords(db, eq(jobs.code, input.job)) : [];
  if (input.job && !record)
    return { ok: false, status: 404, code: 'not_found', message: 'No such job.' };
  const allowed =
    viewer.role === 'crew'
      ? !record || isAssignedCrew(viewer, record)
      : !!record &&
        record.clientUserId === viewer.userId &&
        (LIVE as readonly string[]).includes(record.status);
  if (!allowed) {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'job',
      entityId: record?.code,
      summary: `Blocked: ${viewer.displayName} tried to raise an SOS on ${record?.code ?? 'a job'} that is not theirs`,
      ip: opts.ip,
    });
    return {
      ok: false,
      status: 403,
      code: 'forbidden',
      message: 'You can raise an alert only on your own trip.',
    };
  }

  const [open] = await db
    .select()
    .from(sosAlerts)
    .where(
      and(
        eq(sosAlerts.raisedBy, viewer.userId),
        isNull(sosAlerts.resolvedAt),
        isNull(sosAlerts.cancelledAt),
      ),
    )
    .limit(1);
  if (open) return { ok: true, sos: await toStatus(db, open) };

  // Where: the phone's position if sent, else the last report, else the trip's pickup.
  const crewId = viewer.role === 'crew' ? viewer.userId : record?.crew[0]?.id;
  const reported = crewId ? await lastPosition(db, crewId, now) : null;
  const pickup = record?.stops[0];
  const lat = input.lat ?? reported?.lat ?? pickup?.lat ?? null;
  const lng = input.lng ?? reported?.lng ?? pickup?.lng ?? null;

  const [row] = await db
    .insert(sosAlerts)
    .values({
      jobId: record?.id ?? null,
      raisedBy: viewer.userId,
      raisedRole: viewer.role,
      lat,
      lng,
      raisedAt: now,
    })
    .returning();
  return { ok: true, sos: await toStatus(db, row!) };
}

/** The person who raised it may cancel a mistaken press until ops acknowledges. */
export async function cancelSos(
  db: Db,
  viewer: Viewer,
  id: string,
  now = new Date(),
): Promise<SosResult> {
  const [row] = await db.select().from(sosAlerts).where(eq(sosAlerts.id, id)).limit(1);
  if (!row) return { ok: false, status: 404, code: 'not_found', message: 'No such alert.' };
  if (row.raisedBy !== viewer.userId)
    return { ok: false, status: 403, code: 'forbidden', message: 'Not your alert.' };
  if (stateOf(row) !== 'sent') {
    return {
      ok: false,
      status: 409,
      code: 'already_handled',
      message: 'Ops are already handling this alert.',
    };
  }
  const [updated] = await db
    .update(sosAlerts)
    .set({ cancelledAt: now })
    .where(eq(sosAlerts.id, id))
    .returning();
  return { ok: true, sos: await toStatus(db, updated!) };
}

/**
 * Ops acknowledges and sends backup: the two nearest crew who are on duty and
 * free. The person who raised it and the backup team are notified.
 */
export async function acknowledgeSos(
  db: Db,
  viewer: Viewer,
  id: string,
  now = new Date(),
): Promise<SosResult> {
  if (viewer.role !== 'ops')
    return { ok: false, status: 403, code: 'forbidden', message: 'Only ops acknowledge an SOS.' };
  const [row] = await db.select().from(sosAlerts).where(eq(sosAlerts.id, id)).limit(1);
  if (!row) return { ok: false, status: 404, code: 'not_found', message: 'No such alert.' };
  if (stateOf(row) !== 'sent') return { ok: true, sos: await toStatus(db, row) };

  const busy = await db
    .select({ id: jobCrew.crewUserId })
    .from(jobCrew)
    .innerJoin(jobs, eq(jobs.id, jobCrew.jobId))
    .where(inArray(jobs.status, [...LIVE]));
  const onDuty = await db
    .select({
      id: users.id,
      name: users.displayName,
      lat: crewProfiles.homeLat,
      lng: crewProfiles.homeLng,
    })
    .from(crewProfiles)
    .innerJoin(users, eq(users.id, crewProfiles.userId))
    .where(eq(crewProfiles.onDuty, true));
  const free = onDuty.filter((c) => c.id !== row.raisedBy && !busy.some((b) => b.id === c.id));
  const candidates = await Promise.all(
    free.map(async (c) => ({
      id: c.id,
      name: c.name,
      position: (await lastPosition(db, c.id, now)) ?? { lat: c.lat, lng: c.lng },
    })),
  );
  const at = row.lat !== null && row.lng !== null ? { lat: row.lat, lng: row.lng } : null;
  const team = at
    ? pickBackup(candidates, at).map(({ id, name, etaMinutes }) => ({ id, name, etaMinutes }))
    : [];

  const [updated] = await db
    .update(sosAlerts)
    .set({ acknowledgedAt: now, acknowledgedBy: viewer.userId, backup: team })
    .where(and(eq(sosAlerts.id, id), isNull(sosAlerts.acknowledgedAt)))
    .returning();
  const status = await toStatus(db, updated ?? row);

  const [raiser] = await db
    .select({ name: users.displayName })
    .from(users)
    .where(eq(users.id, row.raisedBy));
  const eta = team.length ? Math.max(...team.map((m) => m.etaMinutes)) : null;
  await notify(db, [row.raisedBy], {
    kind: 'sos_acknowledged',
    title: t('notices.sosAcknowledgedTitle'),
    body: eta
      ? t('notices.sosAcknowledgedBody', {
          names: team.map((m) => m.name).join(' and '),
          minutes: eta,
        })
      : t('notices.sosAcknowledgedNoBackup'),
    jobCode: status.jobCode,
  });
  if (at) {
    await notify(
      db,
      team.map((m) => m.id),
      {
        kind: 'backup_needed',
        title: t('notices.backupTitle'),
        body: t('notices.backupBody', {
          name: raiser?.name ?? '',
          area: nearestArea(at.lat, at.lng).name,
        }),
        jobCode: null,
      },
    );
  }
  return { ok: true, sos: status };
}

/** Ops closes the alert once the situation is safe. */
export async function resolveSos(
  db: Db,
  viewer: Viewer,
  id: string,
  now = new Date(),
): Promise<SosResult> {
  if (viewer.role !== 'ops')
    return { ok: false, status: 403, code: 'forbidden', message: 'Only ops resolve an SOS.' };
  const [row] = await db.select().from(sosAlerts).where(eq(sosAlerts.id, id)).limit(1);
  if (!row) return { ok: false, status: 404, code: 'not_found', message: 'No such alert.' };
  if (row.resolvedAt || row.cancelledAt) return { ok: true, sos: await toStatus(db, row) };
  const [updated] = await db
    .update(sosAlerts)
    .set({
      resolvedAt: now,
      resolvedBy: viewer.userId,
      acknowledgedAt: row.acknowledgedAt ?? now,
      acknowledgedBy: row.acknowledgedBy ?? viewer.userId,
    })
    .where(eq(sosAlerts.id, id))
    .returning();
  await notify(db, [row.raisedBy], {
    kind: 'sos_resolved',
    title: t('notices.sosResolvedTitle'),
    body: t('notices.sosResolvedBody'),
    jobCode: null,
  });
  return { ok: true, sos: await toStatus(db, updated!) };
}

export interface OpenSos {
  id: string;
  state: 'sent' | 'acknowledged';
  raisedAt: Date;
  raisedRole: 'client' | 'crew' | 'ops';
  /** Who raised it, as ops sees them (an alias for hidden clients). */
  who: string;
  whoId: string;
  phoneMasked: string | null;
  jobCode: string | null;
  service: string | null;
  place: string | null;
  lat: number | null;
  lng: number | null;
  acknowledgedAt: Date | null;
  acknowledgedBy: string | null;
  backup: { name: string; etaMinutes: number }[];
}

/** SOS alerts that are not resolved or cancelled, newest first, for the dashboard banner and map. */
export async function openSosAlerts(db: Db): Promise<OpenSos[]> {
  const rows = await db
    .select({ sos: sosAlerts, name: users.displayName, phone: users.phone })
    .from(sosAlerts)
    .innerJoin(users, eq(users.id, sosAlerts.raisedBy))
    .where(and(isNull(sosAlerts.resolvedAt), isNull(sosAlerts.cancelledAt)))
    .orderBy(desc(sosAlerts.raisedAt));
  const jobIds = rows.map((r) => r.sos.jobId).filter((x): x is string => !!x);
  const records = jobIds.length ? await loadJobRecords(db, inArray(jobs.id, jobIds)) : [];
  const ackIds = rows.map((r) => r.sos.acknowledgedBy).filter((x): x is string => !!x);
  const acks = ackIds.length
    ? await db
        .select({ id: users.id, name: users.displayName })
        .from(users)
        .where(inArray(users.id, ackIds))
    : [];
  return rows.map(({ sos, name, phone }) => {
    const job = records.find((r) => r.id === sos.jobId);
    const who = sos.raisedRole === 'client' && job?.clientAlias ? job.clientAlias : name;
    return {
      id: sos.id,
      state: sos.acknowledgedAt ? 'acknowledged' : 'sent',
      raisedAt: sos.raisedAt,
      raisedRole: sos.raisedRole,
      who,
      whoId: sos.raisedBy,
      phoneMasked: maskPhone(phone),
      jobCode: job?.code ?? null,
      service: job?.service ?? null,
      place:
        sos.lat !== null && sos.lng !== null
          ? nearestArea(sos.lat, sos.lng).name
          : (job?.pickupArea ?? null),
      lat: sos.lat,
      lng: sos.lng,
      acknowledgedAt: sos.acknowledgedAt,
      acknowledgedBy: acks.find((a) => a.id === sos.acknowledgedBy)?.name ?? null,
      backup: (sos.backup ?? []).map(({ name: n, etaMinutes }) => ({ name: n, etaMinutes })),
    };
  });
}
