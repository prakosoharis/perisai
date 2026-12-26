import 'server-only';
import type { Viewer } from '@perisai/rules';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, viewerFromToken } from './auth';
import { getDb } from './db';

/** The signed-in ops user for a dashboard page, or a redirect to /login. */
export async function requireOps(): Promise<Viewer> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const viewer = token ? await viewerFromToken(getDb(), token) : null;
  if (!viewer || viewer.role !== 'ops') redirect('/login');
  return viewer;
}
