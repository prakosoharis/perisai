import { klDateString, type RiderKey, type ServiceKey } from '@perisai/shared';

const HOUR_MS = 3_600_000;

/** Travel and hand-over time kept free before and after every job. */
export const TRAVEL_BUFFER_MINUTES = 30;
/** Crew must have rested this long since their last shift. */
export const MIN_REST_HOURS = 8;
/** This much further than the nearest candidate, distance adds nothing to the score. */
const MAX_USEFUL_KM = 40;
/** A gap this long before and after the job counts as comfortably free. */
const COMFORT_GAP_HOURS = 2;

/** Points per criterion; they add up to 100, shown as the match %. */
export const MATCH_WEIGHTS = {
  language: 25,
  distance: 25,
  rest: 15,
  freeTime: 10,
  dressCode: 10,
  familiar: 15,
} as const;

export interface LatLng {
  lat: number;
  lng: number;
}

/** The job to fill. */
export interface MatchJob {
  service: ServiceKey;
  rider: RiderKey;
  startsAt: Date;
  endsAt: Date;
  /** First stop of the route; null if the job has no stops. */
  pickup: LatLng | null;
  languagesNeeded: string[];
  dressCode: string | null;
  femaleOfficerRequested: boolean;
  /** Crew already on this job. */
  assignedCrewIds: string[];
}

/** A job the crew member already has. */
export interface CrewJob {
  startsAt: Date;
  endsAt: Date;
  /** Last stop, where the crew member will be afterwards. */
  end: LatLng | null;
}

export interface MatchCrew {
  id: string;
  services: ServiceKey[];
  languages: string[];
  dressCodes: string[];
  gender: 'female' | 'male';
  childrenCleared: boolean;
  onDuty: boolean;
  home: LatLng;
  lastShiftEnd: Date | null;
  /** Their other assigned jobs (not cancelled). */
  jobs: CrewJob[];
  /** The client marked this crew member as preferred. */
  preferredByClient: boolean;
  /** Has driven this client's children before (children keep the same crew). */
  knowsChildren: boolean;
}

export type ExclusionReason =
  | 'already_assigned'
  | 'not_qualified'
  | 'off_duty'
  | 'busy'
  | 'needs_rest'
  | 'not_cleared_for_children'
  | 'female_requested';

export interface Match {
  crewId: string;
  /** 0 to 100. */
  score: number;
  points: Record<keyof typeof MATCH_WEIGHTS, number>;
  distanceKm: number;
  /** Needed languages this crew member speaks, and the ones they do not. */
  languagesSpoken: string[];
  languagesMissing: string[];
  /** Hours rested before the job starts; null if there is no earlier shift on record. */
  restHours: number | null;
  /** End of their previous job that day and start of the next one; null when there is none. */
  freeFrom: Date | null;
  freeUntil: Date | null;
  preferredByClient: boolean;
  knowsChildren: boolean;
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const overlaps = (
  a: { startsAt: Date; endsAt: Date },
  b: { startsAt: Date; endsAt: Date },
  bufferMs: number,
) =>
  a.startsAt.getTime() < b.endsAt.getTime() + bufferMs &&
  b.startsAt.getTime() < a.endsAt.getTime() + bufferMs;

/** Why a crew member cannot take the job, or null if they can. */
export function exclusionFor(job: MatchJob, crew: MatchCrew, now: Date): ExclusionReason | null {
  if (job.assignedCrewIds.includes(crew.id)) return 'already_assigned';
  if (!crew.services.includes(job.service)) return 'not_qualified';
  if (job.rider === 'children' && !crew.childrenCleared) return 'not_cleared_for_children';
  if (job.femaleOfficerRequested && crew.gender !== 'female') return 'female_requested';
  // Today's duty roster is settled; later days are open to everyone.
  if (!crew.onDuty && klDateString(job.startsAt) === klDateString(now)) return 'off_duty';
  if (crew.jobs.some((j) => overlaps(j, job, TRAVEL_BUFFER_MINUTES * 60_000))) return 'busy';
  const rest = restHoursBefore(job, crew);
  if (rest !== null && rest < MIN_REST_HOURS) return 'needs_rest';
  return null;
}

/** Hours between the end of the crew member's last shift or job and the start of this job. */
function restHoursBefore(job: MatchJob, crew: MatchCrew): number | null {
  const ends = [
    ...(crew.lastShiftEnd ? [crew.lastShiftEnd.getTime()] : []),
    ...crew.jobs.map((j) => j.endsAt.getTime()),
  ].filter((t) => t <= job.startsAt.getTime());
  if (ends.length === 0) return null;
  const last = Math.max(...ends);
  // A job earlier the same day is part of the same shift, not a rest period.
  const sameDay = crew.jobs.some(
    (j) => j.endsAt.getTime() === last && klDateString(j.endsAt) === klDateString(job.startsAt),
  );
  return sameDay ? null : (job.startsAt.getTime() - last) / HOUR_MS;
}

/** Where the crew member starts from: the end of their previous job that day, else home. */
function originFor(job: MatchJob, crew: MatchCrew): LatLng {
  const day = klDateString(job.startsAt);
  const before = crew.jobs
    .filter((j) => klDateString(j.startsAt) === day && j.endsAt.getTime() <= job.startsAt.getTime())
    .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime())[0];
  return before?.end ?? crew.home;
}

