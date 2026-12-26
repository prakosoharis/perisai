import { handoverConfirmSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { confirmCarHandover } from '@/server/crew-actions';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { getJobForViewer } from '@/server/jobs';

export const dynamic = 'force-dynamic';

/** Confirms the car handover once all six photos are in; the job starts. Returns the job. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  const parsed = handoverConfirmSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return apiError(400, 'invalid_request', 'Enter the odometer and fuel level.');
  const ip = clientIp(req);
  const result = await confirmCarHandover(db, viewer, id, parsed.data, { ip });
  if (!result.ok) return apiError(result.status, result.code, result.message);
  const job = await getJobForViewer(db, viewer, id, { ip });
  return job.ok ? json({ job: job.job }) : apiError(job.status, job.code, job.message);
}
