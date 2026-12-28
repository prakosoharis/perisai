import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, unauthorized } from '@/server/http';
import { readJobFile } from '@/server/trip';

export const dynamic = 'force-dynamic';

/** A receipt photo, for the job's crew, its client and ops. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string; expenseId: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id, expenseId } = await ctx.params;
  const result = await readJobFile(db, viewer, id, { expenseId: Number(expenseId) || 0 }, clientIp(req));
  if (!result.ok) return apiError(result.status, result.code, result.message);
  if ('redirect' in result) return new Response(null, { status: 302, headers: { Location: result.redirect } });
  return new Response(result.file.body as BodyInit, {
    headers: { 'Content-Type': result.file.contentType, 'Cache-Control': 'private, max-age=86400' },
  });
}
