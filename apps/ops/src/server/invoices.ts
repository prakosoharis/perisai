import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { brand } from '@perisai/config';
import { schema, type Db } from '@perisai/db';
import { computeInvoice, labelInvoiceLines, type JobRecord, type Viewer } from '@perisai/rules';
import { formatDay, formatMoney, formatTime, klDate, t, type InvoiceView } from '@perisai/shared';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { logAccess } from './access-log';
import { readRates } from './bookings';
import { env } from './env';
import { notify } from './notify';

const { invoices, jobExpenses, payments, users, jobs, jobCrew } = schema;
/** A PDF link works for this long. */
const LINK_MINUTES = 5;

export function invoiceView(row: typeof invoices.$inferSelect): InvoiceView {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    total: row.total,
    issuedAt: row.issuedAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    lines: row.lines.map(({ label, amount }) => ({ label, amount })),
  };
}

/**
 * Issues the invoice when a job is completed (once per job): booked hours or
 * trip, overtime, and the parking and tolls crew paid. The client is told.
 */
export async function issueInvoice(db: Db, job: JobRecord, completedAt: Date): Promise<InvoiceView | null> {
  const [existing] = await db.select().from(invoices).where(eq(invoices.jobId, job.id)).limit(1);
  if (existing) return invoiceView(existing);
  const expenses = await db.select().from(jobExpenses).where(eq(jobExpenses.jobId, job.id));
  const computed = computeInvoice({
    service: job.service,
    mode: job.mode,
    rates: await readRates(db),
    bookedStart: job.startsAt,
    bookedEnd: job.endsAt,
    completedAt,
    expenses: expenses.map((e) => ({ kind: e.kind, amount: e.amount, hasReceipt: !!e.receiptPath })),
  });
  if (!computed) return null;
  const result: unknown = await db.execute(sql`SELECT nextval('invoice_seq')::int AS n`);
  const n = (result as { rows: { n: number }[] }).rows[0]!.n;
  const { month, day } = klDate(job.startsAt);
  const [row] = await db
    .insert(invoices)
    .values({
      number: `INV-${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}-${String(n).padStart(3, '0')}`,
      jobId: job.id,
      clientUserId: job.clientUserId,
      lines: labelInvoiceLines(computed.lines, job.service),
      total: computed.total,
      issuedAt: completedAt,
    })
    .onConflictDoNothing()
    .returning();
  if (!row) return null;
  await notify(db, [job.clientUserId], {
    kind: 'trip_complete',
    title: t('notices.tripCompleteTitle'),
    body: t('notices.tripCompleteBody', { number: row.number, total: formatMoney(row.total) }),
    jobCode: job.code,
  });
  return invoiceView(row);
}

type InvoiceAccess =
  | { ok: true; invoice: typeof invoices.$inferSelect }
  | { ok: false; status: 403 | 404; code: string; message: string };

/** The invoice if this viewer may see it: the client it was issued to, or ops. */
async function invoiceFor(db: Db, viewer: Viewer, id: string): Promise<InvoiceAccess> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, status: 404, code: 'not_found', message: 'No such invoice.' };
  const [row] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!row) return { ok: false, status: 404, code: 'not_found', message: 'No such invoice.' };
  if (viewer.role !== 'ops' && row.clientUserId !== viewer.userId) {
    await logAccess(db, {
      viewer,
      action: 'blocked',
      outcome: 'blocked',
      entityType: 'invoice',
      entityId: row.number,
      summary: `Blocked: ${viewer.displayName} tried to open invoice ${row.number}, not theirs`,
    });
    return { ok: false, status: 403, code: 'forbidden', message: 'This invoice is not yours.' };
  }
  return { ok: true, invoice: row };
}

function sign(payload: string): string {
  return createHmac('sha256', env.authSecret).update(`invoice-pdf:${payload}`).digest('base64url');
}

/**
 * A short-lived link to the PDF, so the apps can open it in the phone's
 * browser without sending the session token. It names the viewer, so the
 * download is logged against them.
 */
