import { bookingRequestSchema, type BookingIssueBody } from '@perisai/shared';
import { logAccess } from '@/server/access-log';
import { viewerFromRequest } from '@/server/auth';
import { createBooking, listBookingsForClient } from '@/server/bookings';
import { pastTrips } from '@/server/trip';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';

export const dynamic = 'force-dynamic';

/** The signed-in client's current and upcoming bookings. */
export async function GET(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  if (viewer.role !== 'client') return apiError(403, 'forbidden', 'Only clients have bookings.');
  const [bookings, past] = await Promise.all([listBookingsForClient(db, viewer), pastTrips(db, viewer)]);
  return json({ bookings, past });
}

/**
 * Books a service. Only clients may book. The server checks the booking rules
 * and computes the price itself; 201 for a new booking, 200 when the same
 * requestId was already booked, 422 with `issues` when a rule is broken.
 */
export async function POST(req: Request) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  if (viewer.role !== 'client') {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'booking',
      summary: `Blocked: ${viewer.displayName} (${viewer.role}) tried to create a booking`,
      ip: clientIp(req),
    });
    return apiError(403, 'forbidden', 'Only clients can book.');
  }

  const parsed = bookingRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({ field: i.path.join('.'), code: 'invalid' }));
    const body: BookingIssueBody = {
      error: { code: 'invalid_booking', message: 'Check the booking details.' },
      issues,
    };
    return json(body, 422);
  }

  const result = await createBooking(db, viewer, parsed.data);
  if (!result.ok) {
    const body: BookingIssueBody = {
      error: { code: 'invalid_booking', message: 'This booking breaks a booking rule.' },
      issues: result.issues,
    };
    return json(body, 422);
  }
  return json({ booking: result.booking }, result.created ? 201 : 200);
}
