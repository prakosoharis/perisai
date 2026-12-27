import { viewerFromRequest } from '@/server/auth';
import { readHandoverPhoto, uploadHandoverPhoto } from '@/server/crew-actions';
import { getDb } from '@/server/db';
import { apiError, clientIp, json, unauthorized } from '@/server/http';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string; slot: string }> };

/** A car handover photo, for the assigned crew, the booking client and ops only. */
export async function GET(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id, slot } = await ctx.params;
  const result = await readHandoverPhoto(db, viewer, id, slot, { ip: clientIp(req) });
  if (!result.ok) return apiError(result.status, result.code, result.message);
  // A relative Location, so it also works through the web preview's /api forwarding.
  if ('redirect' in result) return new Response(null, { status: 302, headers: { Location: result.redirect } });
  return new Response(result.file.body as BodyInit, {
    headers: {
      'Content-Type': result.file.contentType,
      // The URL changes when a photo is retaken, so a private cache is safe.
      'Cache-Control': 'private, max-age=86400',
    },
  });
}

/**
 * Uploads one handover photo as multipart form data: `photo` (JPEG or PNG),
 * optional `takenAt` (ISO time), `lat` and `lng`. A retake replaces the photo.
 */
export async function PUT(req: Request, ctx: Ctx) {
  const db = getDb();
  const viewer = await viewerFromRequest(db, req);
  if (!viewer) return unauthorized();
  const { id, slot } = await ctx.params;
  const form = await req.formData().catch(() => null);
  const file = form?.get('photo');
  if (!form || !(file instanceof Blob))
    return apiError(400, 'invalid_request', 'Send the photo as "photo".');
  const num = (name: string) => {
    const v = Number(form.get(name));
    return form.get(name) !== null && Number.isFinite(v) ? v : undefined;
  };
  const takenAtRaw = form.get('takenAt');
  const takenAt =
    typeof takenAtRaw === 'string' && !Number.isNaN(Date.parse(takenAtRaw))
      ? new Date(takenAtRaw)
      : undefined;
  const result = await uploadHandoverPhoto(
    db,
    viewer,
    id,
    {
      slot,
      bytes: new Uint8Array(await file.arrayBuffer()),
      takenAt,
      lat: num('lat'),
      lng: num('lng'),
    },
    { ip: clientIp(req) },
  );
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ ok: true });
}
