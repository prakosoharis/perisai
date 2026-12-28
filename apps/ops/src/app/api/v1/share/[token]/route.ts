import { getDb } from '@/server/db';
import { apiError, clientIp, json } from '@/server/http';
import { sharedTrip } from '@/server/live';

export const dynamic = 'force-dynamic';

/** Public: what a share-trip link shows. No sign-in; the long random token is the key. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const result = await sharedTrip(getDb(), token, { ip: clientIp(req) });
  if (!result.ok) {
    return result.status === 410
      ? apiError(410, 'expired', 'This trip has ended.')
      : apiError(404, 'not_found', 'This link does not work.');
  }
  return json({ trip: result.trip });
}
