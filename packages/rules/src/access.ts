import { brand } from '@perisai/config';
import { maskPhone, type JobView } from '@perisai/shared';
import type { JobRecord, Viewer } from './types';

const HOUR_MS = 60 * 60 * 1000;

/** When the full route and addresses become visible to the assigned crew. */
export function routeUnlocksAt(startsAt: Date, hours: number = brand.routeUnlockHours): Date {
  return new Date(startsAt.getTime() - hours * HOUR_MS);
}

/** True from T-2h (inclusive) onwards. */
export function isRouteUnlocked(startsAt: Date, now: Date, hours: number = brand.routeUnlockHours): boolean {
  return now.getTime() >= routeUnlocksAt(startsAt, hours).getTime();
}

export function isAssignedCrew(viewer: Viewer, job: Pick<JobRecord, 'crew'>): boolean {
  return viewer.role === 'crew' && job.crew.some((c) => c.id === viewer.userId);
}

/**
 * Whether a viewer may open a job at all.
 * - ops: every job
 * - client: only jobs they booked
 * - crew: only jobs they are assigned to
 */
export function canReadJob(viewer: Viewer, job: Pick<JobRecord, 'clientUserId' | 'crew'>): boolean {
  switch (viewer.role) {
    case 'ops':
      return true;
    case 'client':
      return job.clientUserId === viewer.userId;
    case 'crew':
      return isAssignedCrew(viewer, job);
  }
}

export interface RedactOptions {
  /** Ops only: show the real name behind a client alias. The caller must log this. */
  revealClientName?: boolean;
  /** Ops only: show children's names and school. The caller must log this. */
  revealChildren?: boolean;
}

/**
 * Reduces a job to what this viewer is allowed to see. Throws if the viewer may
 * not read the job at all, so callers must check `canReadJob` first and log the
 * blocked attempt.
 */
export function redactJobForViewer(
  job: JobRecord,
  viewer: Viewer,
  now: Date,
  opts: RedactOptions = {},
): JobView {
  if (!canReadJob(viewer, job)) {
    throw new Error(`Viewer ${viewer.userId} may not read job ${job.code}`);
  }

  const isOps = viewer.role === 'ops';
  const isClient = viewer.role === 'client';
  const isCrew = viewer.role === 'crew';

  const unlockAt = routeUnlocksAt(job.startsAt);
  // The route lock applies to crew only. The client booked the route; ops runs it.
  const routeLocked = isCrew && !isRouteUnlocked(job.startsAt, now);

  // Client name: the client always sees their own name. Everyone else sees the
  // alias when one is set. Ops can reveal the full name explicitly (logged).
  const revealed = isOps && opts.revealClientName === true;
  const hidden = !isClient && job.clientAlias !== null && !revealed;
  const clientLabel = hidden ? job.clientAlias! : revealed ? job.clientFullName : job.clientName;

  // Children's details: the booking client, the assigned crew member, or ops on
  // an explicit (logged) reveal. The school is a location, so crew see it only
  // once the route unlocks.
  let children: JobView['children'] = null;
  if (job.children.length > 0) {
    if (isClient || (isOps && opts.revealChildren)) {
      children = job.children.map((c) => ({ name: c.name, school: c.school }));
    } else if (isCrew) {
      children = job.children.map((c) => ({ name: c.name, school: routeLocked ? null : c.school }));
    }
  }

  const stops = routeLocked
    ? []
    : job.stops.map((s) => ({
        seq: s.seq,
        label: s.label,
        area: s.area,
        address: s.address,
        lat: s.lat,
        lng: s.lng,
      }));

  const view: JobView = {
    id: job.id,
    code: job.code,
    service: job.service,
    mode: job.mode,
    rider: job.rider,
    status: job.status,
    startsAt: job.startsAt.toISOString(),
    endsAt: job.endsAt.toISOString(),
    clientLabel,
    clientHidden: hidden,
    clientPhoneMasked: hidden ? null : maskPhone(job.clientPhone),
    passenger: job.passengerName
      ? { name: job.passengerName, phoneMasked: maskPhone(job.passengerPhone) }
      : null,
    children,
    childrenCount: job.children.length,
    pickupArea: job.pickupArea,
    routeLocked,
    routeUnlocksAt: unlockAt.toISOString(),
    stops,
    dressCode: job.dressCode,
    vehicle: job.vehicle,
    note: isCrew && routeLocked ? null : job.note,
    crew: job.crew.map(({ id, displayName, initials, roleTitle }) => ({
      id,
      displayName,
      initials,
      roleTitle,
    })),
    events: job.events.map((e) => ({ type: e.type, at: e.at.toISOString(), by: e.by })),
    handover: job.handover
      ? {
          photos: job.handover.photos.map((p) => ({
            slot: p.slot,
            takenAt: p.takenAt.toISOString(),
            // Served by the API after an access check; `v` changes when a photo is retaken.
            path: `/api/v1/jobs/${job.code}/photos/${p.slot}?v=${p.takenAt.getTime()}`,
          })),
          odometerKm: job.handover.odometerKm,
          fuel: job.handover.fuel,
          marks: job.handover.marks,
          confirmedAt: job.handover.confirmedAt?.toISOString() ?? null,
          returnPhotos: job.handover.returnPhotos.map((p) => ({
            slot: p.slot,
            takenAt: p.takenAt.toISOString(),
            path: `/api/v1/jobs/${job.code}/return-photos/${p.slot}?v=${p.takenAt.getTime()}`,
          })),
        }
      : null,
  };

  if (isCrew) view.crewPay = job.crew.find((c) => c.id === viewer.userId)?.pay ?? 0;
  if (isClient || isOps) view.price = job.price;
  if (isOps) view.tags = [...job.tags];

  return view;
}

/** True when this view exposes at least one full address, so the API logs an address view. */
export function exposesAddress(view: JobView): boolean {
  return view.stops.some((s) => s.address !== null);
}
