import 'server-only';
import { schema, type Db } from '@perisai/db';
import type { Viewer } from '@perisai/rules';
import type { AppNotification } from '@perisai/shared';
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm';

const { notifications } = schema;

/**
 * Leaves a notice for people's apps, which poll for it and show a banner.
 * Real push (Expo push with Firebase) can be sent from here later.
 */
export async function notify(
  db: Pick<Db, 'insert'>,
  userIds: string[],
  n: { kind: AppNotification['kind']; title: string; body: string; jobCode?: string | null },
): Promise<void> {
  if (userIds.length === 0) return;
  await db
    .insert(notifications)
    .values(
      userIds.map((userId) => ({
        userId,
        kind: n.kind,
        title: n.title,
        body: n.body,
        jobCode: n.jobCode ?? null,
      })),
    );
}

/** Unread notices from the last day, newest first. */
export async function unreadNotifications(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<AppNotification[]> {
  const rows = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, viewer.userId),
        isNull(notifications.readAt),
        gte(notifications.createdAt, new Date(now.getTime() - 24 * 3_600_000)),
      ),
    )
    .orderBy(desc(notifications.id))
    .limit(20);
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as AppNotification['kind'],
    title: r.title,
    body: r.body,
    jobCode: r.jobCode,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function markRead(db: Db, viewer: Viewer, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, viewer.userId), inArray(notifications.id, ids)));
}
