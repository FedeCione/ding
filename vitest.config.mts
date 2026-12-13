import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path('./src'),
      // It throws outside a React server bundle, which a test is not.
      'server-only': path('./node_modules/server-only/empty.js'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    // The tests must not depend on the machine's own time zone.
    env: { TZ: 'Pacific/Auckland' },
    // Starting Postgres in memory takes a few seconds on a busy machine.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
