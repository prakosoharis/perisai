import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { json, unauthorized } from '@/server/http';
import { mySos } from '@/server/sos';

export const dynamic = 'force-dynamic';

/** The signed-in person's open SOS (or one closed in the last minutes), for the app's SOS screen. */
export async function GET(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  return json({ sos: await mySos(db, viewer) });
}
