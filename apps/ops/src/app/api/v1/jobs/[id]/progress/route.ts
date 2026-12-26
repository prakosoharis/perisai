import { crewActionSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { crewAction } from '@/server/crew-actions';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { getJobForViewer } from '@/server/jobs';

export const dynamic = 'force-dynamic';

/** The assigned crew member moves the job on: on_the_way, arrived, check_in or complete. Returns the job. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  const parsed = crewActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Send an action.');
  const ip = clientIp(req);
  const result = await crewAction(db, viewer, id, parsed.data, { ip });
  if (!result.ok) return apiError(result.status, result.code, result.message);
  const job = await getJobForViewer(db, viewer, id, { ip });
  return job.ok ? json({ job: job.job }) : apiError(job.status, job.code, job.message);
}
