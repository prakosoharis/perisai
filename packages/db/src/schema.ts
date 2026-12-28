import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const roleEnum = pgEnum('role', ['client', 'ops', 'crew']);
export const serviceEnum = pgEnum('service', ['private_driver', 'secure_escort', 'close_protection']);
export const bookingModeEnum = pgEnum('booking_mode', ['hourly', 'single_trip', 'repeat']);
export const riderEnum = pgEnum('rider', ['me', 'someone_else', 'children']);
export const genderEnum = pgEnum('gender', ['female', 'male']);
export const bookingStatusEnum = pgEnum('booking_status', ['requested', 'confirmed', 'cancelled']);
export const jobStatusEnum = pgEnum('job_status', [
  'needs_crew',
  'scheduled',
  'en_route',
  'handover',
  'in_progress',
  'completed',
  'cancelled',
]);
export const accessActionEnum = pgEnum('access_action', [
  'address_view',
  'invoice_download',
  'export',
  'blocked',
  'client_name_reveal',
  'children_reveal',
  'live_view',
  'route_unlocked',
  'login',
  'login_failed',
  'demo_reset',
]);
export const accessOutcomeEnum = pgEnum('access_outcome', ['allowed', 'blocked']);
export const jobEventTypeEnum = pgEnum('job_event_type', [
  'on_the_way',
  'arrived',
  'handover_started',
  'handover_confirmed',
  'checked_in',
  'completed',
]);
export const handoverSlotEnum = pgEnum('handover_slot', ['front', 'rear', 'left', 'right', 'dashboard', 'keys']);
export const fuelLevelEnum = pgEnum('fuel_level', ['empty', 'quarter', 'half', 'three_quarters', 'full']);
export const returnSlotEnum = pgEnum('return_slot', ['front', 'rear', 'left', 'right']);
export const expenseKindEnum = pgEnum('expense_kind', ['parking', 'toll']);
export const invoiceStatusEnum = pgEnum('invoice_status', ['unpaid', 'paid']);

export const users = pgTable('users', {
  id: id(),
  role: roleEnum('role').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  /** Full legal name. Only ops and the user see it. */
  fullName: text('full_name').notNull(),
  /** Name shown in the product, e.g. "Hafiz R." or "Tan Holdings". */
  displayName: text('display_name').notNull(),
  phone: text('phone'),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 of the bearer token. The token itself is never stored. */
    tokenHash: text('token_hash').notNull().unique(),
    app: roleEnum('app').notNull(),
    createdAt: createdAt(),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const crewProfiles = pgTable('crew_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  code: text('code').notNull().unique(),
  roleTitle: text('role_title').notNull(),
  /** Written and checked by the company; work style only. */
  bio: text('bio').notNull(),
  yearsSecurity: integer('years_security').notNull(),
  yearsCompany: integer('years_company').notNull(),
  certifications: text('certifications').array().notNull().default(sql`'{}'::text[]`),
  languages: text('languages').array().notNull().default(sql`'{}'::text[]`),
  gender: genderEnum('gender').notNull(),
  services: serviceEnum('services').array().notNull(),
  dressCodes: text('dress_codes').array().notNull().default(sql`'{}'::text[]`),
  /** Cleared for rides with children. */
  childrenCleared: boolean('children_cleared').notNull().default(false),
  homeArea: text('home_area').notNull(),
  homeLat: doublePrecision('home_lat').notNull(),
  homeLng: doublePrecision('home_lng').notNull(),
  onDuty: boolean('on_duty').notNull().default(false),
  dutySince: ts('duty_since'),
  lastShiftEnd: ts('last_shift_end'),
});

export const clientProfiles = pgTable('client_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** For corporate clients, e.g. "Tan Holdings, corporate account". */
  accountNote: text('account_note'),
});

