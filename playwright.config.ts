import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const next = 'node node_modules/next/dist/bin/next';

/**
 * End-to-end runs against a production build on its own port, so it never
 * fights the dev server. It needs the database from compose.yaml running and
 * the variables in .env.local.
 */
export default defineConfig({
  testDir: './e2e',
  // One demo business is shared by the whole run.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/owner.json',
      },
      dependencies: ['setup'],
    },
  ],
  webServer: {
    command: `${next} build && ${next} start --port ${PORT}`,
    url: `${baseURL}/es`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    // Every run opens demos; the per-visitor hourly limit would stop it.
    env: { DEMOS_PER_HOUR: '1000' },
  },
});
