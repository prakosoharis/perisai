import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { invoicePdfLink } from '@/server/invoices';

export const dynamic = 'force-dynamic';

/** A link to the invoice PDF that works for five minutes, for opening in the phone's browser. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const origin = process.env.PUBLIC_BASE_URL || new URL(req.url).origin;
  const result = await invoicePdfLink(db, viewer, (await ctx.params).id, origin);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ url: result.url });
}
