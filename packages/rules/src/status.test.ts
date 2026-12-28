import { klDateTime } from '@perisai/shared';
import { describe, expect, it } from 'vitest';
import {
  applyCrewAction,
  confirmHandover,
  confirmReturn,
  needsHandover,
  nextCrewActions,
  type JobProgress,
} from './status';

const START = klDateTime('2027-01-04', '10:00');
const at = (hhmm: string) => klDateTime('2027-01-04', hhmm);
const job = (o: Partial<JobProgress> = {}): JobProgress => ({
  status: 'scheduled',
  startsAt: START,
  needsHandover: true,
  events: [],
  photos: 0,
  ...o,
});

describe('job flow for crew', () => {
  it('needs a car handover for a private driver and whenever a vehicle is named', () => {
    expect(needsHandover({ service: 'private_driver', vehicle: null })).toBe(true);
    expect(needsHandover({ service: 'secure_escort', vehicle: "Client's armoured Hilux" })).toBe(
      true,
    );
    expect(needsHandover({ service: 'close_protection', vehicle: null })).toBe(false);
  });

  it('allows "on my way" from two hours before the start', () => {
    expect(applyCrewAction(job(), 'on_the_way', at('07:59'))).toEqual({
      ok: false,
      error: 'too_early',
    });
    expect(applyCrewAction(job(), 'on_the_way', at('08:00'))).toEqual({
      ok: true,
      event: 'on_the_way',
      status: 'en_route',
    });
  });

  it('starts the job only once all six handover photos are confirmed', () => {
    const enRoute = job({ status: 'en_route', events: ['on_the_way'] });
    expect(confirmHandover({ ...enRoute, photos: 5 })).toEqual({
      ok: false,
      error: 'photos_missing',
    });
    expect(confirmHandover({ ...enRoute, status: 'handover', photos: 6 })).toEqual({
      ok: true,
      event: 'handover_confirmed',
      status: 'in_progress',
    });
    expect(applyCrewAction(enRoute, 'check_in', at('09:50'))).toEqual({
      ok: false,
      error: 'handover_first',
    });
  });

  it('starts the job at check-in when there is no car to hand over', () => {
    const escort = job({ status: 'en_route', needsHandover: false, events: ['on_the_way'] });
    expect(applyCrewAction(escort, 'check_in', at('09:55'))).toEqual({
      ok: true,
      event: 'checked_in',
      status: 'in_progress',
    });
  });

  it('records "arrived" once, without changing the status', () => {
    const enRoute = job({ status: 'en_route', events: ['on_the_way'] });
    expect(applyCrewAction(enRoute, 'arrived', at('09:40'))).toEqual({
      ok: true,
      event: 'arrived',
      status: 'en_route',
    });
    expect(
      applyCrewAction({ ...enRoute, events: ['on_the_way', 'arrived'] }, 'arrived', at('09:41')),
    ).toEqual({
      ok: false,
      error: 'already_done',
    });
  });

  it('completes only a job that is running', () => {
    expect(applyCrewAction(job(), 'complete', at('15:00'))).toEqual({
      ok: false,
      error: 'wrong_status',
    });
    expect(applyCrewAction(job({ status: 'in_progress' }), 'complete', at('15:00'))).toEqual({
      ok: false,
      error: 'return_first',
    });
    expect(applyCrewAction(job({ status: 'in_progress', needsHandover: false }), 'complete', at('15:00'))).toEqual({
      ok: true,
      event: 'completed',
      status: 'completed',
    });
  });

  it('offers the next buttons in order', () => {
    expect(nextCrewActions(job(), at('07:00'))).toEqual([]);
    expect(nextCrewActions(job(), at('08:30'))).toEqual(['on_the_way']);
    expect(
      nextCrewActions(job({ status: 'en_route', events: ['on_the_way'] }), at('09:30')),
    ).toEqual(['arrived', 'handover']);
    expect(
      nextCrewActions(
        job({ status: 'in_progress', events: ['on_the_way', 'arrived', 'handover_confirmed'] }),
        at('10:00'),
      ),
    ).toEqual(['check_in', 'return']);
  });

  it('completes a job with the car only after the four return photos', () => {
    const running = job({ status: 'in_progress', events: ['on_the_way', 'handover_confirmed', 'checked_in'] });
    expect(confirmReturn(running, 3)).toEqual({ ok: false, error: 'photos_missing' });
    expect(confirmReturn(running, 4)).toEqual({ ok: true, event: 'completed', status: 'completed' });
  });
});
