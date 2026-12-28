// Draws the app icons and splash images for both apps from the brand logo.
// Run: node scripts/make-icons.mjs   (writes apps/client/assets and apps/crew/assets)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brand = JSON.parse(readFileSync(path.join(root, 'packages/config/brand.json'), 'utf8'));
const { background: navy, brass, text: ivory } = brand.colors.phone;
const SHIELD = brand.logo.path; // 24 x 24 viewBox, spans x 4..20, y 3..21
const CHECK = 'M8.6 12.3l2.3 2.3l4.6-5.1';
const fontFile = path.join(root, 'node_modules/@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf');

/** The shield `height` px tall, centred on (cx, cy). */
function shield({ cx, cy, height, variant }) {
  const s = height / 18;
  const t = `translate(${cx - 12 * s} ${cy - 12 * s}) scale(${s})`;
  if (variant === 'outline') {
    return `<g transform="${t}"><path d="${SHIELD}" fill="none" stroke="${brass}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="${SHIELD}" transform="translate(12 12.2) scale(0.66) translate(-12 -12)" fill="none" stroke="${brass}" stroke-width="0.9" stroke-linejoin="round" opacity="0.75"/></g>`;
  }
  if (variant === 'filled') {
    return `<g transform="${t}"><path d="${SHIELD}" fill="${navy}" stroke="${navy}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="${CHECK}" fill="none" stroke="${brass}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  // 'silhouette': one colour, for the Android notification icon.
  return `<g transform="${t}"><path d="${SHIELD}" fill="#ffffff" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/></g>`;
}

function png(svg, size, file) {
  const out = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
    font: { fontFiles: [fontFile], loadSystemFonts: false, defaultFontFamily: 'Space Grotesk' },
  }).render();
  writeFileSync(file, out.asPng());
  console.log('wrote', path.relative(root, file));
}

const svg = (size, body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}${body}</svg>`;

for (const app of ['client', 'crew']) {
  const dir = path.join(root, 'apps', app, 'assets');
  const variant = app === 'client' ? 'outline' : 'filled';
  const bg = app === 'client' ? navy : brass;

  // iOS and the legacy Android icon: full square, the mark inside the iOS safe area.
  png(svg(1024, shield({ cx: 512, cy: 512, height: 600, variant }), bg), 1024, path.join(dir, 'icon.png'));
  // Android adaptive icon foreground: transparent, the mark inside the 66% safe circle.
  png(svg(1024, shield({ cx: 512, cy: 512, height: 440, variant })), 1024, path.join(dir, 'adaptive-icon.png'));
  // Splash: the mark and the app name on the navy splash background.
  const name = app === 'client' ? brand.wordmark : `${brand.wordmark} CREW`;
  const splashMark =
    app === 'client'
      ? shield({ cx: 512, cy: 400, height: 420, variant: 'outline' })
      : `<rect x="292" y="170" width="440" height="440" rx="100" fill="${brass}"/>${shield({ cx: 512, cy: 390, height: 300, variant: 'filled' })}`;
  png(
    svg(
      1024,
      `${splashMark}<text x="512" y="${app === 'client' ? 760 : 750}" text-anchor="middle" font-family="Space Grotesk" font-weight="700" font-size="${app === 'client' ? 96 : 84}" letter-spacing="${app === 'client' ? 22 : 16}" fill="${ivory}">${name}</text>`,
    ),
    1024,
    path.join(dir, 'splash-icon.png'),
  );
  // Notification icon: white silhouette on transparent, as Android requires.
  png(svg(96, shield({ cx: 48, cy: 48, height: 72, variant: 'silhouette' })), 96, path.join(dir, 'notification-icon.png'));
}
