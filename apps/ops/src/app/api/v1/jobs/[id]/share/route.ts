import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { createShareLink } from '@/server/live';

export const dynamic = 'force-dynamic';

/** The client gets the share-trip link for their job (the same link every time). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  const result = await createShareLink(db, viewer, id);
  if (!result.ok) return apiError(result.status, result.code, 'Only the client who booked can share this trip.');
  const origin = process.env.PUBLIC_BASE_URL || new URL(req.url).origin;
  return json({ path: result.path, url: `${origin}${result.path}` });
}
