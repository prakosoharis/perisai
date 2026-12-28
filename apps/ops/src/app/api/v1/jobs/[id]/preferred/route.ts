import { preferredSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { setPreferred } from '@/server/trip';

export const dynamic = 'force-dynamic';

/** The client saves or removes the trip's crew member as their preferred driver. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const parsed = preferredSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Send on: true or false.');
  const result = await setPreferred(db, viewer, (await ctx.params).id, parsed.data.on);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ preferred: result.preferred });
}
