import { Alert, Platform } from 'react-native';

/** A simple message box: the native alert in the apps, the browser's alert in the web preview. */
export function notify(title: string, message: string): void {
  if (Platform.OS === 'web') {
    globalThis.alert?.(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

/** Asks a yes/no question: the native alert in the apps, the browser's confirm on the web. */
export function confirmAsync(
  title: string,
  message: string,
  ok: string,
  cancel: string,
): Promise<boolean> {
  if (Platform.OS === 'web')
    return Promise.resolve(globalThis.confirm?.(`${title}\n\n${message}`) ?? false);
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}
