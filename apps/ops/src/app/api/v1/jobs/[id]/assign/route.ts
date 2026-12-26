import { assignRequestSchema } from '@perisai/shared';
import { logAccess } from '@/server/access-log';
import { assignCrew, unassignCrew, type AssignResult } from '@/server/assign';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';

export const dynamic = 'force-dynamic';

async function handle(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
  action: 'assign' | 'unassign',
) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  if (viewer.role !== 'ops') {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'job',
      entityId: id,
      summary: `Blocked: ${viewer.displayName} (${viewer.role}) tried to change the crew on ${id}`,
      ip: clientIp(req),
    });
    return apiError(403, 'forbidden', 'Only ops can assign crew.');
  }
  const parsed = assignRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return apiError(400, 'invalid_request', 'Send the crew member id as crewId.');
  const result: AssignResult =
    action === 'assign'
      ? await assignCrew(db, viewer, id, parsed.data.crewId)
      : await unassignCrew(db, viewer, id, parsed.data.crewId);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json(result);
}

/** Ops puts a crew member on a job (and on the rest of a repeat plan they are free for). */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, ctx, 'assign');
}

/** Ops takes a crew member off a job that has not started. */
export function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, ctx, 'unassign');
}