/** Places a client saved for quick booking (Home, Office, School). */
export const clientPlaces = pgTable(
  'client_places',
  {
    id: id(),
    clientUserId: uuid('client_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    label: text('label').notNull(),
    address: text('address').notNull(),
    /** Area key from @perisai/config `areas`. */
    area: text('area').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
  },
  (t) => [index('client_places_client_idx').on(t.clientUserId)],
);

/** Numbers for job codes (J-0521, J-0522, ...). The seed moves it past the seeded jobs. */
export const jobCodeSeq = pgSequence('job_code_seq', { startWith: 1000 });

export const bookings = pgTable(
  'bookings',
  {
    id: id(),
    clientUserId: uuid('client_user_id')
      .notNull()
      .references(() => users.id),
    service: serviceEnum('service').notNull(),
    mode: bookingModeEnum('mode').notNull(),
    rider: riderEnum('rider').notNull(),
    passengerName: text('passenger_name'),
    passengerPhone: text('passenger_phone'),
    /** Only the booking client and the assigned crew see these. */
    children: jsonb('children').$type<{ name: string; school: string }[]>().notNull().default([]),
    femaleOfficerRequested: boolean('female_officer_requested').notNull().default(false),
    /** Code that hides the client's name on sensitive jobs, e.g. "VIP-07". */
    clientAlias: text('client_alias'),
    note: text('note'),
    /** For repeat bookings: the plan's dates, weekdays (1 = Monday) and daily time slots (KL time). */
    recurrence: jsonb('recurrence').$type<{
      from: string;
      to: string;
      weekdays: number[];
      slots: { start: string; end: string }[];
    }>(),
    /** The app's request id, so a double tap cannot create two bookings. */
    requestId: text('request_id'),
    startsAt: ts('starts_at').notNull(),
    endsAt: ts('ends_at').notNull(),
    estimate: integer('estimate').notNull(),
    status: bookingStatusEnum('status').notNull().default('requested'),
    createdAt: createdAt(),
  },
  (t) => [
    index('bookings_client_idx').on(t.clientUserId),
    uniqueIndex('bookings_client_request_idx').on(t.clientUserId, t.requestId),
  ],
);

export const jobs = pgTable(
  'jobs',
  {
    id: id(),
    code: text('code').notNull().unique(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    startsAt: ts('starts_at').notNull(),
    endsAt: ts('ends_at').notNull(),
    status: jobStatusEnum('status').notNull().default('needs_crew'),
    /** What crew see before the route unlocks. */
    pickupArea: text('pickup_area').notNull(),
    dressCode: text('dress_code'),
    vehicle: text('vehicle'),
    crewNeeded: integer('crew_needed').notNull().default(1),
    languagesNeeded: text('languages_needed').array().notNull().default(sql`'{}'::text[]`),
    /** Client price for this job, in sen. */
    price: integer('price').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('jobs_starts_idx').on(t.startsAt)],
);

export const jobStops = pgTable(
  'job_stops',
  {
    id: id(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    label: text('label').notNull(),
    area: text('area').notNull(),
    address: text('address').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
  },
  (t) => [index('job_stops_job_idx').on(t.jobId)],
);

export const jobCrew = pgTable(
  'job_crew',
  {
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    crewUserId: uuid('crew_user_id')
      .notNull()
      .references(() => users.id),
    /** What this crew member earns for the job, in sen. */
    pay: integer('pay').notNull(),
    assignedAt: createdAt(),
    assignedBy: uuid('assigned_by').references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.crewUserId] }), index('job_crew_crew_idx').on(t.crewUserId)],
);

/** Internal reporting tags. Never shown to clients or crew. */
/** The trip timeline: what crew did and when. Append-only. */
export const jobEvents = pgTable(
  'job_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    type: jobEventTypeEnum('type').notNull(),
    at: ts('at').notNull().defaultNow(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
  },
  (t) => [index('job_events_job_idx').on(t.jobId)],
);

/** One photo per position at car handover. The file is in private storage; only its path is here. */
export const handoverPhotos = pgTable(
  'handover_photos',
  {
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    slot: handoverSlotEnum('slot').notNull(),
    storagePath: text('storage_path').notNull(),
    contentType: text('content_type').notNull(),
    bytes: integer('bytes').notNull(),
    takenAt: ts('taken_at').notNull(),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    uploadedBy: uuid('uploaded_by').references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.slot] })],
);

