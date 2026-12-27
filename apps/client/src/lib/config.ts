import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * The API base URL, set at build/start time from EXPO_PUBLIC_API_URL (see .env.example).
 * The web preview calls its own site, which forwards /api to the server (see scripts/deploy-web.mjs).
 */
export const API_URL: string =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.location.origin
    : ((Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? '');
