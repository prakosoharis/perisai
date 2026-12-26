import type { ExpoConfig } from 'expo/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { makeExpoConfig } = require('../../packages/config/expo.cjs');

// Set after running `eas init` in this folder (not a secret).
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID_CLIENT ?? '';

const config: ExpoConfig = makeExpoConfig({
  app: 'client',
  projectId: EAS_PROJECT_ID,
  plugins: [
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Perisai uses your location to show where you are on the trip map and to send it with an emergency alert.',
      },
    ],
  ],
});

export default config;
