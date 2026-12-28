import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { cancelSos } from '@/server/sos';

export const dynamic = 'force-dynamic';

/** The person who raised it cancels a mistaken press, until ops acknowledges. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError(404, 'not_found', 'No such alert.');
  const result = await cancelSos(db, viewer, id);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ sos: result.sos });
}
