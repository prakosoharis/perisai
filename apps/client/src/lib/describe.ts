import { findArea } from '@perisai/config';
import type { BookingIssueCode, Estimate } from '@perisai/rules';
import {
  addDays,
  formatDay,
  klDateTime,
  minutesOf,
  t,
  type ServiceKey,
  type StringKey,
} from '@perisai/shared';
import type { Draft, PlaceDraft } from './draft';

/** "Tue 30 Dec" for a Kuala Lumpur date string. */
export function dayLabel(date: string): string {
  return formatDay(klDateTime(date, '12:00'));
}

const weekdayKey = (n: number) => `when.weekday.d${n}` as StringKey;
const weekdayLongKey = (n: number) => `when.weekdayLong.d${n}` as StringKey;

/** "Every weekday", "Every Friday", "Mon, Wed and Fri". */
export function weekdaysLabel(weekdays: number[]): string {
  const sorted = [...weekdays].sort();
  if (sorted.length === 7) return t('book.everyDay');
  if (sorted.join() === '1,2,3,4,5') return t('book.everyWeekday');
  if (sorted.length === 1) return t('book.every', { days: t(weekdayLongKey(sorted[0]!)) });
  const names = sorted.map((d) => t(weekdayKey(d)));
  return t('book.every', {
    days: t('book.and', { a: names.slice(0, -1).join(', '), b: names[names.length - 1]! }),
  });
}

function hoursBetween(start: string, end: string): number {
  const diff = minutesOf(end) - minutesOf(start);
  return (diff <= 0 ? diff + 1440 : diff) / 60;
}

const trimHours = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(1));

/** The WHEN line of the details card. */
export function whenSummary(d: Draft): string {
  switch (d.mode) {
    case 'hourly':
      return `${dayLabel(d.hourly.date)}, ${t('book.to', { from: d.hourly.start, to: d.hourly.end })}`;
    case 'single_trip':
      return t('book.pickupAt', { day: dayLabel(d.single.date), time: d.single.pickup });
    case 'repeat': {
      const times = d.repeat.slots.map((s) => s.start);
      const timeText =
        times.length === 2 ? t('book.and', { a: times[0]!, b: times[1]! }) : times[0]!;
      return `${weekdaysLabel(d.repeat.weekdays)}, ${timeText}`;
    }
  }
}

/** The small brass tag on the WHEN line: "5 h", "1 trip", "Monthly". */
export function whenTag(d: Draft): string {
  switch (d.mode) {
    case 'hourly':
      return t('book.tagHours', { hours: trimHours(hoursBetween(d.hourly.start, d.hourly.end)) });
    case 'single_trip':
      return t('book.tagTrip');
    case 'repeat':
      return d.repeat.weeks >= 4
        ? t('book.tagMonthly')
        : t('book.tagWeeks', { weeks: d.repeat.weeks });
  }
}

export function placeName(p: PlaceDraft | null): string {
  if (!p) return '';
  return p.label || findArea(p.area)?.name || p.address;
}

/** The ROUTE line: "Damansara Heights, then 3 stops" or "Home to Office". */
export function routeSummary(d: Draft): string {
  if (!d.pickup) return '';
  const from = d.pickup.label
    ? placeName(d.pickup)
    : (findArea(d.pickup.area)?.name ?? d.pickup.address);
  if (d.mode !== 'hourly' && d.dropoff) {
    const base = t('book.to', { from, to: placeName(d.dropoff) });
    return d.stops.length ? `${base} · ${t('route.stop', { n: d.stops.length })}` : base;
  }
  if (d.stops.length === 0) return from;
  return d.stops.length === 1
    ? t('book.thenOneStop', { place: from })
    : t('book.thenStops', { place: from, count: d.stops.length });
}

export function estimateLabel(e: Estimate, d: Draft): string {
  switch (e.unit) {
    case 'hours':
      return t(e.minimumApplied ? 'book.estimateMinimum' : 'book.estimateHours', {
        hours: trimHours(e.quantity),
      });
    case 'trip':
      return t('book.estimateTrip');
    case 'days':
      return t(d.repeat.weeks >= 4 ? 'book.estimateMonthly' : 'book.estimatePlan', {
        days: e.quantity,
      });
  }
}

export function issueText(code: BookingIssueCode | string): string {
  const text = t(`book.issues.${code}` as StringKey);
  return text === 'undefined' ? t('book.issues.invalid') : text;
}

export function crewWord(service: ServiceKey): string {
  return t(`book.crewWord.${service}`);
}

/** The date a repeat plan ends on. */
export function repeatEnd(d: Draft): string {
  return addDays(d.repeat.from, d.repeat.weeks * 7 - 1);
}