export async function invoicePdfLink(db: Db, viewer: Viewer, id: string, origin: string, now = new Date()) {
  const access = await invoiceFor(db, viewer, id);
  if (!access.ok) return access;
  const exp = Math.floor(now.getTime() / 1000) + LINK_MINUTES * 60;
  const payload = `${id}.${viewer.userId}.${exp}`;
  const q = new URLSearchParams({ u: viewer.userId, exp: String(exp), sig: sign(payload) });
  return { ok: true as const, url: `${origin}/api/v1/invoices/${id}/pdf?${q}` };
}

/** Checks a PDF link; returns the user it was issued to. */
export async function viewerFromPdfLink(
  db: Db,
  id: string,
  q: URLSearchParams,
  now = new Date(),
): Promise<Viewer | null> {
  const u = q.get('u') ?? '';
  const exp = Number(q.get('exp'));
  const sig = q.get('sig') ?? '';
  if (!Number.isFinite(exp) || exp * 1000 < now.getTime()) return null;
  const expected = Buffer.from(sign(`${id}.${u}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const [user] = await db
    .select({ id: users.id, role: users.role, displayName: users.displayName })
    .from(users)
    .where(eq(users.id, u))
    .limit(1);
  return user ? { userId: user.id, role: user.role, displayName: user.displayName } : null;
}

/** The invoice as a PDF, for its client or ops. Every download is written to the access log. */
export async function invoicePdf(
  db: Db,
  viewer: Viewer,
  id: string,
  ip?: string | null,
): Promise<{ ok: true; pdf: Uint8Array; filename: string } | Exclude<InvoiceAccess, { ok: true }>> {
  const access = await invoiceFor(db, viewer, id);
  if (!access.ok) return access;
  const inv = access.invoice;
  const [info] = await db
    .select({ code: jobs.code, startsAt: jobs.startsAt, endsAt: jobs.endsAt, client: users.fullName })
    .from(jobs)
    .innerJoin(users, eq(users.id, inv.clientUserId))
    .where(eq(jobs.id, inv.jobId))
    .limit(1);
  await logAccess(db, {
    viewer,
    action: 'invoice_download',
    entityType: 'invoice',
    entityId: inv.number,
    summary: `${viewer.displayName} downloaded invoice ${inv.number}`,
    ip,
  });
  return { ok: true, pdf: await renderPdf(inv, info!), filename: `${inv.number}.pdf` };
}

async function renderPdf(
  inv: typeof invoices.$inferSelect,
  info: { code: string; startsAt: Date; endsAt: Date; client: string },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${brand.companyName} invoice ${inv.number}`);
  const page = doc.addPage([595, 842]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.055, 0.086, 0.125);
  const brass = rgb(0.82, 0.65, 0.34);
  const muted = rgb(0.36, 0.4, 0.45);
  const text = (s: string, x: number, y: number, size = 10, f = font, color = navy) =>
    page.drawText(s, { x, y, size, font: f, color });
  const right = (s: string, x: number, y: number, size = 10, f = font, color = navy) =>
    text(s, x - f.widthOfTextAtSize(s, size), y, size, f, color);

  page.drawRectangle({ x: 0, y: 762, width: 595, height: 80, color: navy });
  text(brand.wordmark, 48, 795, 22, bold, rgb(0.95, 0.94, 0.91));
  right('INVOICE', 547, 800, 14, bold, brass);
  right(inv.number, 547, 782, 11, font, rgb(0.95, 0.94, 0.91));

  text('Billed to', 48, 720, 9, font, muted);
  text(info.client, 48, 704, 12, bold);
  text('Issued', 330, 720, 9, font, muted);
  text(`${formatDay(inv.issuedAt)} ${formatTime(inv.issuedAt)}`, 330, 704, 11);
  text('Trip', 330, 684, 9, font, muted);
  text(`${info.code}, ${formatDay(info.startsAt)}, ${formatTime(info.startsAt)} to ${formatTime(info.endsAt)}`, 330, 668, 11);

  let y = 620;
  page.drawLine({ start: { x: 48, y: y + 14 }, end: { x: 547, y: y + 14 }, thickness: 1, color: rgb(0.89, 0.87, 0.84) });
  text('Description', 48, y, 9, bold, muted);
  right('Amount', 547, y, 9, bold, muted);
  y -= 24;
  for (const line of inv.lines) {
    text(line.label, 48, y, 11);
    right(formatMoney(line.amount), 547, y, 11);
    y -= 22;
  }
  page.drawLine({ start: { x: 48, y: y + 8 }, end: { x: 547, y: y + 8 }, thickness: 1, color: rgb(0.89, 0.87, 0.84) });
  y -= 14;
  text('Total', 48, y, 13, bold);
  right(formatMoney(inv.total), 547, y, 13, bold);

  y -= 40;
  if (inv.status === 'paid' && inv.paidAt) {
    text(`PAID ${formatDay(inv.paidAt)} ${formatTime(inv.paidAt)}, FPX`, 48, y, 12, bold, rgb(0.11, 0.48, 0.29));
  } else {
    text('Unpaid. Pay with FPX in the Perisai app.', 48, y, 11, font, rgb(0.54, 0.39, 0.13));
  }

  text(brand.companyName, 48, 70, 10, bold);
  text(brand.licenceText, 48, 56, 9, font, muted);
  text("Prices include the crew member's travel to your car.", 48, 42, 9, font, muted);
  return doc.save();
}

/**
 * Pays an invoice with FPX, mocked for the demo: the app shows a bank page
 * marked "Demo payment, no money moves" and never asks for bank credentials.
 * Paying again returns the first payment.
 */
export async function payInvoice(db: Db, viewer: Viewer, id: string, bank: string, now = new Date()) {
  const access = await invoiceFor(db, viewer, id);
  if (!access.ok) return access;
  if (viewer.role !== 'client') return { ok: false as const, status: 403 as const, code: 'forbidden', message: 'Only the client pays.' };
  const inv = access.invoice;
  if (inv.status === 'paid') {
    const [p] = await db.select().from(payments).where(eq(payments.invoiceId, inv.id)).orderBy(desc(payments.createdAt)).limit(1);
    return { ok: true as const, reference: p?.reference ?? '', paidAt: inv.paidAt!.toISOString() };
  }
  const reference = `FPX-DEMO-${randomBytes(4).toString('hex').toUpperCase()}`;
  await db.transaction(async (tx) => {
    await tx.insert(payments).values({ invoiceId: inv.id, method: 'fpx', bank, reference, amount: inv.total });
    await tx.update(invoices).set({ status: 'paid', paidAt: now }).where(eq(invoices.id, inv.id));
  });
  return { ok: true as const, reference, paidAt: now.toISOString() };
}

/** Invoices for the dashboard, newest first, with the client's display name and job code. */
export async function listInvoices(db: Db, limit = 50) {
  return db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      total: invoices.total,
      issuedAt: invoices.issuedAt,
      paidAt: invoices.paidAt,
      client: users.displayName,
      code: jobs.code,
    })
    .from(invoices)
    .innerJoin(users, eq(users.id, invoices.clientUserId))
    .innerJoin(jobs, eq(jobs.id, invoices.jobId))
    .orderBy(desc(invoices.issuedAt))
    .limit(limit);
}

/** Crew pay for completed jobs since `since`, per crew member: the payroll half of the Invoices page. */
export async function payrollSince(db: Db, since: Date) {
  return db
    .select({
      name: users.displayName,
      jobs: sql<number>`count(*)::int`,
      pay: sql<number>`coalesce(sum(${jobCrew.pay}), 0)::int`,
    })
    .from(jobCrew)
    .innerJoin(jobs, eq(jobs.id, jobCrew.jobId))
    .innerJoin(users, eq(users.id, jobCrew.crewUserId))
    .where(and(eq(jobs.status, 'completed'), gte(jobs.startsAt, since)))
    .groupBy(users.displayName)
    .orderBy(desc(sql`sum(${jobCrew.pay})`));
}

/** How many invoices were issued since `since` (the Today page counts today's). */
export async function invoicesIssuedSince(db: Db, since: Date): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(invoices).where(gte(invoices.issuedAt, since));
  return row?.n ?? 0;
}
