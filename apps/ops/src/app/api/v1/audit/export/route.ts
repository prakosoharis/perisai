import { klDateString } from '@perisai/shared';
import { exportAccessLog, parseAuditFilters } from '@/server/audit';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, unauthorized } from '@/server/http';

export const dynamic = 'force-dynamic';

/** The access log as CSV, with the same filters as the Security and audit page. Ops only; every export is logged. */
export async function GET(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const filters = parseAuditFilters(Object.fromEntries(new URL(req.url).searchParams));
  const result = await exportAccessLog(db, viewer, filters, clientIp(req));
  if (!result.ok) return apiError(403, 'forbidden', 'Only ops can export the access log.');
  return new Response(result.csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="perisai-access-log-${klDateString(new Date())}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
