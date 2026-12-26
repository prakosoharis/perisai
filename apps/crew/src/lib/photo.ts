import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

export interface TakenPhoto {
  uri: string;
  takenAt: string;
  coords?: { lat: number; lng: number };
}

/** Longest side of an uploaded photo: sharp enough to see a scratch, small enough for mobile data. */
const MAX_SIDE = 1600;

/** Where the phone is, if location is allowed and a fix comes quickly. Photos are GPS stamped when it does. */
async function currentPosition(): Promise<{ lat: number; lng: number } | undefined> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return undefined;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 120_000 });
    const pos =
      last ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
      ]));
    return pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Opens the camera for one handover photo and shrinks it to about 300 KB.
 * Returns null when the crew member cancels; throws 'camera_denied' without camera access.
 */
export async function takeHandoverPhoto(): Promise<TakenPhoto | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error('camera_denied');
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    exif: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  const takenAt = new Date().toISOString();
  const asset = result.assets[0];

  const context = ImageManipulator.ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > MAX_SIDE) {
    context.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
  return { uri: saved.uri, takenAt, coords: await currentPosition() };
}
