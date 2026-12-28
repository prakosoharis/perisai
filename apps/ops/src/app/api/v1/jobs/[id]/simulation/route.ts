import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { startSimulation, stopSimulation } from '@/server/live';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** Ops starts the demo route simulation for a job under way. */
export async function POST(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const result = await startSimulation(db, viewer, (await ctx.params).id);
  if (!result.ok) return apiError(result.status, result.code, 'Cannot simulate this job.');
  return json({ ok: true });
}

/** Ops stops the simulation; the map shows the phone's own position again. */
export async function DELETE(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const result = await stopSimulation(db, viewer, (await ctx.params).id);
  if (!result.ok) return apiError(result.status, result.code, 'Cannot stop this simulation.');
  return json({ ok: true });
}
