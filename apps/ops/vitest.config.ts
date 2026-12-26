import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const dir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(dir, 'src'),
      // `server-only` throws outside a React Server Components build; tests run the server code directly.
      'server-only': path.resolve(dir, 'test/server-only-stub.ts'),
    },
  },
  test: {
    environment: 'node',
    env: {
      DATABASE_URL: 'pglite://memory',
      DEMO_PASSWORD: 'test-password-1',
      AUTH_SECRET: 'test-secret',
      PHOTO_STORE: 'memory',
      BLOB_READ_WRITE_TOKEN: '',
    },
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
