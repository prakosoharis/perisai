import { notify, useAuth } from '@perisai/ui';
import { t } from '@perisai/shared';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';

/** Where the phone was last, if location is allowed: instant, no waiting for a fix. */
async function quickPosition(): Promise<{ lat: number; lng: number } | undefined> {
  try {
    const { granted } = await Location.getForegroundPermissionsAsync();
    if (!granted) return undefined;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 });
    return last ? { lat: last.coords.latitude, lng: last.coords.longitude } : undefined;
  } catch {
    return undefined;
  }
}

/** One tap sends the SOS straight away (no confirmation: seconds count), then shows its status. */
export function useRaiseSos(job?: string) {
  const { api } = useAuth();
  const [sending, setSending] = useState(false);
  const raise = useCallback(async () => {
    setSending(true);
    try {
      await api.raiseSos({ job, ...(await quickPosition()) });
      router.push('/sos');
    } catch {
      notify(t('sos.failed'), t('crew.sosNotYetBody'));
    } finally {
      setSending(false);
    }
  }, [api, job]);
  return { raise, sending };
}
