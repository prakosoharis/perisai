'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

/** Below this width the device is a phone or small tablet: open the app itself, full screen. */
const FULL_SCREEN_BELOW = 700;

export function PhoneFrame({ name, url }: { name: string; url: string }) {
  const [framed, setFramed] = useState<boolean | null>(null);

  useEffect(() => {
    if (window.innerWidth < FULL_SCREEN_BELOW) window.location.replace(url);
    else setFramed(true);
  }, [url]);

  if (!framed) return <main className="phone-page" />;
  return (
    <main className="phone-page">
      <div className="phone-side">
        <Link href="/try" className="phone-back">
          ← All apps
        </Link>
        <h1 className="phone-title">{name}</h1>
        <p className="phone-note">
          The real app, running in your browser. Click as you would tap. On a phone, open{' '}
          <a href={url}>{url.replace('https://', '')}</a> to use it full screen.
        </p>
      </div>
      <div className="phone-device">
        <iframe
          className="phone-screen"
          src={url}
          title={`${name} app`}
          allow="camera; geolocation; clipboard-write"
        />
      </div>
    </main>
  );
}
