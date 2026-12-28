import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { tripSummary } from '@/server/trip';

export const dynamic = 'force-dynamic';

/** Meet your driver and Trip complete: crew profiles, return report, expenses, invoice, rating. Client and ops. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const result = await tripSummary(db, viewer, (await ctx.params).id, clientIp(req));
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ summary: result.summary });
}
