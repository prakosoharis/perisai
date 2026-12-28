import { raiseSosSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { raiseSos } from '@/server/sos';

export const dynamic = 'force-dynamic';

/** Crew raise an SOS (with or without a job); a client raises an emergency on their trip under way. */
export async function POST(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const parsed = raiseSosSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Check the alert details.');
  const result = await raiseSos(db, viewer, parsed.data, { ip: clientIp(req) });
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ sos: result.sos }, 201);
}