/** What crew recorded at car handover. */
export const handovers = pgTable('handovers', {
  jobId: uuid('job_id')
    .primaryKey()
    .references(() => jobs.id, { onDelete: 'cascade' }),
  odometerKm: integer('odometer_km'),
  fuel: fuelLevelEnum('fuel'),
  marks: text('marks'),
  confirmedAt: ts('confirmed_at'),
  confirmedBy: uuid('confirmed_by').references(() => users.id),
});

/** Where crew were, as their phones reported it. The newest row per person is their live position. */
export const crewPositions = pgTable(
  'crew_positions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    crewUserId: uuid('crew_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The live job at the time, if any. */
    jobId: uuid('job_id').references(() => jobs.id, { onDelete: 'set null' }),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    heading: doublePrecision('heading'),
    speed: doublePrecision('speed'),
    accuracy: doublePrecision('accuracy'),
    at: ts('at').notNull().defaultNow(),
  },
  (t) => [index('crew_positions_crew_at_idx').on(t.crewUserId, t.at), index('crew_positions_job_idx').on(t.jobId)],
);

/** A demo route simulation: the crew marker drives the job's route from `startedAt`. */
export const routeSimulations = pgTable('route_simulations', {
  jobId: uuid('job_id')
    .primaryKey()
    .references(() => jobs.id, { onDelete: 'cascade' }),
  startedAt: ts('started_at').notNull(),
  seconds: integer('seconds').notNull(),
  startedBy: uuid('started_by').references(() => users.id),
});

/** A share-trip link the client sends to family: a random token that shows one trip, live. */
export const shareLinks = pgTable(
  'share_links',
  {
    token: text('token').primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
    revokedAt: ts('revoked_at'),
  },
  (t) => [index('share_links_job_idx').on(t.jobId)],
);

/** An SOS from crew (or an emergency from a client): raised, acknowledged by ops with a backup team, resolved. */
export const sosAlerts = pgTable(
  'sos_alerts',
  {
    id: id(),
    /** The job it happened on; crew may raise an SOS without one. */
    jobId: uuid('job_id').references(() => jobs.id, { onDelete: 'set null' }),
    raisedBy: uuid('raised_by')
      .notNull()
      .references(() => users.id),
    raisedRole: roleEnum('raised_role').notNull(),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    raisedAt: ts('raised_at').notNull().defaultNow(),
    acknowledgedBy: uuid('acknowledged_by').references(() => users.id),
    acknowledgedAt: ts('acknowledged_at'),
    /** The backup team ops sent: nearest free crew with their ETA in minutes. */
    backup: jsonb('backup').$type<{ id: string; name: string; etaMinutes: number }[]>(),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolvedAt: ts('resolved_at'),
    /** Cancelled by the person who raised it, before ops acknowledged (a mistaken press). */
    cancelledAt: ts('cancelled_at'),
  },
  (t) => [index('sos_alerts_open_idx').on(t.resolvedAt, t.cancelledAt)],
);

/**
 * Notices for the apps (job assigned, crew on the way, SOS acknowledged, backup
 * needed). The apps poll for them and show a banner; real push can be added on top.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    /** Where tapping the notice goes. */
    jobCode: text('job_code'),
    createdAt: createdAt(),
    readAt: ts('read_at'),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.readAt)],
);

/** What crew recorded when giving the car back: odometer, fuel, any new marks, when the keys were handed over. */
export const carReturns = pgTable('car_returns', {
  jobId: uuid('job_id')
    .primaryKey()
    .references(() => jobs.id, { onDelete: 'cascade' }),
  odometerKm: integer('odometer_km').notNull(),
  fuel: fuelLevelEnum('fuel').notNull(),
  /** Null means no new marks. */
  newMarks: text('new_marks'),
  keysHandedAt: ts('keys_handed_at').notNull(),
  confirmedBy: uuid('confirmed_by').references(() => users.id),
});

