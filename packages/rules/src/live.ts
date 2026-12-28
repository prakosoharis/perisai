import type { JobStatus } from '@perisai/shared';
import { distanceKm, type LatLng } from './matching';

/** Straight lines between stops are shorter than roads; this brings estimates closer. */
export const ROAD_FACTOR = 1.3;
/** Average driving speed in Kuala Lumpur traffic, for the ETA. */
export const CITY_KMH = 30;
/** A demo route simulation runs the whole route in this long. */
export const SIMULATION_SECONDS = 180;
/** A position older than this is not "live" any more. */
export const LIVE_STALE_SECONDS = 120;
/** A share-trip link keeps working this long after the trip ends. */
export const SHARE_GRACE_HOURS = 1;

/** Jobs whose crew position is shared with the client and on a share link. */
export const LIVE_STATUSES: readonly JobStatus[] = ['en_route', 'handover', 'in_progress'];

export function isLive(status: JobStatus): boolean {
  return LIVE_STATUSES.includes(status);
}

/** Total length of a path through the points, in km. */
export function pathKm(points: LatLng[]): number {
  let km = 0;
  for (let i = 1; i < points.length; i++) km += distanceKm(points[i - 1]!, points[i]!);
  return km;
}

/**
 * The point a given fraction (0 to 1) of the way along a path, and which leg
 * (0 = towards the second point) it is on.
 */
export function pointAlong(points: LatLng[], fraction: number): { position: LatLng; leg: number } {
  if (points.length === 0) throw new Error('A path needs at least one point');
  if (points.length === 1) return { position: points[0]!, leg: 0 };
  const total = pathKm(points);
  let target = Math.min(Math.max(fraction, 0), 1) * total;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const leg = distanceKm(a, b);
    if (target <= leg || i === points.length - 1) {
      const t = leg === 0 ? 1 : Math.min(target / leg, 1);
      return { position: { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t }, leg: i - 1 };
    }
    target -= leg;
  }
  return { position: points[points.length - 1]!, leg: points.length - 2 };
}

/** Minutes to drive from one point to another in city traffic (at least 1). */
export function etaMinutes(from: LatLng, to: LatLng): number {
  return Math.max(1, Math.round(((distanceKm(from, to) * ROAD_FACTOR) / CITY_KMH) * 60));
}

/** Compass bearing in degrees from one point to another, for the marker's heading. */
export function bearing(from: LatLng, to: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(rad(to.lng - from.lng)) * Math.cos(rad(to.lat));
  const x =
    Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) -
    Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(rad(to.lng - from.lng));
  return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

export interface Simulation {
  startedAt: Date;
  seconds: number;
}

/**
 * Where a simulated crew member is now: the route is driven at an even pace
 * from the start of the simulation and stops at the last stop. Computed on
 * every read, so nothing has to run in the background.
 */
export function simulatedPosition(
  stops: LatLng[],
  sim: Simulation,
  now: Date,
): { position: LatLng; leg: number; done: boolean; heading: number } {
  const fraction = (now.getTime() - sim.startedAt.getTime()) / (sim.seconds * 1000);
  const { position, leg } = pointAlong(stops, fraction);
  const next = stops[Math.min(leg + 1, stops.length - 1)]!;
  return { position, leg, done: fraction >= 1, heading: bearing(position, next) };
}

/** Distance from a point to the segment a-b, in km (flat approximation, fine within a city). */
function segmentKm(p: LatLng, a: LatLng, b: LatLng): number {
  const kx = 111.32 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 110.57;
  const [ax, ay, bx, by, px, py] = [a.lng * kx, a.lat * ky, b.lng * kx, b.lat * ky, p.lng * kx, p.lat * ky];
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * The stop the crew member is heading to. Before pickup it is the pickup;
 * after it, the end of the route leg nearest to their position.
 */
export function nextStopIndex(stops: LatLng[], position: LatLng, pickedUp: boolean): number {
  if (!pickedUp || stops.length <= 1) return 0;
  let best = 1;
  let bestKm = Infinity;
  for (let i = 1; i < stops.length; i++) {
    const km = segmentKm(position, stops[i - 1]!, stops[i]!);
    if (km < bestKm) {
      bestKm = km;
      best = i;
    }
  }
  return best;
}

/** How many crew go to help when ops acknowledges an SOS. */
export const BACKUP_TEAM_SIZE = 2;

export interface BackupCandidate {
  id: string;
  name: string;
  position: LatLng;
}

/**
 * The backup team for an SOS: the nearest available crew members, with how
 * long each needs to get there. The caller passes only crew who are on duty and
 * free (not the person in trouble, not on a job).
 */
export function pickBackup(
  candidates: BackupCandidate[],
  at: LatLng,
  size = BACKUP_TEAM_SIZE,
): { id: string; name: string; etaMinutes: number; km: number }[] {
  return candidates
    .map((c) => ({ id: c.id, name: c.name, km: distanceKm(c.position, at), etaMinutes: etaMinutes(c.position, at) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, size);
}
