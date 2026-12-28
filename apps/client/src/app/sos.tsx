import { SosScreen, useAuth, useLive } from '@perisai/ui';
import { router } from 'expo-router';
import { useState } from 'react';

/** The client's emergency alert: sent, backup on the way, or closed. */
export default function Sos() {
  const { api } = useAuth();
  const { data, refresh } = useLive(() => api.mySos(), 3000);
  const [cancelling, setCancelling] = useState(false);
  return (
    <SosScreen
      role="client"
      sos={data?.sos ?? null}
      cancelling={cancelling}
      onCancel={async () => {
        if (!data?.sos) return;
        setCancelling(true);
        await api.cancelSos(data.sos.id).catch(() => undefined);
        await refresh();
        setCancelling(false);
      }}
      onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