/** The four photos of the car at return. Files are in private storage. */
export const returnPhotos = pgTable(
  'return_photos',
  {
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    slot: returnSlotEnum('slot').notNull(),
    storagePath: text('storage_path').notNull(),
    contentType: text('content_type').notNull(),
    bytes: integer('bytes').notNull(),
    takenAt: ts('taken_at').notNull(),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    uploadedBy: uuid('uploaded_by').references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.slot] })],
);

/** Parking and tolls crew paid during a job, passed on to the client at cost. */
export const jobExpenses = pgTable(
  'job_expenses',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    kind: expenseKindEnum('kind').notNull(),
    /** In sen. */
    amount: integer('amount').notNull(),
    receiptPath: text('receipt_path'),
    receiptType: text('receipt_type'),
    addedBy: uuid('added_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index('job_expenses_job_idx').on(t.jobId)],
);

/** Numbers for invoices (INV-1230-021). */
export const invoiceSeq = pgSequence('invoice_seq', { startWith: 1 });

/** One invoice per finished job (repeat plans are billed as a plan). Lines are frozen when issued. */
export const invoices = pgTable('invoices', {
  id: id(),
  number: text('number').notNull().unique(),
  jobId: uuid('job_id')
    .notNull()
    .unique()
    .references(() => jobs.id, { onDelete: 'cascade' }),
  clientUserId: uuid('client_user_id')
    .notNull()
    .references(() => users.id),
  lines: jsonb('lines')
    .$type<{ kind: string; label: string; quantity: number; unitPrice: number; amount: number }[]>()
    .notNull(),
  /** In sen. */
  total: integer('total').notNull(),
  status: invoiceStatusEnum('status').notNull().default('unpaid'),
  issuedAt: ts('issued_at').notNull().defaultNow(),
  paidAt: ts('paid_at'),
});

/** A payment against an invoice. In the demo FPX is mocked: no money moves. */
export const payments = pgTable('payments', {
  id: id(),
  invoiceId: uuid('invoice_id')
    .notNull()
    .references(() => invoices.id, { onDelete: 'cascade' }),
  method: text('method').notNull(),
  bank: text('bank').notNull(),
  reference: text('reference').notNull(),
  /** In sen. */
  amount: integer('amount').notNull(),
  createdAt: createdAt(),
});

/** The client's rating of a finished trip. Internal only: never shown on crew profiles. */
export const tripRatings = pgTable('trip_ratings', {
  jobId: uuid('job_id')
    .primaryKey()
    .references(() => jobs.id, { onDelete: 'cascade' }),
  clientUserId: uuid('client_user_id')
    .notNull()
    .references(() => users.id),
  stars: integer('stars').notNull(),
  comment: text('comment'),
  createdAt: createdAt(),
});

export const jobTags = pgTable(
  'job_tags',
  {
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    tag: text('tag').notNull(),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.tag] })],
);

export const preferredCrew = pgTable(
  'preferred_crew',
  {
    clientUserId: uuid('client_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    crewUserId: uuid('crew_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.clientUserId, t.crewUserId] })],
);

/** Ops-editable settings such as rates. Values are JSON. */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/**
 * Every view of an address, invoice download, export, reveal and blocked
 * attempt. Append-only: the API never updates or deletes rows here.
 */
export const accessLog = pgTable(
  'access_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    at: ts('at').notNull().defaultNow(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Name at the time of the event, kept even if the user is removed. */
    actorLabel: text('actor_label').notNull(),
    action: accessActionEnum('action').notNull(),
    outcome: accessOutcomeEnum('outcome').notNull().default('allowed'),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    /** Human-readable line for the dashboard, e.g. "Blocked: Daniel T. tried to open J-0501". */
    summary: text('summary').notNull(),
    ip: text('ip'),
  },
  (t) => [index('access_log_at_idx').on(t.at)],
);
