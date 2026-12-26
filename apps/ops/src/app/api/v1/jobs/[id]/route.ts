import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { getJobForViewer } from '@/server/jobs';

export const dynamic = 'force-dynamic';

/**
 * One job, redacted for the viewer. Crew opening a job that is not theirs get
 * 403 and the attempt is logged. Ops may add ?reveal=client or ?reveal=children
 * (logged) to see hidden details.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();

  const { id } = await ctx.params;
  const revealParam = new URL(req.url).searchParams.get('reveal');
  const reveal = revealParam === 'client' || revealParam === 'children' ? revealParam : undefined;

  const result = await getJobForViewer(db, viewer, id, { reveal, ip: clientIp(req) });
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ job: result.job });
}
