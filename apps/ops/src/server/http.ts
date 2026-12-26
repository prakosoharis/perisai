import 'server-only';
import type { ApiErrorBody } from '@perisai/shared';

export function json<T>(body: T, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function apiError(status: number, code: string, message: string): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return json(body, status);
}

export const unauthorized = () => apiError(401, 'unauthorized', 'Sign in first.');
export const notFound = (what = 'Not found.') => apiError(404, 'not_found', what);

export function clientIp(req: Request): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip');
}
