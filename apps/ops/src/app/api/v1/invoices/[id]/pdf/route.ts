import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, unauthorized } from '@/server/http';
import { invoicePdf, viewerFromPdfLink } from '@/server/invoices';

export const dynamic = 'force-dynamic';

/** The invoice PDF, with a session (dashboard) or a five-minute link (apps). Each download is logged. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const { id } = await ctx.params;
  const q = new URL(req.url).searchParams;
  const viewer = q.has('sig') ? await viewerFromPdfLink(db, id, q) : await viewerFromRequest(db, req);
  if (!viewer) return q.has('sig') ? apiError(410, 'expired', 'This link has expired. Open the invoice again.') : unauthorized();
  const result = await invoicePdf(db, viewer, id, clientIp(req));
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return new Response(result.pdf as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${result.filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
