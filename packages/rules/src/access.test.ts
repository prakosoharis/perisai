import { describe, expect, it } from 'vitest';
import {
  canReadJob,
  exposesAddress,
  isRouteUnlocked,
  redactJobForViewer,
  routeUnlocksAt,
} from './access';
import type { JobRecord, Viewer } from './types';

const start = new Date('2026-12-30T02:00:00Z'); // 10:00 in Kuala Lumpur
const minutes = (m: number) => new Date(start.getTime() + m * 60_000);

const hafiz: Viewer = { userId: 'crew-hafiz', role: 'crew', displayName: 'Hafiz R.' };
const daniel: Viewer = { userId: 'crew-daniel', role: 'crew', displayName: 'Daniel T.' };
const sofia: Viewer = { userId: 'client-sofia', role: 'client', displayName: 'Sofia A.' };
const lim: Viewer = { userId: 'client-lim', role: 'client', displayName: 'Lim family' };
const aisyah: Viewer = { userId: 'ops-aisyah', role: 'ops', displayName: 'Aisyah' };

function job(overrides: Partial<JobRecord> = {}): JobRecord {
  return {
    id: 'job-1',
    code: 'J-0509',
    service: 'private_driver',
    mode: 'hourly',
    rider: 'me',
    status: 'scheduled',
    startsAt: start,
    endsAt: minutes(300),
    clientUserId: sofia.userId,
    clientName: 'Sofia A.',
    clientFullName: 'Sofia Aziz',
    clientPhone: '+60 12-345 6789',
    clientAlias: null,
    passengerName: null,
    passengerPhone: null,
    children: [],
    pickupArea: 'Damansara Heights',
    stops: [
      { seq: 1, label: 'Pickup', area: 'Damansara Heights', address: '12 Jalan Setiakasih', lat: 3.15, lng: 101.66 },
      { seq: 2, label: 'Shopping', area: 'Bukit Bintang', address: 'Pavilion KL', lat: 3.149, lng: 101.713 },
    ],
    dressCode: 'Smart casual',
    vehicle: "Client's Alphard",
    note: 'Errands and a family lunch',
    price: 42_400,
    tags: ['family'],
    crew: [{ id: hafiz.userId, displayName: 'Hafiz R.', initials: 'HR', roleTitle: 'Licensed security driver', pay: 17_500 }],
    events: [],
    handover: null,
    ...overrides,
  };
}

describe('route unlock at T-2h', () => {
  it('unlocks exactly two hours before the start', () => {
    expect(routeUnlocksAt(start).toISOString()).toBe('2026-12-30T00:00:00.000Z');
    expect(isRouteUnlocked(start, minutes(-121))).toBe(false);
    expect(isRouteUnlocked(start, minutes(-120))).toBe(true);
    expect(isRouteUnlocked(start, minutes(30))).toBe(true);
  });

  it('shows assigned crew only the pickup area before the unlock', () => {
    const view = redactJobForViewer(job(), hafiz, minutes(-180));
    expect(view.routeLocked).toBe(true);
    expect(view.stops).toEqual([]);
    expect(view.pickupArea).toBe('Damansara Heights');
    expect(view.note).toBeNull();
    expect(exposesAddress(view)).toBe(false);
  });

  it('shows assigned crew the full route after the unlock', () => {
    const view = redactJobForViewer(job(), hafiz, minutes(-90));
    expect(view.routeLocked).toBe(false);
    expect(view.stops.map((s) => s.address)).toEqual(['12 Jalan Setiakasih', 'Pavilion KL']);
    expect(exposesAddress(view)).toBe(true);
  });

  it('never locks the route for the client or ops', () => {
    expect(redactJobForViewer(job(), sofia, minutes(-600)).routeLocked).toBe(false);
    expect(redactJobForViewer(job(), aisyah, minutes(-600)).routeLocked).toBe(false);
  });
});

