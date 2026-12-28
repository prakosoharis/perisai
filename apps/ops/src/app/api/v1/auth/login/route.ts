import { loginRequestSchema } from '@perisai/shared';
import { logAccess } from '@/server/access-log';
import { login } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const parsed = loginRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'invalid_request', 'Email, password and app are required.');

  const db = getDb();
  const result = await login(db, parsed.data);
  if (!result.ok) {
    await logAccess(db, {
      viewer: null,
      actorLabel: parsed.data.email,
      action: 'login_failed',
      outcome: 'blocked',
      entityType: 'app',
      entityId: parsed.data.app,
      summary: `Failed sign-in to the ${parsed.data.app} app for ${parsed.data.email}`,
      ip: clientIp(req),
    });
    return result.reason === 'wrong_app'
      ? apiError(403, 'wrong_app', 'This account cannot sign in to this app.')
      : apiError(401, 'wrong_details', 'That email and password do not match.');
  }
  await logAccess(db, {
    viewer: { userId: result.user.id, role: result.user.role, displayName: result.user.displayName },
    action: 'login',
    entityType: 'app',
    entityId: parsed.data.app,
    summary: `${result.user.displayName} signed in to the ${parsed.data.app} app`,
    ip: clientIp(req),
  });
  return json({ token: result.token, expiresAt: result.expiresAt.toISOString(), user: result.user });
}
