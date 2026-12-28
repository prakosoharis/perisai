import { payInvoiceSchema } from '@perisai/shared';
import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';
import { payInvoice } from '@/server/invoices';

export const dynamic = 'force-dynamic';

/** Mocked FPX: the client picked a bank and approved on the demo bank page. No money moves. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const parsed = payInvoiceSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Pick a bank.');
  const result = await payInvoice(db, viewer, (await ctx.params).id, parsed.data.bank);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ invoice: { status: 'paid', reference: result.reference, paidAt: result.paidAt } });
}
