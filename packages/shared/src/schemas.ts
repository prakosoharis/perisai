import { z } from 'zod';

export const loginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
  /** Which app is signing in. A crew account cannot sign in to the client app, and so on. */
  app: z.enum(['client', 'crew', 'ops']),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** One place on a route. A saved place is sent with its id; a typed address names its area. */
export const placeInputSchema = z.object({
  placeId: z.string().uuid().optional(),
  label: z.string().trim().max(60).optional(),
  address: z.string().trim().min(3).max(200),
  /** Area key from @perisai/config `areas`. */
  area: z.string().trim().min(1).max(60),
});

/**
 * When the client needs us. The kind is the booking mode. Dates and times are
 * Kuala Lumpur wall-clock values.
 */
export const scheduleSchema = z.discriminatedUnion('kind', [
  /** A block of time; an end at or before the start means the next day (e.g. 18:00 to 01:00). */
  z.object({ kind: z.literal('hourly'), date: isoDate, start: hhmm, end: hhmm }),
  z.object({ kind: z.literal('single_trip'), date: isoDate, pickup: hhmm }),
  /** Every chosen weekday (1 = Monday) between `from` and `to`, once per slot. */
  z.object({
    kind: z.literal('repeat'),
    from: isoDate,
    to: isoDate,
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    slots: z
      .array(z.object({ start: hhmm, end: hhmm }))
      .min(1)
      .max(2),
  }),
]);

export const bookingRequestSchema = z.object({
  /** Random id from the app, so a double tap cannot create two bookings. */
  requestId: z.string().uuid(),
  service: z.enum(['private_driver', 'secure_escort', 'close_protection']),
  rider: z.enum(['me', 'someone_else', 'children']),
  passenger: z
    .object({
      name: z.string().trim().min(2).max(80),
      phone: z
        .string()
        .trim()
        .regex(/^\+?[\d\s-]{6,20}$/, 'Enter a phone number'),
    })
    .optional(),
  children: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        school: z.string().trim().min(2).max(100),
      }),
    )
    .max(6)
    .default([]),
  femaleOfficer: z.boolean().default(false),
  schedule: scheduleSchema,
  route: z.object({
    pickup: placeInputSchema,
    stops: z.array(placeInputSchema).max(5).default([]),
    dropoff: placeInputSchema.optional(),
  }),
  note: z.string().trim().max(500).optional(),
});

export type PlaceInput = z.infer<typeof placeInputSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type BookingRequest = z.infer<typeof bookingRequestSchema>;
/** What the app sends (defaults not yet applied). */
export type BookingRequestInput = z.input<typeof bookingRequestSchema>;

/** Ops puts a crew member on a job, or takes them off. */
export const assignRequestSchema = z.object({ crewId: z.string().uuid() });

/** A crew member moves their job on: on the way, arrived, checked in, complete. */
export const crewActionSchema = z.object({
  action: z.enum(['on_the_way', 'arrived', 'check_in', 'complete']),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

/** Finishes the car handover once all six photos are in. */
export const handoverConfirmSchema = z.object({
  odometerKm: z.number().int().min(0).max(2_000_000),
  fuel: z.enum(['empty', 'quarter', 'half', 'three_quarters', 'full']),
  marks: z.string().trim().max(500).optional(),
});

/** Crew go on or off duty from the app header. */
export const dutySchema = z.object({ onDuty: z.boolean() });

/** A crew phone reports its position. */
export const positionReportSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().min(0).max(360).nullish(),
  speed: z.number().min(0).max(100).nullish(),
  accuracy: z.number().min(0).max(100_000).nullish(),
  at: z.string().datetime().optional(),
});

/** Raise an SOS (crew) or emergency (client). Crew may leave out the job. */
export const raiseSosSchema = z.object({
  job: z.string().regex(/^J-\d{4,}$/).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const markReadSchema = z.object({ ids: z.array(z.number().int().positive()).max(100) });

/** Crew finish a job with the client's car: odometer, fuel and any new marks (after the four return photos). */
export const carReturnSchema = z.object({
  odometerKm: z.number().int().min(0).max(2_000_000),
  fuel: z.enum(['empty', 'quarter', 'half', 'three_quarters', 'full']),
  newMarks: z.string().trim().max(500).optional(),
});

export const ratingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export const preferredSchema = z.object({ on: z.boolean() });

/** The banks offered in the mocked FPX flow (no credentials are ever asked for). */
export const FPX_BANKS = ['Maybank2u', 'CIMB Clicks', 'Public Bank', 'RHB Now', 'Hong Leong Connect', 'AmOnline', 'Bank Islam'] as const;
export const payInvoiceSchema = z.object({ bank: z.enum(FPX_BANKS) });
