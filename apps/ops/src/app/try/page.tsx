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
    // The APK file itself (build 5b8b464b), so Android downloads the app instead of opening an Expo page.
    apk: 'https://expo.dev/artifacts/eas/KNXqyvhxXMWo4WoOw0nVK3K014xHkyUFoCLstMzSqLM.apk',
  },
  crew: {
    expoGo: 'exp://u.expo.dev/8148b33f-e7a4-403f-bb3a-1902c0333429?channel-name=expo-go',
    // Build 68513840.
    apk: 'https://expo.dev/artifacts/eas/NfNenSh2HT7uCdWu7ALA1bmgcoMpk-gDbDFITvimItg.apk',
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

        <section className="try-section" aria-labelledby="web-title">
          <h2 id="web-title" className="section-label">
            In your browser (any phone, tablet or laptop)
          </h2>
          <p className="muted small">
            Nothing to install. Works on iPhone, iPad, Android and computers.
          </p>
          <div className="try-buttons">
            <a className="btn-primary try-button" href="/try/phone/client">
              Open Perisai
            </a>
            <a className="btn-dark try-button" href="/try/phone/crew">
              Open Perisai Crew
            </a>
          </div>
        </section>

        <section className="try-section" aria-labelledby="ios-title">
          <h2 id="ios-title" className="section-label">
            iPhone and iPad with Expo Go (team members only)
          </h2>
          <ol className="try-steps">
            <li>
              Install <a href={LINKS.expoGoIos}>Expo Go</a> from the App Store.
            </li>
            <li>Open this page in Safari on the same device and tap an app:</li>
          </ol>
          <div className="try-buttons">
            <a className="btn-primary try-button" href={LINKS.client.expoGo}>
              Open Perisai in Expo Go
            </a>
            <a className="btn-dark try-button" href={LINKS.crew.expoGo}>
              Open Perisai Crew in Expo Go
            </a>
          </div>
        </section>

        <section className="try-section" aria-labelledby="android-title">
          <h2 id="android-title" className="section-label">
            Android
          </h2>
          <p className="muted small">
            Tap to download the app file (about 110 MB, Wi-Fi recommended), open it from the
            download notification and tap Install. Allow installs from your browser when Android
            asks. The apps appear as Perisai (navy icon) and Perisai Crew (gold icon).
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
