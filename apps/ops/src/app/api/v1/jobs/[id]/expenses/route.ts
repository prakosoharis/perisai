import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { addExpense, listExpenses } from '@/server/trip';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** Parking and tolls on a job, for its crew, its client and ops. */
export async function GET(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const result = await listExpenses(db, viewer, (await ctx.params).id);
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ expenses: result.expenses });
}

/** Crew add parking or a toll (multipart: kind, amount in sen, optional receipt photo). */
export async function POST(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const form = await req.formData().catch(() => null);
  const kind = form?.get('kind');
  const amount = Number(form?.get('amount'));
  if (!form || (kind !== 'parking' && kind !== 'toll')) return apiError(400, 'invalid_request', 'Send kind and amount.');
  const receipt = form.get('receipt');
  const result = await addExpense(
    db,
    viewer,
    (await ctx.params).id,
    { kind, amount, receipt: receipt instanceof Blob ? new Uint8Array(await receipt.arrayBuffer()) : undefined },
    clientIp(req),
  );
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ expenses: result.expenses }, 201);
}
