import { markReadSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { markRead, unreadNotifications } from '@/server/notify';

export const dynamic = 'force-dynamic';

/** Unread notices for the signed-in person; the apps poll this and show a banner. */
export async function GET(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  return json({ notifications: await unreadNotifications(db, viewer) });
}

/** Marks notices as read (shown or dismissed). */
export async function POST(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const parsed = markReadSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Send the notice ids.');
  await markRead(db, viewer, parsed.data.ids);
  return json({ ok: true });
}
