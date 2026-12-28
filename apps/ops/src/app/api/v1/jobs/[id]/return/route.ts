import { carReturnSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { getJobForViewer } from '@/server/jobs';
import { confirmCarReturn } from '@/server/trip';

export const dynamic = 'force-dynamic';

/** Crew give the car back after the four return photos; the job completes and the invoice is issued. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id } = await ctx.params;
  const parsed = carReturnSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Enter the odometer and fuel level.');
  const ip = clientIp(req);
  const result = await confirmCarReturn(db, viewer, id, parsed.data, ip);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  const job = await getJobForViewer(db, viewer, id, { ip });
  return job.ok ? json({ job: job.job }) : apiError(job.status, job.code, job.message);
}
