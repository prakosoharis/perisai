import 'server-only';
import { schema, type Db } from '@perisai/db';
import type { JobStatus, JobView } from '@perisai/shared';
import { desc } from 'drizzle-orm';
import type { needsCrewQueue } from './assign';

const { crewProfiles, accessLog } = schema;

export const LIVE: JobStatus[] = ['en_route', 'handover', 'in_progress'];

export interface Kpis {
  activeJobs: number;
  jobsToday: number;
  servicesToday: number;
  crewOnDuty: number;
  crewTotal: number;
  crewAvailable: number;
  revenueToday: number;
}

/** The four numbers at the top of the Today page. `todayJobs` are today's jobs as ops sees them. */
export async function todayKpis(db: Db, todayJobs: JobView[]): Promise<Kpis> {
  const roster = await db
    .select({ userId: crewProfiles.userId, onDuty: crewProfiles.onDuty })
    .from(crewProfiles);
  const live = todayJobs.filter((j) => LIVE.includes(j.status));
  const busy = new Set(live.flatMap((j) => j.crew.map((c) => c.id)));
  const onDuty = roster.filter((c) => c.onDuty);
  return {
    activeJobs: live.length,
    jobsToday: todayJobs.filter((j) => j.status !== 'cancelled').length,
    servicesToday: new Set(todayJobs.map((j) => j.service)).size,
    crewOnDuty: onDuty.length,
    crewTotal: roster.length,
    crewAvailable: onDuty.filter((c) => !busy.has(c.userId)).length,
    revenueToday: todayJobs
      .filter((j) => j.status !== 'cancelled')
      .reduce((sum, j) => sum + (j.price ?? 0), 0),
  };
}

export type Queue = Awaited<ReturnType<typeof needsCrewQueue>>;

/** The latest access-log lines for the data protection panel. */
export async function recentAccessLog(db: Db, limit = 4) {
  return db
    .select({ at: accessLog.at, summary: accessLog.summary, outcome: accessLog.outcome })
    .from(accessLog)
    .orderBy(desc(accessLog.id))
    .limit(limit);
}

/** Facts for the data protection panel, counted from today's jobs. */
export function protectionFacts(todayJobs: JobView[]) {
  return {
    hiddenClients: todayJobs.filter((j) => j.clientHidden).length,
    childrenRides: todayJobs.filter((j) => j.childrenCount > 0).length,
  };
}
