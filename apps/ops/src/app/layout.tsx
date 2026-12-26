import { brand } from '@perisai/config';
import type { Metadata } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const heading = Space_Grotesk({ subsets: ['latin'], variable: '--font-heading', weight: ['500', '600', '700'], display: 'swap' });

export const metadata: Metadata = {
  title: brand.apps.ops.name,
  robots: { index: false, follow: false },
};

const c = brand.colors.dashboard;
// Brand colours come from packages/config so a rebrand is one file.
const themeCss = `:root{--bg:${c.background};--card:${c.card};--border:${c.border};--text:${c.text};--muted:${c.muted};--sidebar:${c.sidebar};--sidebar-text:${c.sidebarText};--sidebar-muted:${c.sidebarMuted};--brass:${c.brass};--green:${c.green};--green-soft:${c.greenSoft};--amber:${c.amber};--amber-soft:${c.amberSoft};--sos:${c.sos};--sos-soft:${c.sosSoft}}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${heading.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
