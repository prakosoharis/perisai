import { brand } from '@perisai/config';
import {
  bookingRequestSchema,
  klDateTime,
  type BookingRequest,
  type Schedule,
} from '@perisai/shared';
import { describe, expect, it } from 'vitest';
import {
  crewNeeded,
  estimateBooking,
  riderDetails,
  scheduleWindows,
  validateBooking,
  type BookingIssueCode,
} from './booking';

const rates = brand.rates;
// Monday 4 January 2027. The four weeks from here hold 20 weekdays and 4 Fridays.
const MONDAY = '2027-01-04';
const fourWeeks = { from: MONDAY, to: '2027-01-31' };
const NOW = klDateTime('2027-01-02', '09:00');
const AREAS = ['damansara-heights', 'bukit-bintang', 'klia', 'bangsar'];

const hourly = (start: string, end: string, date = MONDAY): Schedule => ({
  kind: 'hourly',
  date,
  start,
  end,
});

describe('estimates match the sample prices in the design', () => {
  it.each([
    ['private_driver', hourly('10:00', '15:00'), 40_000],
    ['private_driver', { kind: 'single_trip', date: MONDAY, pickup: '10:30' }, 18_000],
    [
      'private_driver',
      {
        kind: 'repeat',
        ...fourWeeks,
        weekdays: [1, 2, 3, 4, 5],
        slots: [
          { start: '06:45', end: '07:45' },
          { start: '13:30', end: '14:30' },
        ],
      },
      160_000,
    ],
    ['secure_escort', { kind: 'single_trip', date: MONDAY, pickup: '14:00' }, 42_000],
    [
      'secure_escort',
      { kind: 'repeat', ...fourWeeks, weekdays: [5], slots: [{ start: '15:00', end: '17:00' }] },
      150_000,
    ],
    ['close_protection', hourly('18:00', '01:00'), 105_000],
    ['close_protection', { kind: 'single_trip', date: MONDAY, pickup: '22:30' }, 45_000],
    [
      'close_protection',
      {
        kind: 'repeat',
        from: MONDAY,
        to: '2027-01-07',
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        slots: [{ start: '09:00', end: '21:00' }],
      },
      960_000,
    ],
  ] as const)('%s %o costs %d sen', (service, schedule, total) => {
    expect(estimateBooking(service, schedule as Schedule, rates).total).toBe(total);
  });

  it('bills short hourly bookings at the minimum', () => {
    const e = estimateBooking('private_driver', hourly('10:00', '12:00'), rates);
    expect(e).toMatchObject({ quantity: 3, minimumApplied: true, total: 24_000 });
  });

  it('prices a repeat plan per service day, however many trips the day holds', () => {
    const e = estimateBooking(
      'private_driver',
      {
        kind: 'repeat',
        ...fourWeeks,
        weekdays: [1, 2, 3, 4, 5],
        slots: [
          { start: '06:45', end: '07:45' },
          { start: '13:30', end: '14:30' },
        ],
      },
      rates,
    );
    expect(e).toMatchObject({ unit: 'days', quantity: 20, jobs: 40 });
  });
});

describe('schedule windows', () => {
  it('runs a block of time past midnight into the next day', () => {
    const [w] = scheduleWindows(hourly('18:00', '01:00'));
    expect(w!.startsAt.toISOString()).toBe('2027-01-04T10:00:00.000Z');
    expect(w!.endsAt.toISOString()).toBe('2027-01-04T17:00:00.000Z');
  });

  it('blocks two hours for a single trip', () => {
    const [w] = scheduleWindows({ kind: 'single_trip', date: MONDAY, pickup: '10:30' });
    expect((w!.endsAt.getTime() - w!.startsAt.getTime()) / 3_600_000).toBe(2);
  });

  it('creates one job per slot per chosen weekday, in order', () => {
    const windows = scheduleWindows({
      kind: 'repeat',
      from: MONDAY,
      to: '2027-01-10',
      weekdays: [1, 3],
      slots: [
        { start: '13:30', end: '14:30' },
        { start: '06:45', end: '07:45' },
      ],
    });
    expect(windows.map((w) => w.startsAt.toISOString())).toEqual([
      '2027-01-03T22:45:00.000Z', // Mon 06:45 KL
      '2027-01-04T05:30:00.000Z', // Mon 13:30 KL
      '2027-01-05T22:45:00.000Z', // Wed 06:45 KL
      '2027-01-06T05:30:00.000Z', // Wed 13:30 KL
    ]);
  });
});

