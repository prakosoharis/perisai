import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PhoneFrame } from './PhoneFrame';

/** The web previews of the two mobile apps (see scripts/deploy-web.mjs). */
const WEB_APPS = {
  client: { name: 'Perisai', url: 'https://perisai-client-web.vercel.app' },
  crew: { name: 'Perisai Crew', url: 'https://perisai-crew-web.vercel.app' },
} as const;

export const metadata: Metadata = { title: 'Perisai in your browser' };

/** A mobile app in a phone-sized frame on a laptop; on a phone it opens full screen. */
export default async function PhonePage({ params }: { params: Promise<{ app: string }> }) {
  const { app } = await params;
  const target = WEB_APPS[app as keyof typeof WEB_APPS];
  if (!target) notFound();
  return <PhoneFrame name={target.name} url={target.url} />;
}
