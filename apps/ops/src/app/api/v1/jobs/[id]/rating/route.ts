import { ratingSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { rateTrip } from '@/server/trip';

export const dynamic = 'force-dynamic';

/** The client rates a finished trip, once (internal; never shown on crew profiles). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const parsed = ratingSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Rate from 1 to 5 stars.');
  const result = await rateTrip(db, viewer, (await ctx.params).id, parsed.data);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ ok: true }, 201);
}
