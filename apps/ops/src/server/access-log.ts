import 'server-only';
import { schema, type Db } from '@perisai/db';
import type { Viewer } from '@perisai/rules';
import { and, eq, gte } from 'drizzle-orm';

type Action = (typeof schema.accessActionEnum.enumValues)[number];

export interface AccessEvent {
  viewer: Viewer | null;
  actorLabel?: string;
  action: Action;
  outcome?: 'allowed' | 'blocked';
  entityType?: string;
  entityId?: string;
  summary: string;
  ip?: string | null;
  /**
   * Skip the write if the same actor logged the same action on the same entity
   * within this many minutes. Keeps polling screens from flooding the log.
   */
  dedupeMinutes?: number;
}

/** Appends one line to the access log. Never updates or deletes. */
export async function logAccess(db: Db, e: AccessEvent): Promise<void> {
  if (e.dedupeMinutes && e.viewer && e.entityId) {
    const since = new Date(Date.now() - e.dedupeMinutes * 60_000);
    const recent = await db
      .select({ id: schema.accessLog.id })
      .from(schema.accessLog)
      .where(
        and(
          eq(schema.accessLog.actorUserId, e.viewer.userId),
          eq(schema.accessLog.action, e.action),
          eq(schema.accessLog.entityId, e.entityId),
          gte(schema.accessLog.at, since),
        ),
      )
      .limit(1);
    if (recent.length > 0) return;
  }

  await db.insert(schema.accessLog).values({
    at: new Date(),
    actorUserId: e.viewer?.userId ?? null,
    actorLabel: e.viewer?.displayName ?? e.actorLabel ?? 'Unknown',
    action: e.action,
    outcome: e.outcome ?? 'allowed',
    entityType: e.entityType ?? null,
    entityId: e.entityId ?? null,
    summary: e.summary,
    ip: e.ip ?? null,
  });
}
