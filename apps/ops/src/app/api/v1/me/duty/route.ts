import { dutySchema } from '@perisai/shared';
import { sessionUser, viewerFromRequest } from '@/server/auth';
import { setDuty } from '@/server/crew-actions';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { schema } from '@perisai/db';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

/** Crew go on or off duty. Returns the updated user. */
export async function POST(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const parsed = dutySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Send onDuty.');
  const result = await setDuty(db, viewer, parsed.data.onDuty);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, viewer.userId));
  return json({ user: await sessionUser(db, user!) });
}
