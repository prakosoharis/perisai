import type {
  BookingModeKey,
  CrewOnJob,
  FuelLevel,
  HandoverSlot,
  ReturnSlot,
  JobEventType,
  JobStatus,
  RiderKey,
  Role,
  ServiceKey,
} from '@perisai/shared';

/** Who is asking. Built on the server from the session, never from the request body. */
export interface Viewer {
  userId: string;
  role: Role;
  displayName: string;
}

export interface StopRecord {
  seq: number;
  label: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
}

/** The full job as stored. Only the server sees this; viewers get a `JobView`. */
export interface JobRecord {
  id: string;
  code: string;
  service: ServiceKey;
  mode: BookingModeKey;
  rider: RiderKey;
  status: JobStatus;
  startsAt: Date;
  endsAt: Date;
  clientUserId: string;
  /** Name shown in the product, e.g. "Sofia A." or "Tan Holdings". */
  clientName: string;
  /** Full legal name. Only shown to ops on an explicit, logged reveal. */
  clientFullName: string;
  clientPhone: string | null;
  /** When set (e.g. "VIP-07"), the client's name is hidden behind this code. */
  clientAlias: string | null;
  passengerName: string | null;
  passengerPhone: string | null;
  children: { name: string; school: string }[];
  pickupArea: string;
  stops: StopRecord[];
  dressCode: string | null;
  vehicle: string | null;
  note: string | null;
  price: number;
  tags: string[];
  crew: (CrewOnJob & { pay: number })[];
  events: { type: JobEventType; at: Date; by: string | null }[];
  /** Null when the job has no car handover. */
  handover: {
    photos: { slot: HandoverSlot; takenAt: Date }[];
    odometerKm: number | null;
    fuel: FuelLevel | null;
    marks: string | null;
    confirmedAt: Date | null;
    /** The four photos taken when the car is given back. */
    returnPhotos: { slot: ReturnSlot; takenAt: Date }[];
  } | null;
}
