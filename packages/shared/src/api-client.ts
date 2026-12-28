import type { BookingRequestInput, LoginRequest } from './schemas';
import type { CrewAction, FuelLevel, HandoverSlot } from './types';
import type {
  ApiErrorBody,
  BookingIssueBody,
  BookingOptions,
  BookingSummary,
  JobView,
  LiveTrip,
  SessionUser,
  SharedTrip,
  AppNotification,
  SosStatus,
  TripSummary,
  ExpenseView,
  PastTrip,
  ReturnSlot,
} from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    /** For a refused booking: which rules it broke. */
    public readonly issues: { field: string; code: string }[] = [],
  ) {
    super(message);
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns the current bearer token, if signed in. */
  getToken?: () => string | null | Promise<string | null>;
  fetchImpl?: typeof fetch;
}

/** Typed client for the Perisai API, used by both mobile apps. */
export function createApiClient({ baseUrl, getToken, fetchImpl = fetch }: ApiClientOptions) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = getToken ? await getToken() : null;
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    // FormData sets its own multipart Content-Type with the boundary.
    if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const res = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/api/v1${path}`, { ...init, headers });
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      const err = (body as ApiErrorBody | null)?.error;
      const issues = (body as BookingIssueBody | null)?.issues ?? [];
      throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? res.statusText, issues);
    }
    return body as T;
  }

  return {
    health: () => request<{ ok: true; time: string }>('/health'),
    login: (input: LoginRequest) =>
      request<{ token: string; expiresAt: string; user: SessionUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),
    me: () => request<{ user: SessionUser }>('/me'),
    jobs: () => request<{ jobs: JobView[] }>('/jobs'),
    job: (id: string) => request<{ job: JobView }>(`/jobs/${encodeURIComponent(id)}`),
    bookingOptions: () => request<BookingOptions>('/booking-options'),
    bookings: () => request<{ bookings: BookingSummary[]; past: PastTrip[] }>('/bookings'),
    createBooking: (input: BookingRequestInput) =>
      request<{ booking: BookingSummary }>('/bookings', { method: 'POST', body: JSON.stringify(input) }),
    crewAction: (code: string, action: CrewAction, coords?: { lat: number; lng: number }) =>
      request<{ job: JobView }>(`/jobs/${encodeURIComponent(code)}/progress`, {
        method: 'POST',
        body: JSON.stringify({ action, ...coords }),
      }),
    /**
     * Uploads one handover photo. In React Native `file` is `{ uri, name, type }`;
     * in a browser or Node it is a Blob.
     */
    uploadHandoverPhoto: (
      code: string,
      slot: HandoverSlot,
      file: Blob | { uri: string; name: string; type: string },
      meta: { takenAt: string; lat?: number; lng?: number },
    ) => {
      const form = new FormData();
      form.append('photo', file as Blob);
      form.append('takenAt', meta.takenAt);
      if (meta.lat !== undefined && meta.lng !== undefined) {
        form.append('lat', String(meta.lat));
        form.append('lng', String(meta.lng));
      }
      return request<{ ok: true }>(`/jobs/${encodeURIComponent(code)}/photos/${slot}`, { method: 'PUT', body: form });
    },
    confirmHandover: (code: string, input: { odometerKm: number; fuel: FuelLevel; marks?: string }) =>
      request<{ job: JobView }>(`/jobs/${encodeURIComponent(code)}/handover`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    liveTrip: (code: string) => request<{ trip: LiveTrip }>(`/jobs/${encodeURIComponent(code)}/live`),
    shareTrip: (code: string) =>
      request<{ path: string; url: string }>(`/jobs/${encodeURIComponent(code)}/share`, { method: 'POST' }),
    sharedTrip: (token: string) => request<{ trip: SharedTrip }>(`/share/${encodeURIComponent(token)}`),
    reportPosition: (p: { lat: number; lng: number; heading?: number | null; speed?: number | null; accuracy?: number | null; at?: string }) =>
      request<{ tracking: boolean; job: string | null }>('/me/location', { method: 'POST', body: JSON.stringify(p) }),
    raiseSos: (input: { job?: string; lat?: number; lng?: number }) =>
      request<{ sos: SosStatus }>('/sos', { method: 'POST', body: JSON.stringify(input) }),
    mySos: () => request<{ sos: SosStatus | null }>('/sos/mine'),
    cancelSos: (id: string) => request<{ sos: SosStatus }>(`/sos/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    notifications: () => request<{ notifications: AppNotification[] }>('/me/notifications'),
    markNotificationsRead: (ids: number[]) =>
      request<{ ok: true }>('/me/notifications', { method: 'POST', body: JSON.stringify({ ids }) }),
    tripSummary: (code: string) => request<{ summary: TripSummary }>(`/jobs/${encodeURIComponent(code)}/summary`),
    expenses: (code: string) => request<{ expenses: ExpenseView[] }>(`/jobs/${encodeURIComponent(code)}/expenses`),
    /** Adds parking or a toll; `receipt` as for handover photos. Amount in sen. */
    addExpense: (
      code: string,
      input: { kind: 'parking' | 'toll'; amount: number },
      receipt?: Blob | { uri: string; name: string; type: string },
    ) => {
      const form = new FormData();
      form.append('kind', input.kind);
      form.append('amount', String(input.amount));
      if (receipt) form.append('receipt', receipt as Blob);
      return request<{ expenses: ExpenseView[] }>(`/jobs/${encodeURIComponent(code)}/expenses`, { method: 'POST', body: form });
    },
    uploadReturnPhoto: (
      code: string,
      slot: ReturnSlot,
      file: Blob | { uri: string; name: string; type: string },
      meta: { takenAt: string; lat?: number; lng?: number },
    ) => {
      const form = new FormData();
      form.append('photo', file as Blob);
      form.append('takenAt', meta.takenAt);
      if (meta.lat !== undefined && meta.lng !== undefined) {
        form.append('lat', String(meta.lat));
        form.append('lng', String(meta.lng));
      }
      return request<{ ok: true }>(`/jobs/${encodeURIComponent(code)}/return-photos/${slot}`, { method: 'PUT', body: form });
    },
    confirmReturn: (code: string, input: { odometerKm: number; fuel: FuelLevel; newMarks?: string }) =>
      request<{ job: JobView }>(`/jobs/${encodeURIComponent(code)}/return`, { method: 'POST', body: JSON.stringify(input) }),
    rateTrip: (code: string, input: { stars: number; comment?: string }) =>
      request<{ ok: true }>(`/jobs/${encodeURIComponent(code)}/rating`, { method: 'POST', body: JSON.stringify(input) }),
    setPreferred: (code: string, on: boolean) =>
      request<{ preferred: boolean }>(`/jobs/${encodeURIComponent(code)}/preferred`, { method: 'POST', body: JSON.stringify({ on }) }),
    invoicePdfLink: (id: string) => request<{ url: string }>(`/invoices/${encodeURIComponent(id)}/pdf-link`, { method: 'POST' }),
    payInvoice: (id: string, bank: string) =>
      request<{ invoice: { status: 'paid'; reference: string; paidAt: string } }>(`/invoices/${encodeURIComponent(id)}/pay`, {
        method: 'POST',
        body: JSON.stringify({ bank }),
      }),
    setDuty: (onDuty: boolean) =>
      request<{ user: SessionUser }>('/me/duty', { method: 'POST', body: JSON.stringify({ onDuty }) }),
    /** Absolute URL for an API path such as a handover photo's `path`. */
    url: (path: string) => `${baseUrl.replace(/\/$/, '')}${path}`,
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
