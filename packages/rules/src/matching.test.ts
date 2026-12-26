import { klDateTime } from '@perisai/shared';
import { describe, expect, it } from 'vitest';
import {
  distanceKm,
  exclusionFor,
  MATCH_WEIGHTS,
  rankCrew,
  type MatchCrew,
  type MatchJob,
} from './matching';

const DAY = '2027-01-04';
const at = (hhmm: string, day = DAY) => klDateTime(day, hhmm);
const NOW = at('14:20');
const KLIA = { lat: 2.7456, lng: 101.7072 };
const PUCHONG = { lat: 3.0329, lng: 101.6188 };
const CHERAS = { lat: 3.1068, lng: 101.7262 };
const TITIWANGSA = { lat: 3.1781, lng: 101.7058 };

// J-0516 in the design: KLIA arrivals, two guests from Shanghai, formal suit.
const job = (o: Partial<MatchJob> = {}): MatchJob => ({
  service: 'private_driver',
  rider: 'someone_else',
  startsAt: at('16:30'),
  endsAt: at('18:30'),
  pickup: KLIA,
  languagesNeeded: ['Mandarin'],
  dressCode: 'Formal suit',
  femaleOfficerRequested: false,
  assignedCrewIds: [],
  ...o,
});

const crew = (id: string, o: Partial<MatchCrew> = {}): MatchCrew => ({
  id,
  services: ['private_driver'],
  languages: ['Malay', 'English'],
  dressCodes: ['Smart casual', 'Formal suit'],
  gender: 'male',
  childrenCleared: false,
  onDuty: true,
  home: CHERAS,
  lastShiftEnd: at('22:00', '2027-01-03'),
  jobs: [],
  preferredByClient: false,
  knowsChildren: false,
  ...o,
});

describe('matching', () => {
  it('ranks Mandarin speakers in a formal suit first, as in the design', () => {
    const daniel = crew('daniel', {
      languages: ['Mandarin', 'Cantonese', 'English', 'Malay'],
      jobs: [{ startsAt: at('21:00'), endsAt: at('23:59'), end: CHERAS }],
    });
    const siti = crew('siti', {
      languages: ['Malay', 'English', 'Mandarin'],
      gender: 'female',
      home: PUCHONG,
    });
    const azlan = crew('azlan', { home: TITIWANGSA });
    const { matches } = rankCrew(job(), [azlan, daniel, siti], NOW);
    expect(matches.map((m) => m.crewId)).toEqual(['siti', 'daniel', 'azlan']);
    expect(matches[2]).toMatchObject({ languagesMissing: ['Mandarin'], languagesSpoken: [] });
    expect(matches[1]!.freeUntil?.toISOString()).toBe(at('21:00').toISOString());
  });

  it('gives 100% when everything fits and the client prefers this crew member', () => {
    const [m] = rankCrew(
      job({ pickup: CHERAS }),
      [crew('a', { languages: ['Mandarin'], preferredByClient: true })],
      NOW,
    ).matches;
    expect(m!.score).toBe(100);
    expect(Object.values(MATCH_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('starts the distance from where the previous job that day ends', () => {
    const [m] = rankCrew(
      job(),
      [
        crew('a', {
          home: TITIWANGSA,
          jobs: [{ startsAt: at('10:00'), endsAt: at('13:00'), end: KLIA }],
        }),
      ],
      NOW,
    ).matches;
    expect(m!.distanceKm).toBeLessThan(1);
  });

  it('leaves out crew who may not take the job, with the reason', () => {
    const j = job();
    expect(exclusionFor(j, crew('a', { services: ['secure_escort'] }), NOW)).toBe('not_qualified');
    expect(exclusionFor(j, crew('a', { onDuty: false }), NOW)).toBe('off_duty');
    expect(
      exclusionFor(
        j,
        crew('a', { jobs: [{ startsAt: at('15:00'), endsAt: at('16:10'), end: null }] }),
        NOW,
      ),
    ).toBe('busy');
    expect(exclusionFor(j, crew('a', { lastShiftEnd: at('10:00') }), NOW)).toBe('needs_rest');
    expect(exclusionFor(job({ assignedCrewIds: ['a'] }), crew('a'), NOW)).toBe('already_assigned');
  });

  it('keeps a 30-minute travel buffer between jobs', () => {
    const before = (end: string) =>
      crew('a', { jobs: [{ startsAt: at('13:00'), endsAt: at(end), end: null }] });
    expect(exclusionFor(job(), before('16:05'), NOW)).toBe('busy');
    expect(exclusionFor(job(), before('16:00'), NOW)).toBeNull();
  });

  it('lets off-duty crew take jobs on later days', () => {
    expect(
      exclusionFor(
        job({ startsAt: at('10:00', '2027-01-05'), endsAt: at('12:00', '2027-01-05') }),
        crew('a', { onDuty: false }),
        NOW,
      ),
    ).toBeNull();
  });

  it('applies the rider rules: children need cleared crew, and a female officer when asked', () => {
    const kids = job({
      rider: 'children',
      femaleOfficerRequested: true,
      languagesNeeded: [],
      dressCode: null,
    });
    expect(exclusionFor(kids, crew('a'), NOW)).toBe('not_cleared_for_children');
    expect(exclusionFor(kids, crew('a', { childrenCleared: true }), NOW)).toBe('female_requested');
    expect(
      exclusionFor(kids, crew('a', { childrenCleared: true, gender: 'female' }), NOW),
    ).toBeNull();
  });

  it('favours the crew member who already drives the children', () => {
    const kids = job({ rider: 'children', languagesNeeded: [], dressCode: null, pickup: CHERAS });
    const { matches } = rankCrew(
      kids,
      [
        crew('new', { childrenCleared: true }),
        crew('known', { childrenCleared: true, knowsChildren: true }),
      ],
      NOW,
    );
    expect(matches[0]!.crewId).toBe('known');
    expect(matches[0]!.points.familiar).toBe(MATCH_WEIGHTS.familiar);
  });

  it('counts distance from the nearest candidate, so an airport pickup does not sink everyone', () => {
    const { matches } = rankCrew(
      job(),
      [crew('near', { home: PUCHONG }), crew('far', { home: TITIWANGSA })],
      NOW,
    );
    expect(matches[0]).toMatchObject({ crewId: 'near' });
    expect(matches[0]!.points.distance).toBe(MATCH_WEIGHTS.distance);
    expect(matches[1]!.points.distance).toBeLessThan(MATCH_WEIGHTS.distance);
  });

  it('measures distance in kilometres', () => {
    expect(Math.round(distanceKm(CHERAS, KLIA))).toBe(40);
  });
});
