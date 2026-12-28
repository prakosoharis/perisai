import { describe, expect, it } from 'vitest';
import { bearing, etaMinutes, nextStopIndex, pathKm, pickBackup, pointAlong, simulatedPosition } from './live';
import { distanceKm } from './matching';

const HOME = { lat: 3.1517, lng: 101.662 }; // Damansara Heights
const PAVILION = { lat: 3.149, lng: 101.7134 };
const BANGSAR = { lat: 3.1311, lng: 101.6709 };
const route = [HOME, PAVILION, BANGSAR, HOME];

describe('live trip', () => {
  it('walks along a path by fraction, leg by leg', () => {
    expect(pointAlong(route, 0)).toEqual({ position: HOME, leg: 0 });
    expect(pointAlong(route, 1).position).toEqual(HOME);
    const first = distanceKm(HOME, PAVILION) / pathKm(route);
    const atPavilion = pointAlong(route, first);
    expect(distanceKm(atPavilion.position, PAVILION)).toBeLessThan(0.01);
    expect(pointAlong(route, first + 0.01).leg).toBe(1);
  });

  it('estimates drive time in city traffic', () => {
    // About 5.7 km in a straight line: 5.7 x 1.3 / 30 km/h, about 15 minutes.
    expect(etaMinutes(HOME, PAVILION)).toBe(15);
    expect(etaMinutes(HOME, HOME)).toBe(1);
  });

  it('points the marker the right way', () => {
    expect(Math.round(bearing(HOME, { lat: 3.2, lng: 101.662 }))).toBe(0);
    expect(Math.round(bearing(HOME, PAVILION))).toBeGreaterThan(80);
  });

  it('drives a simulated route at an even pace and stops at the end', () => {
    const startedAt = new Date('2027-01-04T02:00:00Z');
    const at = (s: number) => new Date(startedAt.getTime() + s * 1000);
    const sim = { startedAt, seconds: 180 };
    expect(simulatedPosition(route, sim, at(0)).position).toEqual(HOME);
    const half = simulatedPosition(route, sim, at(90));
    expect(half.done).toBe(false);
    expect(distanceKm(half.position, pointAlong(route, 0.5).position)).toBeLessThan(0.001);
    expect(simulatedPosition(route, sim, at(400))).toMatchObject({ position: HOME, done: true });
  });

  it('knows the next stop: the pickup first, then the end of the nearest leg', () => {
    const between = pointAlong([PAVILION, BANGSAR], 0.4).position;
    expect(nextStopIndex(route, between, false)).toBe(0);
    expect(nextStopIndex(route, between, true)).toBe(2);
    expect(nextStopIndex(route, pointAlong([HOME, PAVILION], 0.5).position, true)).toBe(1);
  });

  it('sends the two nearest free crew as backup, with their ETA', () => {
    const team = pickBackup(
      [
        { id: 'far', name: 'Far', position: { lat: 3.0, lng: 101.5 } },
        { id: 'near', name: 'Near', position: { lat: 3.15, lng: 101.705 } },
        { id: 'mid', name: 'Mid', position: { lat: 3.13, lng: 101.67 } },
      ],
      PAVILION,
    );
    expect(team.map((t) => t.id)).toEqual(['near', 'mid']);
    expect(team[0]!.etaMinutes).toBeLessThanOrEqual(team[1]!.etaMinutes);
  });
});
