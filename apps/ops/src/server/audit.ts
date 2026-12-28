import 'server-only';
import { schema, type Db } from '@perisai/db';
import type { Viewer } from '@perisai/rules';
import { klAt } from '@perisai/shared';
import { and, desc, eq, gte, ilike, or, sql, type SQL } from 'drizzle-orm';
import { logAccess } from './access-log';

const { accessLog } = schema;

export type AccessAction = (typeof schema.accessActionEnum.enumValues)[number];
export const ACCESS_ACTIONS = schema.accessActionEnum.enumValues;

/** Labels for the filter and the table, in the order ops think about them. */
export const ACTION_LABELS: Record<AccessAction, string> = {
  blocked: 'Blocked attempt',
  address_view: 'Address viewed',
  route_unlocked: 'Route unlocked',
  client_name_reveal: 'Client name shown',
  children_reveal: "Children's details shown",
  invoice_download: 'Invoice downloaded',
  export: 'Export',
  live_view: 'Live trip viewed',
  login: 'Sign in',
  login_failed: 'Failed sign in',
  demo_reset: 'Demo reset',
};

export const PERIODS = [
  { key: 'today', label: 'Today', days: 0 },
  { key: '7d', label: 'Last 7 days', days: 6 },
  { key: '30d', label: 'Last 30 days', days: 29 },
] as const;

export interface AuditFilters {
  action: AccessAction | 'all';
  outcome: 'allowed' | 'blocked' | 'all';
  period: (typeof PERIODS)[number]['key'];
  q: string;
}

/** Reads the filters from the page's query string; anything unknown falls back to the default. */
export function parseAuditFilters(p: Record<string, string | string[] | undefined>): AuditFilters {
  const one = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '');
  const action = one('action');
  const outcome = one('outcome');
  const period = one('period');
  return {
    action: (ACCESS_ACTIONS as readonly string[]).includes(action) ? (action as AccessAction) : 'all',
    outcome: outcome === 'allowed' || outcome === 'blocked' ? outcome : 'all',
    period: PERIODS.some((x) => x.key === period) ? (period as AuditFilters['period']) : '7d',
    q: one('q').trim().slice(0, 40),
  };
}

export function auditQueryString(f: AuditFilters): string {
  const q = new URLSearchParams();
  if (f.action !== 'all') q.set('action', f.action);
  if (f.outcome !== 'all') q.set('outcome', f.outcome);
  if (f.period !== '7d') q.set('period', f.period);
  if (f.q) q.set('q', f.q);
  const s = q.toString();
  return s ? `?${s}` : '';
}

function where(f: AuditFilters, now: Date): SQL | undefined {
  const days = PERIODS.find((p) => p.key === f.period)!.days;
  const parts: (SQL | undefined)[] = [gte(accessLog.at, klAt(now, -days, '00:00'))];
  if (f.action !== 'all') parts.push(eq(accessLog.action, f.action));
  if (f.outcome !== 'all') parts.push(eq(accessLog.outcome, f.outcome));
  if (f.q) {
    // Escape LIKE wildcards so a search for "50%" means the text, not a pattern.
    const like = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    parts.push(or(ilike(accessLog.summary, like), ilike(accessLog.entityId, like), ilike(accessLog.actorLabel, like)));
  }
  return and(...parts);
}

/** Access-log lines matching the filters, newest first. */
export async function queryAccessLog(db: Db, f: AuditFilters, now = new Date(), limit = 200) {
  return db
    .select({
      id: accessLog.id,
      at: accessLog.at,
      actorLabel: accessLog.actorLabel,
      action: accessLog.action,
      outcome: accessLog.outcome,
      entityType: accessLog.entityType,
      entityId: accessLog.entityId,
      summary: accessLog.summary,
    })
    .from(accessLog)
    .where(where(f, now))
    .orderBy(desc(accessLog.id))
    .limit(limit);
}

/** Today's numbers for the top of the Security and audit page. */
export async function auditToday(db: Db, now = new Date()) {
  const rows = await db
    .select({ action: accessLog.action, outcome: accessLog.outcome, n: sql<number>`count(*)::int` })
    .from(accessLog)
    .where(gte(accessLog.at, klAt(now, 0, '00:00')))
    .groupBy(accessLog.action, accessLog.outcome);
  const count = (test: (r: (typeof rows)[number]) => boolean) => rows.filter(test).reduce((s, r) => s + r.n, 0);
  return {
    blocked: count((r) => r.outcome === 'blocked'),
    addressViews: count((r) => r.action === 'address_view'),
    downloads: count((r) => r.action === 'invoice_download'),
    exports: count((r) => r.action === 'export'),
  };
}

/** Quotes one CSV field and defuses spreadsheet formulas (a field starting with =, +, - or @). */
function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * The filtered access log as CSV, for ops only. The export itself is written
 * to the log, as SPEC section 6 asks; anyone else is blocked and logged.
 */
export async function exportAccessLog(
  db: Db,
  viewer: Viewer,
  f: AuditFilters,
  ip?: string | null,
  now = new Date(),
): Promise<{ ok: true; csv: string; count: number } | { ok: false }> {
  if (viewer.role !== 'ops') {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'access_log',
      entityId: 'export',
      summary: `Blocked: ${viewer.displayName} tried to export the access log`,
      ip,
    });
    return { ok: false };
  }
  const rows = await queryAccessLog(db, f, now, 5000);
  const header = ['Time (UTC)', 'Who', 'Event', 'Outcome', 'Item', 'Details'];
  const lines = rows.map((r) =>
    [r.at.toISOString(), r.actorLabel, ACTION_LABELS[r.action], r.outcome, r.entityId ?? '', r.summary].map(csvField).join(','),
  );
  await logAccess(db, {
    viewer,
    action: 'export',
    entityType: 'access_log',
    entityId: 'access_log',
    summary: `${viewer.displayName} exported ${rows.length} access log ${rows.length === 1 ? 'line' : 'lines'}`,
    ip,
  });
  return { ok: true, csv: [header.map(csvField).join(','), ...lines].join('\r\n') + '\r\n', count: rows.length };
}
