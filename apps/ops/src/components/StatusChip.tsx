import { t, type JobStatus } from '@perisai/shared';

const TONE: Record<JobStatus, 'green' | 'amber' | 'grey' | 'red'> = {
  needs_crew: 'amber',
  scheduled: 'grey',
  en_route: 'green',
  handover: 'green',
  in_progress: 'green',
  completed: 'grey',
  cancelled: 'grey',
};

export function StatusChip({ status }: { status: JobStatus }) {
  return <span className={`chip chip-${TONE[status]}`}>{t(`status.${status}`)}</span>;
}
