import type { ServiceRates } from '@perisai/config';
import { formatMoney, t, type BookingModeKey, type ServiceKey } from '@perisai/shared';

const HOUR_MS = 3_600_000;
/** Overtime is billed in steps of this many minutes, rounded up. */
export const OVERTIME_STEP_MINUTES = 30;
/** A few minutes over the booked end are not charged. */
export const OVERTIME_GRACE_MINUTES = 5;

export type ExpenseKind = 'parking' | 'toll';

export interface InvoiceLine {
  kind: 'hours' | 'trip' | 'overtime' | ExpenseKind;
  quantity: number;
  /** In sen. */
  unitPrice: number;
  /** In sen. */
  amount: number;
  /** For expenses: how many had a receipt photo. */
  receipts?: number;
}

export interface InvoiceInput {
  service: ServiceKey;
  mode: BookingModeKey;
  rates: Record<ServiceKey, Pick<ServiceRates, 'hourly' | 'minimumHours' | 'overtimeHourly' | 'singleTrip'>>;
  bookedStart: Date;
  bookedEnd: Date;
  /** When the crew completed the job. */
  completedAt: Date;
  expenses: { kind: ExpenseKind; amount: number; hasReceipt: boolean }[];
}

/**
 * The invoice for one finished job. Hourly: the booked hours (at least the
 * minimum) plus overtime past the booked end in 30-minute steps. Single trip:
 * the flat price. Parking and tolls the crew paid are passed on at cost.
 * Repeat plans are billed as a plan, not per trip, so they get no invoice here.
 */
export function computeInvoice(input: InvoiceInput): { lines: InvoiceLine[]; total: number } | null {
  if (input.mode === 'repeat') return null;
  const rate = input.rates[input.service];
  const lines: InvoiceLine[] = [];

  if (input.mode === 'hourly') {
    const booked = (input.bookedEnd.getTime() - input.bookedStart.getTime()) / HOUR_MS;
    const hours = Math.max(booked, rate.minimumHours);
    lines.push({ kind: 'hours', quantity: hours, unitPrice: rate.hourly, amount: Math.round(hours * rate.hourly) });
    const overMinutes = (input.completedAt.getTime() - input.bookedEnd.getTime()) / 60_000;
    if (overMinutes > OVERTIME_GRACE_MINUTES) {
      const steps = Math.ceil(overMinutes / OVERTIME_STEP_MINUTES);
      const overHours = (steps * OVERTIME_STEP_MINUTES) / 60;
      lines.push({
        kind: 'overtime',
        quantity: overHours,
        unitPrice: rate.overtimeHourly,
        amount: Math.round(overHours * rate.overtimeHourly),
      });
    }
  } else {
    lines.push({ kind: 'trip', quantity: 1, unitPrice: rate.singleTrip, amount: rate.singleTrip });
  }

  for (const kind of ['parking', 'toll'] as const) {
    const items = input.expenses.filter((e) => e.kind === kind);
    if (items.length === 0) continue;
    const amount = items.reduce((sum, e) => sum + e.amount, 0);
    lines.push({
      kind,
      quantity: items.length,
      unitPrice: Math.round(amount / items.length),
      amount,
      receipts: items.filter((e) => e.hasReceipt).length,
    });
  }

  return { lines, total: lines.reduce((sum, l) => sum + l.amount, 0) };
}

/** Distance driven, from the odometer at handover and at return; null if either is missing or odd. */
export function distanceDriven(startKm: number | null, endKm: number | null): number | null {
  if (startKm === null || endKm === null || endKm < startKm || endKm - startKm > 2000) return null;
  return endKm - startKm;
}

const trimHours = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(1));

/** The text of each invoice line, frozen on the invoice when it is issued. */
export function labelInvoiceLines(lines: InvoiceLine[], service: ServiceKey) {
  const name = t(`services.${service}`);
  return lines.map((l) => {
    const vars = { service: name, hours: trimHours(l.quantity), rate: formatMoney(l.unitPrice, { whole: true }), count: l.quantity };
    const label =
      l.kind === 'hours'
        ? t('invoiceLines.hours', vars)
        : l.kind === 'overtime'
          ? t('invoiceLines.overtime', vars)
          : l.kind === 'trip'
            ? t('invoiceLines.trip', vars)
            : l.kind === 'toll'
              ? l.quantity === 1
                ? t('invoiceLines.tollOne', vars)
                : t('invoiceLines.toll', vars)
              : l.receipts === l.quantity
                ? l.quantity === 1
                  ? t('invoiceLines.parkingOne', vars)
                  : t('invoiceLines.parking', vars)
                : l.quantity === 1
                  ? t('invoiceLines.parkingOneNoReceipt', vars)
                  : t('invoiceLines.parkingNoReceipts', vars);
    return { kind: l.kind, label, quantity: l.quantity, unitPrice: l.unitPrice, amount: l.amount };
  });
}
