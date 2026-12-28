import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { liveTrip } from '@/server/live';

export const dynamic = 'force-dynamic';

/** The live trip (crew position, next stop, ETA) for the client who booked it, or for ops. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  const result = await liveTrip(db, viewer, id, { ip: clientIp(req) });
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ trip: result.trip });
}
