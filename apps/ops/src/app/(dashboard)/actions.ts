'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { assignCrew, unassignCrew } from '@/server/assign';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';
import { resetDemo } from '@/server/demo';
import { startSimulation, stopSimulation } from '@/server/live';
import { acknowledgeSos, resolveSos } from '@/server/sos';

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

async function simulation(form: FormData, start: boolean): Promise<never> {
  const viewer = await requireOps();
  const code = String(form.get('job') ?? '');
  if (JOB_CODE.test(code)) {
    if (start) await startSimulation(getDb(), viewer, code);
    else await stopSimulation(getDb(), viewer, code);
  }
  revalidatePath('/');
  redirect('/');
}

/** "Simulate J-0509": the crew marker drives the job's route for the demo. */
export async function simulateAction(form: FormData): Promise<void> {
  await simulation(form, true);
}

export async function stopSimulationAction(form: FormData): Promise<void> {
  await simulation(form, false);
}

const UUID = /^[0-9a-f-]{36}$/i;

/** "Acknowledge and send backup" on the SOS banner. */
export async function acknowledgeSosAction(form: FormData): Promise<void> {
  const viewer = await requireOps();
  const id = String(form.get('id') ?? '');
  if (UUID.test(id)) await acknowledgeSos(getDb(), viewer, id);
  revalidatePath('/', 'layout');
}

/** "Resolve" once the situation is safe. */
export async function resolveSosAction(form: FormData): Promise<void> {
  const viewer = await requireOps();
  const id = String(form.get('id') ?? '');
  if (UUID.test(id)) await resolveSos(getDb(), viewer, id);
  revalidatePath('/', 'layout');
}

/** "Reset demo" on the Settings page: back to the sample data. */
export async function resetDemoAction(): Promise<void> {
  const viewer = await requireOps();
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0] ?? null;
  const result = await resetDemo(getDb(), viewer, ip);
  revalidatePath('/', 'layout');
  redirect(`/settings?reset=${result.ok ? 'done' : result.code}`);
}
