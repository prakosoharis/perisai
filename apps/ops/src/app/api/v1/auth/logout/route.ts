import { revokeToken, tokenFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { json } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const token = tokenFromRequest(req);
  if (token) await revokeToken(getDb(), token);
  return json({ ok: true as const });
}
