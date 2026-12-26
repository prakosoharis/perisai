import type { Metadata } from 'next';
import { Logo } from '@/components/Logo';

export const metadata: Metadata = { title: 'Try Perisai' };

/**
 * Public page for testers: one https link to share (chat apps do not make
 * exp:// links tappable). Update the APK links after a new preview build.
 */
const LINKS = {
  expoGoIos: 'https://apps.apple.com/app/expo-go/id982107779',
  expoGoAndroid: 'https://play.google.com/store/apps/details?id=host.exp.exponent',
  client: {
    expoGo: 'exp://u.expo.dev/666f3c21-fd0f-4d09-ba11-658f650f5558?channel-name=expo-go',
    apk: 'https://expo.dev/accounts/kangkoreng/projects/perisai/builds/d0953d1d-105a-495a-9076-0357d70cda80',
  },
  crew: {
    expoGo: 'exp://u.expo.dev/8148b33f-e7a4-403f-bb3a-1902c0333429?channel-name=expo-go',
    apk: 'https://expo.dev/accounts/kangkoreng/projects/perisai-crew/builds/68513840-6940-4c7c-a227-f71646a36c12',
  },
};

export default function TryPage() {
  return (
    <main className="login-page try-page">
      <div className="login-card try-card">
        <Logo />
        <h1 className="page-title">Try the Perisai apps</h1>
        <p className="muted">
          Perisai is for clients; Perisai Crew is for drivers and security officers. Sample data
          only.
        </p>

        <section className="try-section" aria-labelledby="ios-title">
          <h2 id="ios-title" className="section-label">
            iPhone and iPad
          </h2>
          <ol className="try-steps">
            <li>
              Install <a href={LINKS.expoGoIos}>Expo Go</a> from the App Store.
            </li>
            <li>Open this page in Safari on the same device and tap an app:</li>
          </ol>
          <div className="try-buttons">
            <a className="btn-primary try-button" href={LINKS.client.expoGo}>
              Open Perisai
            </a>
            <a className="btn-dark try-button" href={LINKS.crew.expoGo}>
              Open Perisai Crew
            </a>
          </div>
        </section>

        <section className="try-section" aria-labelledby="android-title">
          <h2 id="android-title" className="section-label">
            Android
          </h2>
          <p className="muted small">
            Install the apps directly (allow installs from your browser when Android asks):
          </p>
          <div className="try-buttons">
            <a className="btn-primary try-button" href={LINKS.client.apk}>
              Install Perisai
            </a>
            <a className="btn-dark try-button" href={LINKS.crew.apk}>
              Install Perisai Crew
            </a>
          </div>
          <p className="muted small">
            Or use <a href={LINKS.expoGoAndroid}>Expo Go</a> and the two buttons above.
          </p>
        </section>

        <p className="fine">
          Expo Go is a quick preview: background location and push notifications need the installed
          apps. Ask the Perisai team for a demo account.
        </p>
      </div>
    </main>
  );
}
