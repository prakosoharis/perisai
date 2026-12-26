import { assignPanel } from '@/server/assign';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, notFound, unauthorized } from '@/server/http';

export const dynamic = 'force-dynamic';

/** Ops only: the crew ranked for a job, best match first, and who was left out and why. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  if (viewer.role !== 'ops') return apiError(403, 'forbidden', 'Only ops can see crew matches.');
  const { id } = await ctx.params;
  const panel = await assignPanel(db, id);
  if (!panel) return notFound('No such job.');
  return json({
    job: { code: panel.job.code, crewNeeded: panel.job.crewNeeded },
    assigned: panel.assigned,
    matches: panel.matches.map(({ points: _points, ...m }) => m),
    checked: panel.checked,
    excluded: panel.excluded,
  });
}
