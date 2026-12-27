import { Alert, Platform } from 'react-native';

/** A simple message box: the native alert in the apps, the browser's alert in the web preview. */
export function notify(title: string, message: string): void {
  if (Platform.OS === 'web') {
    globalThis.alert?.(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}
