import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { acknowledgeSos } from '@/server/sos';

export const dynamic = 'force-dynamic';

/** Ops acknowledges and sends the nearest free crew as backup. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError(404, 'not_found', 'No such alert.');
  const result = await acknowledgeSos(db, viewer, id);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ sos: result.sos });
}
