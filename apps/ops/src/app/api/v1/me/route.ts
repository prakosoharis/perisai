import { schema } from '@perisai/db';
import { eq } from 'drizzle-orm';
import { sessionUser, viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { json, unauthorized } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, viewer.userId)).limit(1);
  if (!user) return unauthorized();
  return json({ user: await sessionUser(db, user) });
}
