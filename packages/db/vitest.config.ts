import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Migrations and password hashing in beforeAll take a few seconds when suites run in parallel.
  test: { testTimeout: 30_000, hookTimeout: 60_000 },
});
