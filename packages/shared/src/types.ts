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

/** What happened on a job, in order. Shown to the client as the trip timeline. */
export type JobEventType =
  | 'on_the_way'
  | 'arrived'
  | 'handover_started'
  | 'handover_confirmed'
  | 'checked_in'
  | 'completed';

/** The six car handover photos, in the order crew take them. */
export type HandoverSlot = 'front' | 'rear' | 'left' | 'right' | 'dashboard' | 'keys';
export const HANDOVER_SLOTS: readonly HandoverSlot[] = ['front', 'rear', 'left', 'right', 'dashboard', 'keys'];
/** Photos taken when the car is given back. */
export type ReturnSlot = 'front' | 'rear' | 'left' | 'right';
export const RETURN_SLOTS: readonly ReturnSlot[] = ['front', 'rear', 'left', 'right'];

export type FuelLevel = 'empty' | 'quarter' | 'half' | 'three_quarters' | 'full';
export const FUEL_LEVELS: readonly FuelLevel[] = ['empty', 'quarter', 'half', 'three_quarters', 'full'];

/** What a crew member can do next on a job, from the job screen. */
export type CrewAction = 'on_the_way' | 'arrived' | 'check_in' | 'complete';

export interface JobEventView {
  type: JobEventType;
  at: string;
  /** Who did it, e.g. "Hafiz R."; null for system events. */
  by: string | null;
}

export interface HandoverView {
  /** Photos taken so far. `path` is the API path; send the session token to load it. */
  photos: { slot: HandoverSlot; takenAt: string; path: string }[];
  odometerKm: number | null;
  fuel: FuelLevel | null;
  /** Existing marks on the car, written by crew at handover. */
  marks: string | null;
  confirmedAt: string | null;
  /** The four photos crew take when they give the car back. */
  returnPhotos: { slot: ReturnSlot; takenAt: string; path: string }[];
}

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
  /** The trip so far, oldest first. */
  events: JobEventView[];
  /** Car handover, for jobs with the client's car; null when the job has no handover. */
  handover: HandoverView | null;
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

/** Where a crew member is, live. `simulated` positions come from the demo route simulator. */
export interface LivePosition {
  lat: number;
  lng: number;
  heading: number | null;
  at: string;
  source: 'device' | 'simulated';
}

/** The client's (or ops') view of a trip under way, from GET /api/v1/jobs/{code}/live. */
export interface LiveTrip {
  code: string;
  status: JobStatus;
  /** True while the crew position is shared (on the way until done). */
  live: boolean;
  position: LivePosition | null;
  stops: { seq: number; label: string; area: string; lat: number; lng: number }[];
  next: { seq: number; label: string; area: string; etaMinutes: number | null } | null;
}

/** What a share-trip link shows family: no addresses, phone numbers or client name. */
export interface SharedTrip {
  crewFirstName: string;
  status: JobStatus;
  startsAt: string;
  endsAt: string;
  position: LivePosition | null;
  next: { area: string; etaMinutes: number | null } | null;
}

/** A notice shown as a banner in the apps (job assigned, crew on the way, SOS acknowledged). */
export interface AppNotification {
  id: number;
  kind:
    | 'job_assigned'
    | 'crew_confirmed'
    | 'crew_on_the_way'
    | 'crew_arrived'
    | 'trip_complete'
    | 'sos_acknowledged'
    | 'sos_resolved'
    | 'backup_needed';
  title: string;
  body: string;
  /** Where tapping the banner goes. */
  jobCode: string | null;
  createdAt: string;
}

/** The SOS the signed-in person raised, as their app shows it. */
export interface SosStatus {
  id: string;
  state: 'sent' | 'acknowledged' | 'resolved' | 'cancelled';
  jobCode: string | null;
  raisedAt: string;
  acknowledgedAt: string | null;
  /** The ops person who acknowledged it. */
  acknowledgedBy: string | null;
  backup: { name: string; etaMinutes: number }[];
}

/** A crew member as their client sees them after the booking is confirmed. No ratings, ever. */
export interface CrewProfile {
  id: string;
  /** First name and initial, e.g. "Hafiz R.". */
  name: string;
  initials: string;
  roleTitle: string;
  bio: string;
  yearsSecurity: number;
  yearsCompany: number;
  certifications: string[];
  languages: string[];
}

export interface InvoiceView {
  id: string;
  number: string;
  status: 'unpaid' | 'paid';
  /** In sen. */
  total: number;
  issuedAt: string;
  paidAt: string | null;
  lines: { label: string; amount: number }[];
}

export interface ExpenseView {
  id: number;
  kind: 'parking' | 'toll';
  /** In sen. */
  amount: number;
  /** API path of the receipt photo, if one was taken. */
  receiptPath: string | null;
  at: string;
}

/** Meet your driver and Trip complete, from GET /api/v1/jobs/{code}/summary (the booking client and ops). */
export interface TripSummary {
  code: string;
  status: JobStatus;
  service: ServiceKey;
  mode: BookingModeKey;
  startsAt: string;
  endsAt: string;
  completedAt: string | null;
  /** Empty until ops assigns crew. */
  crew: CrewProfile[];
  returnReport: {
    photos: { slot: ReturnSlot; takenAt: string; path: string }[];
    odometerKm: number;
    fuel: FuelLevel;
    fuelAtHandover: FuelLevel | null;
    newMarks: string | null;
    keysHandedAt: string;
    distanceKm: number | null;
  } | null;
  expenses: ExpenseView[];
  invoice: InvoiceView | null;
  /** The client's own rating of the trip (internal; never shown on profiles). */
  rating: number | null;
  /** The client marked the (first) crew member as preferred. */
  preferred: boolean;
  /** A repeat plan is billed as a plan, not per trip. */
  coveredByPlan: boolean;
}

/** A recent finished trip in "My bookings". */
export interface PastTrip {
  code: string;
  service: ServiceKey;
  completedAt: string;
  invoice: { number: string; status: 'unpaid' | 'paid'; total: number } | null;
}
