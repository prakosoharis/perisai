#!/usr/bin/env node
/**
 * Builds the web preview of a mobile app (the same React Native code, run in a
 * browser through react-native-web) and deploys it to its own Vercel project.
 *
 *   node scripts/deploy-web.mjs client
 *   node scripts/deploy-web.mjs crew
 *
 * The site forwards /api and /sample-photos to the dashboard's server, so the
 * app talks to the same backend as the phones, on its own origin (no CORS).
 * Needs the Vercel CLI signed in to the team that owns the projects.
 */
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEAM_ID = 'team_YvxNnZ183WXZKq0oJHwCU9Pp';
const PROJECTS = {
  client: 'prj_OqCmflgitFC9egsWwWOhtwhcLjSm', // perisai-client-web
  crew: 'prj_E7pmo9pIfQacHajEr8FMRcmKq1VR', // perisai-crew-web
};
const API_ORIGIN = process.env.PERISAI_API_ORIGIN ?? 'https://perisai-rho-lime.vercel.app';

const app = process.argv[2];
if (!(app in PROJECTS)) {
  console.error('Usage: node scripts/deploy-web.mjs client|crew');
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = path.join(root, 'apps', app);
const out = path.join(appDir, 'dist-web');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });

rmSync(out, { recursive: true, force: true });
run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist-web'], { cwd: appDir });

writeFileSync(
  path.join(out, 'vercel.json'),
  JSON.stringify(
    {
      rewrites: [
        { source: '/api/:path*', destination: `${API_ORIGIN}/api/:path*` },
        { source: '/sample-photos/:path*', destination: `${API_ORIGIN}/sample-photos/:path*` },
        // Single-page app: every other path is a screen of the app.
        { source: '/(.*)', destination: '/index.html' },
      ],
      headers: [
        {
          source: '/_expo/static/(.*)',
          headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
        },
        { source: '/index.html', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      ],
    },
    null,
    2,
  ),
);

run('npx', ['vercel', 'deploy', out, '--prod', '--yes'], {
  cwd: root,
  env: { ...process.env, VERCEL_ORG_ID: TEAM_ID, VERCEL_PROJECT_ID: PROJECTS[app] },
});
