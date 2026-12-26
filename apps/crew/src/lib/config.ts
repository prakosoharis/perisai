import Constants from 'expo-constants';

/** The API base URL, set at build/start time from EXPO_PUBLIC_API_URL (see .env.example). */
export const API_URL: string = (Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? '';
