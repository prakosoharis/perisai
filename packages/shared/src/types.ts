import type { BookingModeKey, ServiceKey } from '@perisai/config';

export type { BookingModeKey, ServiceKey };

export type Role = 'client' | 'ops' | 'crew';

export type RiderKey = 'me' | 'someone_else' | 'children';

export type JobStatus =
  | 'needs_crew'
  | 'scheduled'
  | 'en_route'
  | 'handover'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export const SERVICES: readonly ServiceKey[] = ['private_driver', 'secure_escort', 'close_protection'];
export const BOOKING_MODES: readonly BookingModeKey[] = ['hourly', 'single_trip', 'repeat'];
export const RIDERS: readonly RiderKey[] = ['me', 'someone_else', 'children'];

/** The signed-in user, as returned by GET /api/v1/me. */
export interface SessionUser {
  id: string;
  role: Role;
  displayName: string;
  email: string;
  /** Always masked, e.g. "+60 •• ••• ••89". */
  phoneMasked: string | null;
  /** Crew only: staff code such as "P-0231". */
  crewCode?: string;
  /** Crew only. */
  onDuty?: boolean;
}

export interface StopView {
  seq: number;
  label: string;
  area: string;
  /** Null when the viewer may not see the full address yet. */
  address: string | null;
  lat: number | null;
  lng: number | null;
}

export interface CrewOnJob {
  id: string;
  displayName: string;
  initials: string;
  roleTitle: string;
}

/**
 * A job as a specific viewer is allowed to see it. Produced on the server by
 * `redactJobForViewer` in @perisai/rules; the apps never receive more than this.
 */
export interface JobView {
  id: string;
  code: string;
  service: ServiceKey;
  mode: BookingModeKey;
  rider: RiderKey;
  status: JobStatus;
  startsAt: string;
  endsAt: string;
  /** Real name, or the alias (e.g. "VIP-07") when the client is hidden from this viewer. */
  clientLabel: string;
  clientHidden: boolean;
  clientPhoneMasked: string | null;
  passenger: { name: string; phoneMasked: string | null } | null;
  /** Null when the viewer may not see the children's details. */
  children: { name: string; school: string | null }[] | null;
  childrenCount: number;
  pickupArea: string;
  routeLocked: boolean;
  /** When the full route becomes visible to crew (ISO). */
  routeUnlocksAt: string;
  stops: StopView[];
  dressCode: string | null;
  vehicle: string | null;
  note: string | null;
  crew: CrewOnJob[];
  /** Crew only: what this crew member earns for the job, in sen. */
  crewPay?: number;
  /** Client and ops only: the price, in sen. */
  price?: number;
  /** Ops only: internal reporting tags. Never sent to clients or crew. */
  tags?: string[];
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}

/** Client prices for one service, in sen. What crew earn is never sent to the apps. */
export interface ClientRates {
  hourly: number;
  minimumHours: number;
  overtimeHourly: number;
  singleTrip: number;
  repeatPerDay: number;
}

export interface SavedPlace {
  id: string;
  label: string;
  address: string;
  /** Area key, see `areas` in @perisai/config. */
  area: string;
}

/** Everything the Book screen needs, from GET /api/v1/booking-options. */
export interface BookingOptions {
  rates: Record<ServiceKey, ClientRates>;
  places: SavedPlace[];
  rules: {
    minLeadMinutes: number;
    maxDaysAhead: number;
    maxRepeatWeeks: number;
    defaultRepeatWeeks: number;
    singleTripHours: number;
  };
}

export type BookingStatus = 'requested' | 'confirmed' | 'cancelled';

/** One booking as its client sees it in "My bookings". */
export interface BookingSummary {
  id: string;
  service: ServiceKey;
  mode: BookingModeKey;
  rider: RiderKey;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  /** Total price, in sen. */
  estimate: number;
  pickupArea: string;
  /** How many jobs the booking holds (more than one for a repeat plan). */
  jobCount: number;
  /** The next job that has not ended yet, if any. */
  next: {
    code: string;
    startsAt: string;
    endsAt: string;
    status: JobStatus;
    crew: string[];
  } | null;
  createdAt: string;
}

/** Why the server refused a booking; codes match `validateBooking` in @perisai/rules. */
export interface BookingIssueBody {
  error: { code: 'invalid_booking'; message: string };
  issues: { field: string; code: string }[];
}
