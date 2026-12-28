import 'server-only';
import { seedDemo, type Db } from '@perisai/db';
import type { Viewer } from '@perisai/rules';
import { logAccess } from './access-log';

/**
 * "Reset demo": restores the sample data so the demo can be run again.
 * Accounts and sessions are kept, so phones that are signed in stay signed in.
 * Ops only; the reset is the first line of the fresh access log.
 */
export async function resetDemo(
  db: Db,
  viewer: Viewer,
  ip?: string | null,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; code: 'forbidden' | 'not_configured' }> {
  if (viewer.role !== 'ops') return { ok: false, code: 'forbidden' };
  const password = process.env.DEMO_PASSWORD;
  if (!password) return { ok: false, code: 'not_configured' };
  await seedDemo(db, { password, now });
  await logAccess(db, {
    viewer,
    action: 'demo_reset',
    entityType: 'demo',
    entityId: 'seed',
    summary: `${viewer.displayName} reset the demo to the sample data`,
    ip,
  });
  return { ok: true };
}
