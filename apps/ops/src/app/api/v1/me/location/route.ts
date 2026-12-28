import { positionReportSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { reportPosition } from '@/server/live';

export const dynamic = 'force-dynamic';

/** A crew phone reports where it is. `tracking` tells the app whether a job is live (keep sending). */
export async function POST(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const parsed = positionReportSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Send lat and lng.');
  const { at, heading, speed, accuracy, ...rest } = parsed.data;
  const result = await reportPosition(db, viewer, {
    ...rest,
    heading: heading ?? undefined,
    speed: speed ?? undefined,
    accuracy: accuracy ?? undefined,
    at: at ? new Date(at) : undefined,
  });
  if (!result.ok) return apiError(403, 'forbidden', 'Only crew report a position.');
  return json({ tracking: result.tracking, job: result.job });
}
