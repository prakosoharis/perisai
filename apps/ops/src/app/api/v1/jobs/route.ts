import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { json, unauthorized } from '@/server/http';
import { listJobsForViewer } from '@/server/jobs';

export const dynamic = 'force-dynamic';

/** Jobs the signed-in user may see: all (ops), their bookings (client) or their assignments (crew). */
export async function GET(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  return json({ jobs: await listJobsForViewer(db, viewer) });
}