/**
 * Scores one eligible crew member for the job. Distance counts relative to the
 * nearest candidate (`nearestKm`): a far-away pickup such as the airport is the
 * job's nature, not a worse fit for whoever is closest.
 */
export function scoreCrew(job: MatchJob, crew: MatchCrew, nearestKm = 0): Match {
  const day = klDateString(job.startsAt);
  const sameDay = crew.jobs.filter((j) => klDateString(j.startsAt) === day);
  const before = sameDay
    .filter((j) => j.endsAt.getTime() <= job.startsAt.getTime())
    .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime())[0];
  const after = sameDay
    .filter((j) => j.startsAt.getTime() >= job.endsAt.getTime())
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];

  const km = job.pickup ? distanceKm(originFor(job, crew), job.pickup) : 0;

  const spoken = job.languagesNeeded.filter((l) => crew.languages.includes(l));
  const missing = job.languagesNeeded.filter((l) => !crew.languages.includes(l));
  const rest = restHoursBefore(job, crew);

  const gapOk = (gapMs: number | null) => gapMs === null || gapMs >= COMFORT_GAP_HOURS * HOUR_MS;
  const gaps = [
    gapOk(before ? job.startsAt.getTime() - before.endsAt.getTime() : null),
    gapOk(after ? after.startsAt.getTime() - job.endsAt.getTime() : null),
  ].filter(Boolean).length;

  const W = MATCH_WEIGHTS;
  const points = {
    language: job.languagesNeeded.length
      ? (W.language * spoken.length) / job.languagesNeeded.length
      : W.language,
    distance: W.distance * Math.max(0, 1 - Math.max(0, km - nearestKm) / MAX_USEFUL_KM),
    rest: rest === null ? W.rest : W.rest * Math.min(1, rest / 12),
    freeTime: gaps === 2 ? W.freeTime : gaps === 1 ? W.freeTime / 2 : W.freeTime / 5,
    dressCode: !job.dressCode || crew.dressCodes.includes(job.dressCode) ? W.dressCode : 0,
    familiar:
      crew.preferredByClient || (job.rider === 'children' && crew.knowsChildren) ? W.familiar : 0,
  };
  const score = Math.round(Object.values(points).reduce((a, b) => a + b, 0));

  return {
    crewId: crew.id,
    score,
    points,
    distanceKm: km,
    languagesSpoken: spoken,
    languagesMissing: missing,
    restHours: rest,
    freeFrom: before?.endsAt ?? null,
    freeUntil: after?.startsAt ?? null,
    preferredByClient: crew.preferredByClient,
    knowsChildren: crew.knowsChildren,
  };
}

/**
 * Ranks crew for a job: everyone who may take it, best match first, plus who
 * was left out and why. Ops sees the top 3 and assigns with one click; the
 * client never picks from a list.
 */
export function rankCrew(
  job: MatchJob,
  crew: MatchCrew[],
  now: Date,
): { matches: Match[]; excluded: { crewId: string; reason: ExclusionReason }[] } {
  const eligible: MatchCrew[] = [];
  const excluded: { crewId: string; reason: ExclusionReason }[] = [];
  for (const c of crew) {
    const reason = exclusionFor(job, c, now);
    if (reason) excluded.push({ crewId: c.id, reason });
    else eligible.push(c);
  }
  const pickup = job.pickup;
  const nearestKm = pickup
    ? Math.min(...eligible.map((c) => distanceKm(originFor(job, c), pickup)))
    : 0;
  const matches = eligible.map((c) =>
    scoreCrew(job, c, Number.isFinite(nearestKm) ? nearestKm : 0),
  );
  matches.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);
  return { matches, excluded };
}
