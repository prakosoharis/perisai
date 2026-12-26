'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { assignCrew, unassignCrew } from '@/server/assign';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';

const JOB_CODE = /^J-\d{4,}$/;

async function change(form: FormData, action: typeof assignCrew): Promise<never> {
  const viewer = await requireOps();
  const code = String(form.get('job') ?? '');
  const crewId = String(form.get('crew') ?? '');
  if (!JOB_CODE.test(code)) redirect('/');
  const result = await action(getDb(), viewer, code, crewId);
  revalidatePath('/');
  const outcome = result.ok ? (action === assignCrew ? 'assigned' : 'removed') : result.code;
  redirect(`/?assign=${encodeURIComponent(code)}&result=${encodeURIComponent(outcome)}`);
}

/** "Assign" in the Needs crew panel. */
export async function assignAction(form: FormData): Promise<void> {
  await change(form, assignCrew);
}

/** "Undo" next to an assigned crew member. */
export async function unassignAction(form: FormData): Promise<void> {
  await change(form, unassignCrew);
}
