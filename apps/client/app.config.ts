import type { ExpoConfig } from 'expo/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { makeExpoConfig } = require('../../packages/config/expo.cjs');

// EAS project on expo.dev (not secrets).
const EAS_OWNER = 'kangkoreng';
const EAS_PROJECT_ID = '666f3c21-fd0f-4d09-ba11-658f650f5558';

const config: ExpoConfig = makeExpoConfig({
  app: 'client',
  owner: EAS_OWNER,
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