describe('who can read a job', () => {
  it('lets crew read only jobs assigned to them', () => {
    expect(canReadJob(hafiz, job())).toBe(true);
    expect(canReadJob(daniel, job())).toBe(false);
    expect(() => redactJobForViewer(job(), daniel, minutes(0))).toThrow();
  });

  it('lets clients read only their own bookings', () => {
    expect(canReadJob(sofia, job())).toBe(true);
    expect(canReadJob(lim, job())).toBe(false);
  });

  it('lets ops read every job', () => {
    expect(canReadJob(aisyah, job())).toBe(true);
  });
});

describe("children's details", () => {
  const school = job({
    rider: 'children',
    clientUserId: lim.userId,
    clientName: 'Lim family',
    clientFullName: 'Lim Wei Ling',
    children: [
      { name: 'Ethan Lim', school: 'Garden International School' },
      { name: 'Chloe Lim', school: 'Garden International School' },
    ],
  });

  it('are visible to the assigned crew member, with the school only after the unlock', () => {
    const before = redactJobForViewer(school, hafiz, minutes(-180));
    expect(before.children?.map((c) => c.name)).toEqual(['Ethan Lim', 'Chloe Lim']);
    expect(before.children?.every((c) => c.school === null)).toBe(true);

    const after = redactJobForViewer(school, hafiz, minutes(-60));
    expect(after.children?.[0]?.school).toBe('Garden International School');
  });

  it('are hidden from ops unless explicitly revealed', () => {
    const view = redactJobForViewer(school, aisyah, minutes(0));
    expect(view.children).toBeNull();
    expect(view.childrenCount).toBe(2);
    expect(redactJobForViewer(school, aisyah, minutes(0), { revealChildren: true }).children).toHaveLength(2);
  });

  it('are visible to the parent who booked', () => {
    expect(redactJobForViewer(school, lim, minutes(0)).children).toHaveLength(2);
  });
});

describe('client names and phone numbers', () => {
  const vip = job({ clientAlias: 'VIP-07', clientName: 'Example C.', clientFullName: 'Example Client' });

  it('hide the client behind the alias for crew and ops', () => {
    const crewView = redactJobForViewer(vip, hafiz, minutes(0));
    expect(crewView.clientLabel).toBe('VIP-07');
    expect(crewView.clientHidden).toBe(true);
    expect(crewView.clientPhoneMasked).toBeNull();
    expect(redactJobForViewer(vip, aisyah, minutes(0)).clientLabel).toBe('VIP-07');
  });

  it('let ops reveal the name explicitly', () => {
    const view = redactJobForViewer(vip, aisyah, minutes(0), { revealClientName: true });
    expect(view.clientLabel).toBe('Example Client');
    expect(view.clientHidden).toBe(false);
  });

  it('show the display name, never the full name, unless ops reveals it', () => {
    expect(redactJobForViewer(job(), hafiz, minutes(0)).clientLabel).toBe('Sofia A.');
    expect(redactJobForViewer(job(), aisyah, minutes(0)).clientLabel).toBe('Sofia A.');
    expect(JSON.stringify(redactJobForViewer(job(), hafiz, minutes(0)))).not.toContain('Aziz');
  });

  it('mask every phone number', () => {
    const view = redactJobForViewer(job({ passengerName: 'Mr Chen', passengerPhone: '+86 139 1234 5678' }), hafiz, minutes(0));
    expect(view.clientPhoneMasked).toBe('+60 •• ••• ••89');
    expect(view.passenger?.phoneMasked).toBe('+86 •• ••• ••78');
    expect(JSON.stringify(view)).not.toContain('6789');
  });
});

describe('money and internal fields', () => {
  it('shows crew their own pay but not the price or tags', () => {
    const view = redactJobForViewer(job(), hafiz, minutes(0));
    expect(view.crewPay).toBe(17_500);
    expect(view.price).toBeUndefined();
    expect(view.tags).toBeUndefined();
  });

  it('never sends internal tags to the client', () => {
    const view = redactJobForViewer(job(), sofia, minutes(0));
    expect(view.price).toBe(42_400);
    expect(view.tags).toBeUndefined();
    expect(view.crewPay).toBeUndefined();
  });

  it('shows ops the tags', () => {
    expect(redactJobForViewer(job(), aisyah, minutes(0)).tags).toEqual(['family']);
  });
});
