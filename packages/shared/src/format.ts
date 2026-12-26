import { brand } from '@perisai/config';

const { timeZone, locale, currency } = brand;

/** Formats sen as "RM 424.00", or "RM 400" with `{ whole: true }`. */
export function formatMoney(sen: number, opts: { whole?: boolean } = {}): string {
  const value = sen / 100;
  const digits = opts.whole ? 0 : 2;
  const number = value.toLocaleString('en-MY', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${currency.symbol} ${number}`;
}

function parts(date: Date | string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, { timeZone, ...options }).format(new Date(date));
}

/** "10:00" in Kuala Lumpur time. */
export function formatTime(date: Date | string): string {
  return parts(date, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

/** "Tue 30 Dec" in Kuala Lumpur time. */
export function formatDay(date: Date | string): string {
  const weekday = parts(date, { weekday: 'short' });
  const day = parts(date, { day: 'numeric' });
  const month = parts(date, { month: 'short' });
  return `${weekday} ${day} ${month}`;
}

/** "Tue 30 Dec, 10:00 to 15:00". */
export function formatRange(start: Date | string, end: Date | string): string {
  return `${formatDay(start)}, ${formatTime(start)} to ${formatTime(end)}`;
}

/** Initials from a display name: "Hafiz R." -> "HR", "Aisyah" -> "AI". */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/**
 * Masks a phone number, keeping the country code and the last two digits:
 * "+60 12-345 6789" -> "+60 •• ••• ••89". Numbers are masked in every view;
 * calls go through the app.
 */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  const hasCountry = phone.trim().startsWith('+');
  const country = hasCountry ? `+${digits.slice(0, 2)} ` : '';
  return `${country}•• ••• ••${digits.slice(-2)}`;
}
