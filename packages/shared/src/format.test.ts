import { describe, expect, it } from 'vitest';
import { formatMoney, formatRange, initials, maskPhone } from './format';
import { klAt } from './time';

describe('formatMoney', () => {
  it('formats sen as ringgit', () => {
    expect(formatMoney(42_400)).toBe('RM 424.00');
    expect(formatMoney(718_000, { whole: true })).toBe('RM 7,180');
  });
});

describe('maskPhone', () => {
  it('keeps only the country code and the last two digits', () => {
    expect(maskPhone('+60 12-345 6789')).toBe('+60 •• ••• ••89');
    expect(maskPhone('012-345 6789')).toBe('•• ••• ••89');
  });
  it('handles empty values', () => {
    expect(maskPhone(null)).toBeNull();
    expect(maskPhone('12')).toBe('••••');
  });
});

describe('Kuala Lumpur time', () => {
  it('builds instants from KL wall-clock times', () => {
    const base = new Date('2026-12-29T20:00:00Z'); // already Tue 30 Dec 04:00 in KL
    const start = klAt(base, 0, '10:00');
    expect(start.toISOString()).toBe('2026-12-30T02:00:00.000Z');
    expect(formatRange(start, klAt(base, 0, '15:00'))).toBe('Wed 30 Dec, 10:00 to 15:00');
  });
  it('makes initials', () => {
    expect(initials('Hafiz R.')).toBe('HR');
  });
});
