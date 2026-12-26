import 'server-only';
import { createHmac, randomBytes } from 'node:crypto';
import { schema, verifyPassword, type Db } from '@perisai/db';
import type { Viewer } from '@perisai/rules';
import { maskPhone, type Role, type SessionUser } from '@perisai/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { env } from './env';

export const SESSION_COOKIE = 'perisai_session';

const DAY = 86_400_000;
/** Phones stay signed in for the length of a demo period; the dashboard re-asks weekly. */
const SESSION_TTL: Record<Role, number> = { client: 30 * DAY, crew: 30 * DAY, ops: 7 * DAY };

/** Tokens are random; only their HMAC is stored, so a database copy cannot be replayed. */
export function hashToken(token: string): string {
  return createHmac('sha256', env.authSecret).update(token).digest('hex');
}

export type LoginResult =
  | { ok: true; token: string; expiresAt: Date; user: SessionUser }
  | { ok: false; reason: 'wrong_details' | 'wrong_app' };

/** Checks the password and that the account belongs to the app signing in, then opens a session. */
export async function login(
  db: Db,
  input: { email: string; password: string; app: Role },
): Promise<LoginResult> {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, input.email)).limit(1);
  // Verify against a dummy hash when the user does not exist, so timing does not reveal valid emails.
  const ok = await verifyPassword(
    input.password,
    user?.passwordHash ?? 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA',
  );
  if (!user || !ok) return { ok: false, reason: 'wrong_details' };
  if (user.role !== input.app) return { ok: false, reason: 'wrong_app' };

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL[user.role]);
  await db.insert(schema.sessions).values({
    userId: user.id,
    tokenHash: hashToken(token),
    app: input.app,
    expiresAt,
  });
  return { ok: true, token, expiresAt, user: await sessionUser(db, user) };
}

export async function revokeToken(db: Db, token: string): Promise<void> {
  await db
    .update(schema.sessions)
    .set({ revokedAt: new Date() })
    .where(eq(schema.sessions.tokenHash, hashToken(token)));
}

/** Resolves a token to the viewer, or null if it is unknown, expired or revoked. */
export async function viewerFromToken(db: Db, token: string): Promise<Viewer | null> {
  const [row] = await db
    .select({ id: schema.users.id, role: schema.users.role, displayName: schema.users.displayName })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(
      and(
        eq(schema.sessions.tokenHash, hashToken(token)),
        isNull(schema.sessions.revokedAt),
        gt(schema.sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return row ? { userId: row.id, role: row.role, displayName: row.displayName } : null;
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

/**
 * The token for an API request: the mobile apps send `Authorization: Bearer`,
 * the dashboard sends its session cookie. Cookie auth on a state-changing
 * request must come from the same origin.
 */
export function tokenFromRequest(req: Request): string | null {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) return auth.slice('Bearer '.length).trim() || null;

  const cookie = readCookie(req, SESSION_COOKIE);
  if (!cookie) return null;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.get('origin');
    if (!origin || new URL(origin).host !== new URL(req.url).host) return null;
  }
  return cookie;
}

export async function viewerFromRequest(db: Db, req: Request): Promise<Viewer | null> {
  const token = tokenFromRequest(req);
  return token ? viewerFromToken(db, token) : null;
}

export async function sessionUser(db: Db, user: typeof schema.users.$inferSelect): Promise<SessionUser> {
  const base: SessionUser = {
    id: user.id,
    role: user.role,
    displayName: user.displayName,
    email: user.email,
    phoneMasked: maskPhone(user.phone),
  };
  if (user.role !== 'crew') return base;
  const [profile] = await db
    .select({ code: schema.crewProfiles.code, onDuty: schema.crewProfiles.onDuty })
    .from(schema.crewProfiles)
    .where(eq(schema.crewProfiles.userId, user.id))
    .limit(1);
  return { ...base, crewCode: profile?.code, onDuty: profile?.onDuty ?? false };
}
