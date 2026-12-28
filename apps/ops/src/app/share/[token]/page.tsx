import type { Metadata } from 'next';
import { ShareView } from './ShareView';

export const metadata: Metadata = {
  title: 'Live trip, Perisai',
  robots: { index: false, follow: false },
};

/** Public share-trip page: family follows one trip live. The token is the key; no sign-in. */
export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ShareView token={token} />;
}