function request(overrides: Partial<BookingRequest> = {}): BookingRequest {
  return bookingRequestSchema.parse({
    requestId: '0b8f6a52-1f1c-4c1e-9d5e-6f2d2a1b7c10',
    service: 'private_driver',
    rider: 'me',
    schedule: hourly('10:00', '15:00'),
    route: { pickup: { address: '18 Jalan Batai', area: 'damansara-heights' } },
    ...overrides,
  });
}

const codes = (req: BookingRequest, now = NOW): BookingIssueCode[] =>
  validateBooking(req, now, AREAS).map((i) => i.code);

describe('booking rules', () => {
  it('accepts a normal booking', () => {
    expect(codes(request())).toEqual([]);
  });

  it('needs at least an hour of notice', () => {
    expect(codes(request(), klDateTime(MONDAY, '09:30'))).toEqual(['too_soon']);
    expect(codes(request(), klDateTime(MONDAY, '09:00'))).toEqual([]);
  });

  it('takes bookings up to 60 days ahead', () => {
    expect(codes(request({ schedule: hourly('10:00', '15:00', '2027-03-10') }))).toEqual([
      'too_far',
    ]);
  });

  it('needs at least one hour for a block of time', () => {
    expect(codes(request({ schedule: hourly('10:00', '10:30') }))).toEqual(['too_short']);
  });

  it('needs a destination for a trip', () => {
    expect(
      codes(request({ schedule: { kind: 'single_trip', date: MONDAY, pickup: '10:00' } })),
    ).toEqual(['dropoff_required']);
  });

  it('checks repeat plans: order of dates, slot times, overlap, length and at least one job', () => {
    const repeat = (s: Partial<Extract<Schedule, { kind: 'repeat' }>>) =>
      request({
        schedule: {
          kind: 'repeat',
          ...fourWeeks,
          weekdays: [1],
          slots: [{ start: '08:00', end: '09:00' }],
          ...s,
        },
        route: {
          pickup: { address: 'Home', area: 'bangsar' },
          stops: [],
          dropoff: { address: 'Office', area: 'klia' },
        },
      });
    expect(codes(repeat({}))).toEqual([]);
    expect(codes(repeat({ to: '2027-01-01' }))).toEqual(['end_before_start']);
    expect(codes(repeat({ slots: [{ start: '09:00', end: '08:00' }] }))).toEqual([
      'end_before_start',
    ]);
    expect(
      codes(
        repeat({
          slots: [
            { start: '08:00', end: '10:00' },
            { start: '09:00', end: '11:00' },
          ],
        }),
      ),
    ).toEqual(['slots_overlap']);
    expect(codes(repeat({ to: '2027-03-01' }))).toEqual(['period_too_long']);
    expect(codes(repeat({ to: MONDAY, weekdays: [2] }))).toEqual(['no_occurrences']);
  });

  it('only knows the listed areas', () => {
    expect(
      codes(request({ route: { pickup: { address: 'Somewhere', area: 'atlantis' }, stops: [] } })),
    ).toEqual(['unknown_area']);
  });

  it('needs the guest for "someone else" and at least one child for "children"', () => {
    expect(codes(request({ rider: 'someone_else' }))).toEqual(['passenger_required']);
    expect(codes(request({ rider: 'children' }))).toEqual(['children_required']);
    expect(
      codes(
        request({
          rider: 'children',
          children: [{ name: 'Aina', school: 'Kiara Hills International School' }],
        }),
      ),
    ).toEqual([]);
  });

  it('keeps only the rider details that apply', () => {
    const req = request({
      rider: 'me',
      passenger: { name: 'Guest', phone: '+60 12 345 6789' },
      children: [{ name: 'Aina', school: 'Kiara Hills' }],
      femaleOfficer: true,
    });
    expect(riderDetails(req)).toEqual({ passenger: undefined, children: [], femaleOfficer: false });
  });

  it('sends two crew for a secure escort', () => {
    expect(crewNeeded('secure_escort')).toBe(2);
    expect(crewNeeded('private_driver')).toBe(1);
    expect(crewNeeded('close_protection')).toBe(1);
  });
});
