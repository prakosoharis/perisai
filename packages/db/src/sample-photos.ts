import type { HandoverSlot } from '@perisai/shared';

/**
 * Seeded jobs show sample car handover photos (drawings marked "Sample photo").
 * Their stored path starts with `sample/`; the dashboard serves them as static
 * files from apps/ops/public/sample-photos. Real photos live in private storage.
 */
export const SAMPLE_PREFIX = 'sample/';

export function samplePhotoPath(slot: HandoverSlot): string {
  return `${SAMPLE_PREFIX}${slot}.jpg`;
}
