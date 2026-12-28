import { createApiClient, t } from '@perisai/shared';
import { colors, isExpoGo, useAuth } from '@perisai/ui';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { API_URL } from './config';

/**
 * Crew location while a job is under way: every ~10 s or 25 m, also when the
 * phone is locked (Android build: a foreground service with a notification).
 * Expo Go and the web preview send only while the app is open.
 */
export const LOCATION_TASK = 'perisai-crew-location';
const TOKEN_KEY = 'perisai.crew.token';
const OPTIONS = {
  accuracy: Location.Accuracy.Balanced,
  timeInterval: 10_000,
  distanceInterval: 25,
};

function toReport(l: Location.LocationObject) {
  return {
    lat: l.coords.latitude,
    lng: l.coords.longitude,
    heading: l.coords.heading !== null && l.coords.heading >= 0 ? l.coords.heading : null,
    speed: l.coords.speed !== null && l.coords.speed >= 0 ? l.coords.speed : null,
    accuracy: l.coords.accuracy,
    at: new Date(l.timestamp).toISOString(),
  };
}

const canRunInBackground = Platform.OS !== 'web' && !isExpoGo;

// Background updates arrive here even when the app is not on screen. It must be defined at start-up.
if (canRunInBackground) {
  TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
    const last = (data as { locations?: Location.LocationObject[] } | undefined)?.locations?.at(-1);
    if (error || !last) return;
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!token) return;
    const api = createApiClient({ baseUrl: API_URL, getToken: () => token });
    try {
      const res = await api.reportPosition(toReport(last));
      // No live job any more: stop, so the phone does not keep sharing.
      if (!res.tracking) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    } catch {
      // Offline for a moment: the next update tries again.
    }
  });
}

async function stopBackground() {
  if (canRunInBackground && (await TaskManager.isTaskRegisteredAsync(LOCATION_TASK))) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => undefined);
  }
}

/**
 * Shares the crew member's location while `active` (on duty with a live job).
 * Returns whether location is being shared, for the indicator on the home screen.
 */
export function useLocationSharing(active: boolean): { sharing: boolean; denied: boolean } {
  const { api } = useAuth();
  const [sharing, setSharing] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let watch: Location.LocationSubscription | null = null;
    let cancelled = false;

    async function start() {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (!fg.granted) {
        if (!cancelled) setDenied(true);
        return;
      }
      setDenied(false);
      // One position straight away, so the client sees the crew at once.
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        .then((l) => api.reportPosition(toReport(l)))
        .catch(() => undefined);

      if (canRunInBackground) {
        const bg = await Location.requestBackgroundPermissionsAsync();
        if (bg.granted) {
          await Location.startLocationUpdatesAsync(LOCATION_TASK, {
            ...OPTIONS,
            pausesUpdatesAutomatically: false,
            showsBackgroundLocationIndicator: true,
            foregroundService: {
              notificationTitle: t('crew.locationNotificationTitle'),
              notificationBody: t('crew.locationNotificationBody'),
              notificationColor: colors.brass,
            },
          });
          if (!cancelled) setSharing(true);
          return;
        }
      }
      // Only while the app is open.
      watch = await Location.watchPositionAsync(OPTIONS, (l) => {
        api.reportPosition(toReport(l)).catch(() => undefined);
      });
      if (cancelled) watch.remove();
      else setSharing(true);
    }

    if (active) {
      start().catch(() => setSharing(false));
    } else {
      setSharing(false);
      void stopBackground();
    }
    return () => {
      cancelled = true;
      watch?.remove();
    };
  }, [active, api]);

  return { sharing: active && sharing, denied };
}
