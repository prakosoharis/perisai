import { brand } from '@perisai/config';
import {
  HANDOVER_SLOTS,
  type CrewAction,
  type JobEventType,
  type JobStatus,
  type ServiceKey,
} from '@perisai/shared';
import { isRouteUnlocked } from './access';

/**
 * The client's car changes hands, so it is photographed first: always for a
 * private driver (the client's own car) and whenever the job names a vehicle.
 */
export function needsHandover(job: { service: ServiceKey; vehicle: string | null }): boolean {
  return job.service === 'private_driver' || !!job.vehicle;
}

export interface JobProgress {
  status: JobStatus;
  startsAt: Date;
  needsHandover: boolean;
  /** Events so far on this job. */
  events: JobEventType[];
  /** Handover photos taken so far. */
  photos: number;
}

export type ProgressError =
  | 'too_early'
  | 'wrong_status'
  | 'already_done'
  | 'handover_first'
  | 'photos_missing'
  | 'return_first';

export type ProgressResult =
  { ok: true; event: JobEventType; status: JobStatus } | { ok: false; error: ProgressError };

/**
 * The job flow crew walk through, checked on the server:
 * scheduled -> on the way (from T-2h) -> [car handover: 6 photos] -> on duty -> done.
 * With a handover, confirming it starts the job; without one, checking in with
 * the client does. "Arrived" and a check-in after the handover are timeline
 * entries only.
 */
export function applyCrewAction(job: JobProgress, action: CrewAction, now: Date): ProgressResult {
  const has = (e: JobEventType) => job.events.includes(e);
  switch (action) {
    case 'on_the_way':
      if (job.status !== 'scheduled')
        return { ok: false, error: has('on_the_way') ? 'already_done' : 'wrong_status' };
      if (!isRouteUnlocked(job.startsAt, now, brand.routeUnlockHours))
        return { ok: false, error: 'too_early' };
      return { ok: true, event: 'on_the_way', status: 'en_route' };
    case 'arrived':
      if (job.status !== 'en_route' && job.status !== 'handover')
        return { ok: false, error: 'wrong_status' };
      if (has('arrived')) return { ok: false, error: 'already_done' };
      return { ok: true, event: 'arrived', status: job.status };
    case 'check_in':
      if (has('checked_in')) return { ok: false, error: 'already_done' };
      if (job.needsHandover) {
        if (job.status !== 'in_progress') return { ok: false, error: 'handover_first' };
        return { ok: true, event: 'checked_in', status: 'in_progress' };
      }
      if (job.status !== 'en_route') return { ok: false, error: 'wrong_status' };
      return { ok: true, event: 'checked_in', status: 'in_progress' };
    case 'complete':
      if (job.status !== 'in_progress') return { ok: false, error: 'wrong_status' };
      // The client's car is photographed again at return; that step completes the job.
      if (job.needsHandover) return { ok: false, error: 'return_first' };
      return { ok: true, event: 'completed', status: 'completed' };
  }
}

/** Taking a handover photo is allowed once on the way, until the handover is confirmed. */
export function canTakeHandoverPhoto(job: Pick<JobProgress, 'status' | 'needsHandover'>): boolean {
  return job.needsHandover && (job.status === 'en_route' || job.status === 'handover');
}

/** Confirming the handover needs all six photos; it starts the job. */
export function confirmHandover(job: JobProgress): ProgressResult {
  if (!job.needsHandover || (job.status !== 'en_route' && job.status !== 'handover')) {
    return { ok: false, error: 'wrong_status' };
  }
  if (job.photos < HANDOVER_SLOTS.length) return { ok: false, error: 'photos_missing' };
  return { ok: true, event: 'handover_confirmed', status: 'in_progress' };
}

/** Returning the car needs the four return photos; it completes the job. */
export const RETURN_PHOTOS = 4;

export function confirmReturn(job: Pick<JobProgress, 'status' | 'needsHandover'>, photos: number): ProgressResult {
  if (!job.needsHandover || job.status !== 'in_progress') return { ok: false, error: 'wrong_status' };
  if (photos < RETURN_PHOTOS) return { ok: false, error: 'photos_missing' };
  return { ok: true, event: 'completed', status: 'completed' };
}

/** The buttons the crew app offers next, in order. The car handover has its own screen. */
export function nextCrewActions(job: JobProgress, now: Date): (CrewAction | 'handover' | 'return')[] {
  const actions: (CrewAction | 'handover' | 'return')[] = [];
  const has = (e: JobEventType) => job.events.includes(e);
  if (job.status === 'scheduled' && isRouteUnlocked(job.startsAt, now, brand.routeUnlockHours))
    actions.push('on_the_way');
  if ((job.status === 'en_route' || job.status === 'handover') && !has('arrived'))
    actions.push('arrived');
  if (canTakeHandoverPhoto(job)) actions.push('handover');
  if (
    !has('checked_in') &&
    (job.needsHandover ? job.status === 'in_progress' : job.status === 'en_route')
  ) {
    actions.push('check_in');
  }
  if (job.status === 'in_progress') actions.push(job.needsHandover ? 'return' : 'complete');
  return actions;
}
