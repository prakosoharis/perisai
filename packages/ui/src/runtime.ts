import Constants, { ExecutionEnvironment } from 'expo-constants';

/**
 * True inside the Expo Go app (the quick-try route). Expo Go has no background location and,
 * on Android, no push notifications, so features that need them must check this and step aside.
 */
export const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
