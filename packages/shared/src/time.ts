import { brand } from '@perisai/config';

/** Kuala Lumpur has no daylight saving time; it is always UTC+8. */
const KL_OFFSET_HOURS = 8;

/** The calendar date in Kuala Lumpur for an instant, as { year, month (1-12), day }. */
export function klDate(now: Date): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: brand.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const [year, month, day] = fmt.format(now).split('-').map(Number) as [number, number, number];
  return { year, month, day };
}

/**
 * The instant for a wall-clock time in Kuala Lumpur, `dayOffset` days after the
 * KL date of `base`. Used by the seed so the demo always happens "today".
 */
export function klAt(base: Date, dayOffset: number, hhmm: string): Date {
  const { year, month, day } = klDate(base);
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1, day + dayOffset, h - KL_OFFSET_HOURS, m));
}

const DAY_MS = 86_400_000;

/** The Kuala Lumpur calendar date of an instant, as "2026-12-30". */
export function klDateString(now: Date): string {
  const { year, month, day } = klDate(now);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The instant for a Kuala Lumpur date ("2026-12-30") and wall-clock time ("10:00"). */
export function klDateTime(date: string, hhmm: string): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1, day, h - KL_OFFSET_HOURS, m));
}

/** "2026-12-30" plus `days` (may be negative). */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` ("2026-12-30" to "2027-01-02" is 3). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** ISO weekday of a date: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Minutes since midnight for "HH:MM". */
export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/** "HH:MM" for minutes since midnight (wraps past 24:00). */
export function hhmmOf(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
