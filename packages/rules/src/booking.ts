import type { ServiceRates } from '@perisai/config';
import {
  addDays,
  daysBetween,
  isoWeekday,
  klDateString,
  klDateTime,
  minutesOf,
  type BookingRequest,
  type RiderKey,
  type Schedule,
  type ServiceKey,
} from '@perisai/shared';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** A single trip blocks the crew member for this long; after it they can take another job. */
export const SINGLE_TRIP_HOURS = 2;
/** The earliest start: this many minutes from now. */
export const MIN_LEAD_MINUTES = 60;
/** The latest first start: this many days from now. */
export const MAX_DAYS_AHEAD = 60;
/** The longest repeat plan. */
export const MAX_REPEAT_WEEKS = 8;
/** The default repeat plan, shown as a monthly plan. */
export const DEFAULT_REPEAT_WEEKS = 4;
export const MIN_HOURLY_HOURS = 1;

export interface TimeWindow {
  startsAt: Date;
  endsAt: Date;
}

/**
 * The jobs a schedule turns into, in start order: one window for a block of
 * time or a trip, one per slot per chosen day for a repeat plan.
 */
export function scheduleWindows(schedule: Schedule): TimeWindow[] {
  switch (schedule.kind) {
    case 'hourly': {
      const overnight = minutesOf(schedule.end) <= minutesOf(schedule.start);
      return [
        {
          startsAt: klDateTime(schedule.date, schedule.start),
          endsAt: klDateTime(overnight ? addDays(schedule.date, 1) : schedule.date, schedule.end),
        },
      ];
    }
    case 'single_trip': {
      const startsAt = klDateTime(schedule.date, schedule.pickup);
      return [{ startsAt, endsAt: new Date(startsAt.getTime() + SINGLE_TRIP_HOURS * HOUR_MS) }];
    }
    case 'repeat': {
      const span = daysBetween(schedule.from, schedule.to);
      if (span < 0 || span > MAX_REPEAT_WEEKS * 7) return [];
      const windows: TimeWindow[] = [];
      for (let i = 0; i <= span; i++) {
        const date = addDays(schedule.from, i);
        if (!schedule.weekdays.includes(isoWeekday(date))) continue;
        for (const slot of schedule.slots) {
          windows.push({
            startsAt: klDateTime(date, slot.start),
            endsAt: klDateTime(date, slot.end),
          });
        }
      }
      return windows.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    }
  }
}

export interface Estimate {
  /** Total in sen. */
  total: number;
  /** What the price is counted in. */
  unit: 'hours' | 'trip' | 'days';
  /** Billable hours, 1 trip, or service days. */
  quantity: number;
  /** Price per unit, in sen. */
  unitPrice: number;
  /** Hourly bookings shorter than the minimum are billed at the minimum. */
  minimumApplied: boolean;
  /** How many jobs the booking creates. */
  jobs: number;
}

/**
 * The client's price for a booking. Rates come from the ops settings (the
 * seeded ones are samples). Every price includes the crew member's own travel
 * to the client's car. The server always recomputes this; it never trusts a
 * price sent by an app.
 */
export function estimateBooking(
  service: ServiceKey,
  schedule: Schedule,
  rates: Record<
    ServiceKey,
    Pick<ServiceRates, 'hourly' | 'minimumHours' | 'singleTrip' | 'repeatPerDay'>
  >,
): Estimate {
  const rate = rates[service];
  const windows = scheduleWindows(schedule);
  switch (schedule.kind) {
    case 'hourly': {
      const w = windows[0]!;
      const hours = (w.endsAt.getTime() - w.startsAt.getTime()) / HOUR_MS;
      const billable = Math.max(hours, rate.minimumHours);
      return {
        total: Math.round(billable * rate.hourly),
        unit: 'hours',
        quantity: billable,
        unitPrice: rate.hourly,
        minimumApplied: hours < rate.minimumHours,
        jobs: 1,
      };
    }
    case 'single_trip':
      return {
        total: rate.singleTrip,
        unit: 'trip',
        quantity: 1,
        unitPrice: rate.singleTrip,
        minimumApplied: false,
        jobs: 1,
      };
    case 'repeat': {
      // One price per service day, however many trips that day holds.
      const days = new Set(windows.map((w) => klDateString(w.startsAt))).size;
      return {
        total: days * rate.repeatPerDay,
        unit: 'days',
        quantity: days,
        unitPrice: rate.repeatPerDay,
        minimumApplied: false,
        jobs: windows.length,
      };
    }
  }
}

