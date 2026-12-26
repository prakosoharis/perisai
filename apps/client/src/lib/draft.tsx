import { areas } from '@perisai/config';
import { estimateBooking, validateBooking, type BookingIssue, type Estimate } from '@perisai/rules';
import {
  addDays,
  bookingRequestSchema,
  klDateString,
  type BookingModeKey,
  type BookingOptions,
  type BookingRequestInput,
  type BookingSummary,
  type RiderKey,
  type ServiceKey,
} from '@perisai/shared';
import { useAuth, useLive } from '@perisai/ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { uuid } from './uuid';

export interface PlaceDraft {
  placeId?: string;
  label?: string;
  address: string;
  /** Area key, see `areas` in @perisai/config. */
  area: string;
}

/** What the client has chosen on the Book screen so far. */
export interface Draft {
  requestId: string;
  service: ServiceKey;
  mode: BookingModeKey;
  rider: RiderKey;
  passenger: { name: string; phone: string };
  children: { name: string; school: string }[];
  femaleOfficer: boolean;
  hourly: { date: string; start: string; end: string };
  single: { date: string; pickup: string };
  repeat: {
    from: string;
    weeks: number;
    weekdays: number[];
    slots: { start: string; end: string }[];
  };
  pickup: PlaceDraft | null;
  stops: PlaceDraft[];
  dropoff: PlaceDraft | null;
  note: string;
}

function freshDraft(now = new Date()): Draft {
  const tomorrow = addDays(klDateString(now), 1);
  return {
    requestId: uuid(),
    service: 'private_driver',
    mode: 'hourly',
    rider: 'me',
    passenger: { name: '', phone: '' },
    children: [{ name: '', school: '' }],
    femaleOfficer: false,
    hourly: { date: tomorrow, start: '10:00', end: '15:00' },
    single: { date: tomorrow, pickup: '10:30' },
    repeat: {
      from: tomorrow,
      weeks: 4,
      weekdays: [1, 2, 3, 4, 5],
      slots: [
        { start: '06:45', end: '07:45' },
        { start: '13:30', end: '14:30' },
      ],
    },
    pickup: null,
    stops: [],
    dropoff: null,
    note: '',
  };
}

const AREA_KEYS = areas.map((a) => a.key);

/** The request the API expects, built from the draft. */
export function toRequest(d: Draft): BookingRequestInput {
  const schedule: BookingRequestInput['schedule'] =
    d.mode === 'hourly'
      ? { kind: 'hourly', ...d.hourly }
      : d.mode === 'single_trip'
        ? { kind: 'single_trip', ...d.single }
        : {
            kind: 'repeat',
            from: d.repeat.from,
            to: addDays(d.repeat.from, d.repeat.weeks * 7 - 1),
            weekdays: [...d.repeat.weekdays].sort(),
            slots: d.repeat.slots,
          };
  const place = (p: PlaceDraft) => ({
    placeId: p.placeId,
    label: p.label,
    address: p.address,
    area: p.area,
  });
  return {
    requestId: d.requestId,
    service: d.service,
    rider: d.rider,
    passenger: d.rider === 'someone_else' ? d.passenger : undefined,
    children: d.rider === 'children' ? d.children : [],
    femaleOfficer: d.rider === 'children' && d.femaleOfficer,
    schedule,
    route: {
      pickup: d.pickup ? place(d.pickup) : { address: '', area: '' },
      stops: d.stops.map(place),
      dropoff: d.mode !== 'hourly' && d.dropoff ? place(d.dropoff) : undefined,
    },
    note: d.note.trim() || undefined,
  };
}

/** Maps a schema error path to the booking rule it breaks, so the app shows one clear message. */
function issueForPath(path: PropertyKey[]): BookingIssue {
  const [head, second] = path;
  if (head === 'passenger') return { field: 'passenger', code: 'passenger_required' };
  if (head === 'children') return { field: 'children', code: 'children_required' };
  if (head === 'route')
    return { field: 'route', code: second === 'dropoff' ? 'dropoff_required' : 'unknown_area' };
  return { field: 'schedule', code: 'end_before_start' };
}

/** The same checks the server makes, run on the phone for instant feedback. */
export function checkDraft(d: Draft, now = new Date()): BookingIssue[] {
  const parsed = bookingRequestSchema.safeParse(toRequest(d));
  if (!parsed.success) {
    const seen = new Set<string>();
    return parsed.error.issues
      .map((i) => issueForPath(i.path))
      .filter((i) => (seen.has(i.code) ? false : (seen.add(i.code), true)));
  }
  return validateBooking(parsed.data, now, AREA_KEYS);
}

interface DraftState {
  draft: Draft;
  update: (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => void;
  options: BookingOptions | null;
  optionsError: Error | null;
  estimate: Estimate | null;
  /** The booking just made, for the "Request received" screen. */
  lastBooking: BookingSummary | null;
  submit: () => Promise<{ ok: true } | { ok: false; issues: BookingIssue[]; network?: boolean }>;
}

const DraftContext = createContext<DraftState | null>(null);

export function DraftProvider({ children }: { children: ReactNode }) {
  const { api } = useAuth();
  const [draft, setDraft] = useState<Draft>(() => freshDraft());
  const [lastBooking, setLastBooking] = useState<BookingSummary | null>(null);
  const { data: options, error: optionsError } = useLive(() => api.bookingOptions(), 60_000);

  const update = useCallback<DraftState['update']>((patch) => {
    setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  }, []);

  // Start from the client's first saved place (usually Home).
  useEffect(() => {
    const home = options?.places[0];
    if (home)
      setDraft((d) =>
        d.pickup
          ? d
          : {
              ...d,
              pickup: {
                placeId: home.id,
                label: home.label,
                address: home.address,
                area: home.area,
              },
            },
      );
  }, [options]);

  const estimate = useMemo(() => {
    if (!options) return null;
    const req = bookingRequestSchema.shape.schedule.safeParse(toRequest(draft).schedule);
    return req.success ? estimateBooking(draft.service, req.data, options.rates) : null;
  }, [draft, options]);

  const submit = useCallback<DraftState['submit']>(async () => {
    const issues = checkDraft(draft);
    if (issues.length > 0) return { ok: false, issues };
    try {
      const { booking } = await api.createBooking(toRequest(draft));
      setLastBooking(booking);
      // Keep the places and choices for the next booking; a new request id makes it a new booking.
      setDraft((d) => ({ ...d, requestId: uuid(), note: '' }));
      return { ok: true };
    } catch (e) {
      const err = e as { status?: number; issues?: { field: string; code: string }[] };
      if (err.status === 422 && err.issues?.length) {
        return {
          ok: false,
          issues: err.issues.map((i) => ({ field: 'schedule', code: i.code }) as BookingIssue),
        };
      }
      return { ok: false, issues: [], network: true };
    }
  }, [api, draft]);

  const value = useMemo(
    () => ({ draft, update, options, optionsError, estimate, lastBooking, submit }),
    [draft, update, options, optionsError, estimate, lastBooking, submit],
  );
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftState {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error('useDraft must be used inside DraftProvider');
  return ctx;
}
