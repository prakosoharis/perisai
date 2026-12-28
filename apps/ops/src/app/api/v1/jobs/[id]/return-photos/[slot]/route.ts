import { viewerFromRequest } from '@/server/auth';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';
import { readJobFile, uploadReturnPhoto } from '@/server/trip';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string; slot: string }> };

/** A car return photo, for the job's crew, its client and ops. */
export async function GET(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id, slot } = await ctx.params;
  const result = await readJobFile(db, viewer, id, { returnSlot: slot }, clientIp(req));
  if (!result.ok) return apiError(result.status, result.code, result.message);
  if ('redirect' in result) return new Response(null, { status: 302, headers: { Location: result.redirect } });
  return new Response(result.file.body as BodyInit, {
    headers: { 'Content-Type': result.file.contentType, 'Cache-Control': 'private, max-age=86400' },
  });
}

/** Uploads one return photo (multipart: photo, optional takenAt, lat, lng). */
export async function PUT(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id, slot } = await ctx.params;
  const form = await req.formData().catch(() => null);
  const file = form?.get('photo');
  if (!form || !(file instanceof Blob)) return apiError(400, 'invalid_request', 'Send the photo as "photo".');
  const num = (name: string) => (form.get(name) !== null && Number.isFinite(Number(form.get(name))) ? Number(form.get(name)) : undefined);
  const takenAtRaw = form.get('takenAt');
  const result = await uploadReturnPhoto(
    db,
    viewer,
    id,
    {
      slot,
      bytes: new Uint8Array(await file.arrayBuffer()),
      takenAt: typeof takenAtRaw === 'string' && !Number.isNaN(Date.parse(takenAtRaw)) ? new Date(takenAtRaw) : undefined,
      lat: num('lat'),
      lng: num('lng'),
    },
    clientIp(req),
  );
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ ok: true });
}
