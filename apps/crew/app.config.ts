import type { ExpoConfig } from 'expo/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { makeExpoConfig } = require('../../packages/config/expo.cjs');

// Set after running `eas init` in this folder (not a secret).
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID_CREW ?? '';

const config: ExpoConfig = makeExpoConfig({
  app: 'crew',
  projectId: EAS_PROJECT_ID,
  plugins: [
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'Perisai Crew shares your location with ops and your client while you are on a job.',
        locationAlwaysAndWhenInUsePermission:
          'Perisai Crew keeps sharing your location while you are on a job, even when the app is in the background, so ops and your client can follow the trip and send help if you press SOS.',
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: 'Perisai Crew uses the camera for the car handover photos that are shared with your client.',
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'Perisai Crew lets you attach a photo, such as a parking receipt, to a job.',
      },
    ],
  ],
});

export default config;
