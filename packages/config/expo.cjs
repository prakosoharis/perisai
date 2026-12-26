// Shared Expo app config for the two mobile apps. Plain CommonJS so each
// app.config.ts can require it without a TypeScript step.
const fs = require('node:fs');
const path = require('node:path');
const brand = require('./brand.json');

const repoRoot = path.resolve(__dirname, '../..');

/** Local development: read the single .env at the repo root. On EAS, env vars come from eas.json / EAS. */
function loadRootEnv() {
  const file = path.join(repoRoot, '.env');
  if (fs.existsSync(file) && typeof process.loadEnvFile === 'function') process.loadEnvFile(file);
}

/**
 * @param {{ app: 'client' | 'crew', owner?: string, projectId?: string, plugins?: any[], ios?: object, android?: object }} opts
 */
/** Runtime version the Expo Go app accepts, e.g. "exposdk:58.0.0" for SDK 58. */
function expoGoRuntime() {
  const expoPkg = require(require.resolve('expo/package.json', { paths: [process.cwd()] }));
  return `exposdk:${expoPkg.version.split('.')[0]}.0.0`;
}

function makeExpoConfig(opts) {
  loadRootEnv();
  const id = brand.apps[opts.app];
  const navy = brand.colors.phone.background;
  const projectId = opts.projectId || undefined;
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY || '';
  const googleServicesFile = process.env[`GOOGLE_SERVICES_JSON_${opts.app.toUpperCase()}`];

  return {
    name: id.name,
    slug: id.slug,
    ...(opts.owner ? { owner: opts.owner } : {}),
    scheme: id.scheme,
    version: '0.1.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'dark',
    backgroundColor: navy,
    ios: {
      bundleIdentifier: id.bundleId,
      supportsTablet: false,
      infoPlist: { ITSAppUsesNonExemptEncryption: false },
      ...opts.ios,
    },
    android: {
      package: id.bundleId,
      adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: opts.app === 'crew' ? brand.colors.phone.brass : navy },
      ...(googleServicesFile ? { googleServicesFile } : {}),
      ...opts.android,
    },
    plugins: [
      'expo-router',
      ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 120, backgroundColor: navy }],
      'expo-secure-store',
      ['expo-notifications', { icon: './assets/notification-icon.png', color: brand.colors.phone.brass }],
      ['react-native-maps', { androidGoogleMapsApiKey: mapsKey }],
      ...(opts.plugins || []),
    ],
    experiments: { typedRoutes: false },
    // Builds use a fingerprint of the native code. Updates meant for the Expo Go app
    // (EXPO_GO_UPDATE=1, see README) must carry Expo Go's own runtime instead.
    runtimeVersion: process.env.EXPO_GO_UPDATE === '1' ? expoGoRuntime() : { policy: 'fingerprint' },
    ...(projectId ? { updates: { url: `https://u.expo.dev/${projectId}` } } : {}),
    extra: {
      apiUrl: process.env.EXPO_PUBLIC_API_URL || '',
      ...(projectId ? { eas: { projectId } } : {}),
    },
  };
}

module.exports = { makeExpoConfig };
