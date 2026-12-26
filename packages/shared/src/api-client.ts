import type { BookingRequestInput, LoginRequest } from './schemas';
import type { ApiErrorBody, BookingIssueBody, BookingOptions, BookingSummary, JobView, SessionUser } from './types';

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
    if (init.body) headers.set('Content-Type', 'application/json');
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
    bookings: () => request<{ bookings: BookingSummary[] }>('/bookings'),
    createBooking: (input: BookingRequestInput) =>
      request<{ booking: BookingSummary }>('/bookings', { method: 'POST', body: JSON.stringify(input) }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
