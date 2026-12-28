import { brand } from '@perisai/config';
import { klDateTime } from '@perisai/shared';
import { describe, expect, it } from 'vitest';
import { computeInvoice, distanceDriven, labelInvoiceLines } from './invoice';

const at = (hhmm: string) => klDateTime('2027-01-04', hhmm);
const base = {
  service: 'private_driver' as const,
  mode: 'hourly' as const,
  rates: brand.rates,
  bookedStart: at('10:00'),
  bookedEnd: at('15:00'),
  completedAt: at('15:04'),
  expenses: [],
};

describe('invoice', () => {
  it('bills the booked hours, as in the design: 5 h x RM 80 plus RM 24 parking', () => {
    const inv = computeInvoice({
      ...base,
      expenses: [8, 8, 8].map((rm) => ({ kind: 'parking' as const, amount: rm * 100, hasReceipt: true })),
    })!;
    expect(inv.lines).toEqual([
      { kind: 'hours', quantity: 5, unitPrice: 8000, amount: 40000 },
      { kind: 'parking', quantity: 3, unitPrice: 800, amount: 2400, receipts: 3 },
    ]);
    expect(inv.total).toBe(42400);
  });

  it('adds overtime in 30-minute steps past a 5-minute grace', () => {
    const inv = computeInvoice({ ...base, completedAt: at('15:40') })!;
    expect(inv.lines[1]).toEqual({ kind: 'overtime', quantity: 1, unitPrice: 10000, amount: 10000 });
    expect(computeInvoice({ ...base, completedAt: at('15:05') })!.lines).toHaveLength(1);
  });

  it('bills at least the minimum hours', () => {
    const inv = computeInvoice({ ...base, bookedEnd: at('11:00'), completedAt: at('11:00') })!;
    expect(inv.lines[0]).toMatchObject({ quantity: 3, amount: 24000 });
  });

  it('bills a single trip at the flat price, and no per-trip invoice for a repeat plan', () => {
    expect(computeInvoice({ ...base, mode: 'single_trip' })!.total).toBe(18000);
    expect(computeInvoice({ ...base, mode: 'repeat' })).toBeNull();
  });

  it('works out the distance from the odometer, ignoring nonsense', () => {
    expect(distanceDriven(31870, 31908)).toBe(38);
    expect(distanceDriven(31870, 31000)).toBeNull();
    expect(distanceDriven(null, 31908)).toBeNull();
  });

  it('labels each line in plain English, singular or plural', () => {
    const labels = (expenses: { kind: 'parking' | 'toll'; amount: number; hasReceipt: boolean }[]) =>
      labelInvoiceLines(computeInvoice({ ...base, completedAt: at('16:10'), expenses })!.lines, 'private_driver').map((l) => l.label);
    expect(labels([{ kind: 'parking', amount: 1250, hasReceipt: false }, { kind: 'toll', amount: 300, hasReceipt: true }])).toEqual([
      'Private driver, 5 h x RM 80',
      'Overtime, 1.5 h x RM 100',
      'Parking',
      'Toll',
    ]);
    expect(labels([800, 800].map((amount) => ({ kind: 'parking' as const, amount, hasReceipt: true }))).slice(2)).toEqual([
      'Parking at 2 stops, receipts attached',
    ]);
  });
});
