import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db';
import { apiError, json } from '@/server/http';

export const dynamic = 'force-dynamic';

/** Liveness and database check. Public; returns no data. */
export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return json({ ok: true as const, time: new Date().toISOString() });
  } catch (err) {
    console.error('Health check failed:', err);
    return apiError(503, 'db_unavailable', 'Database not reachable.');
  }
}
