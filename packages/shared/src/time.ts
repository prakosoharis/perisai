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
