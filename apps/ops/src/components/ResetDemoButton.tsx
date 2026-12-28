'use client';

import { useFormStatus } from 'react-dom';

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-danger" disabled={pending} aria-busy={pending}>
      {pending ? 'Resetting…' : 'Reset demo'}
    </button>
  );
}

/** Asks once, then restores the sample data. */
export function ResetDemoButton({ action }: { action: () => Promise<void> }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm('Reset the demo? Every booking, job, invoice, SOS and log line goes back to the sample data.')) {
          e.preventDefault();
        }
      }}
    >
      <Submit />
    </form>
  );
}
