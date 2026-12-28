'use server';

import { loginRequestSchema, t } from '@perisai/shared';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { logAccess } from '@/server/access-log';
import { login, revokeToken, SESSION_COOKIE } from '@/server/auth';
import { getDb } from '@/server/db';
import { env } from '@/server/env';

export interface LoginState {
  error: string | null;
}

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = loginRequestSchema.safeParse({
    email: form.get('email'),
    password: form.get('password'),
    app: 'ops',
  });
  if (!parsed.success) return { error: t('auth.wrongDetails') };

  const db = getDb();
  const result = await login(db, parsed.data);
  if (!result.ok) {
    await logAccess(db, {
      viewer: null,
      actorLabel: parsed.data.email,
      action: 'login_failed',
      outcome: 'blocked',
      entityType: 'app',
      entityId: 'ops',
      summary: `Failed sign-in to the ops dashboard for ${parsed.data.email}`,
      ip: (await headers()).get('x-forwarded-for')?.split(',')[0] ?? null,
    });
    return { error: result.reason === 'wrong_app' ? t('auth.wrongApp') : t('auth.wrongDetails') };
  }

  await logAccess(db, {
    viewer: { userId: result.user.id, role: result.user.role, displayName: result.user.displayName },
    action: 'login',
    entityType: 'app',
    entityId: 'ops',
    summary: `${result.user.displayName} signed in to the ops dashboard`,
    ip: (await headers()).get('x-forwarded-for')?.split(',')[0] ?? null,
  });
  (await cookies()).set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    expires: result.expiresAt,
  });
  redirect('/');
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await revokeToken(getDb(), token);
  jar.delete(SESSION_COOKIE);
  redirect('/login');
}
