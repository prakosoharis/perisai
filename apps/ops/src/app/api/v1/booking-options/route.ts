import { viewerFromRequest } from '@/server/auth';
import { bookingOptions } from '@/server/bookings';
import { getDb } from '@/server/db';
import { apiError, json, unauthorized } from '@/server/http';

export const dynamic = 'force-dynamic';

/** Rates, saved places and booking limits for the client app's Book screen. */
export async function GET(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  if (viewer.role !== 'client') return apiError(403, 'forbidden', 'Only clients can book.');
  return json(await bookingOptions(db, viewer));
}
