import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// Local development reads the single .env at the repo root. On Vercel, env vars come from the project settings.
loadEnvConfig(root, process.env.NODE_ENV !== 'production', { info: () => {}, error: console.error }, true);

const config: NextConfig = {
  transpilePackages: ['@perisai/config', '@perisai/shared', '@perisai/rules', '@perisai/db'],
  serverExternalPackages: ['@electric-sql/pglite'],
  outputFileTracingRoot: root,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ];
  },
};

export default config;