export type BookingIssueCode =
  | 'too_soon'
  | 'too_far'
  | 'too_short'
  | 'end_before_start'
  | 'slots_overlap'
  | 'period_too_long'
  | 'no_occurrences'
  | 'dropoff_required'
  | 'passenger_required'
  | 'children_required'
  | 'unknown_area';

export interface BookingIssue {
  field: 'schedule' | 'route' | 'passenger' | 'children';
  code: BookingIssueCode;
}

/** A trip from A to B needs a destination; a block of time may end wherever the client is. */
export function needsDropoff(mode: Schedule['kind']): boolean {
  return mode !== 'hourly';
}

/**
 * Checks a booking request against the booking rules. Returns every issue, so
 * the app can show them together; an empty list means the booking may be made.
 * The shape of the request is checked by `bookingRequestSchema` first.
 */
export function validateBooking(
  req: BookingRequest,
  now: Date,
  knownAreas: readonly string[],
): BookingIssue[] {
  const issues: BookingIssue[] = [];
  const add = (field: BookingIssue['field'], code: BookingIssueCode) =>
    issues.push({ field, code });
  const { schedule } = req;

  if (schedule.kind === 'hourly') {
    const [w] = scheduleWindows(schedule);
    if (w && w.endsAt.getTime() - w.startsAt.getTime() < MIN_HOURLY_HOURS * HOUR_MS)
      add('schedule', 'too_short');
  }
  if (schedule.kind === 'repeat') {
    const span = daysBetween(schedule.from, schedule.to);
    if (span < 0) add('schedule', 'end_before_start');
    else if (span >= MAX_REPEAT_WEEKS * 7) add('schedule', 'period_too_long');
    if (schedule.slots.some((s) => minutesOf(s.end) <= minutesOf(s.start)))
      add('schedule', 'end_before_start');
    const [a, b] = [...schedule.slots].sort((x, y) => minutesOf(x.start) - minutesOf(y.start));
    if (a && b && minutesOf(b.start) < minutesOf(a.end)) add('schedule', 'slots_overlap');
  }

  if (!issues.some((i) => i.field === 'schedule')) {
    const windows = scheduleWindows(schedule);
    const first = windows[0];
    if (!first) add('schedule', 'no_occurrences');
    else if (first.startsAt.getTime() < now.getTime() + MIN_LEAD_MINUTES * MINUTE_MS)
      add('schedule', 'too_soon');
    else if (first.startsAt.getTime() > now.getTime() + MAX_DAYS_AHEAD * 24 * HOUR_MS)
      add('schedule', 'too_far');
  }

  if (needsDropoff(schedule.kind) && !req.route.dropoff) add('route', 'dropoff_required');
  const places = [
    req.route.pickup,
    ...req.route.stops,
    ...(req.route.dropoff ? [req.route.dropoff] : []),
  ];
  if (places.some((p) => !knownAreas.includes(p.area))) add('route', 'unknown_area');

  if (req.rider === 'someone_else' && !req.passenger) add('passenger', 'passenger_required');
  if (req.rider === 'children' && req.children.length === 0) add('children', 'children_required');
  return issues;
}

/** Secure escort sends a driver plus a security officer; the other services send one person. */
export function crewNeeded(service: ServiceKey): number {
  return service === 'secure_escort' ? 2 : 1;
}

/** Children always get the same crew member, so ops keeps one person on the whole series. */
export function sameCrewRequired(rider: RiderKey): boolean {
  return rider === 'children';
}

/**
 * Keeps only the rider details that apply: a passenger for "someone else",
 * children (and the female officer request) for "children".
 */
export function riderDetails(
  req: BookingRequest,
): Pick<BookingRequest, 'passenger' | 'children' | 'femaleOfficer'> {
  return {
    passenger: req.rider === 'someone_else' ? req.passenger : undefined,
    children: req.rider === 'children' ? req.children : [],
    femaleOfficer: req.rider === 'children' ? req.femaleOfficer : false,
  };
}
