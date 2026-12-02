import { defineConfig, devices } from '@playwright/test';

/** End-to-end tests run against the production build (`npm run build` first). */
const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
    // CI machines have no GPU; let Chromium draw WebGL in software there.
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: `npm run start -- --port ${port} --hostname 127.0.0.1`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
    },
    {
      // The API, on the Workers runtime with a local D1 database.
      // OUTBOUND=off: the scheduled job must not call YouTube or Open-Meteo from tests.
      command: 'npm run worker:dev -- --var OUTBOUND:off',
      url: 'http://127.0.0.1:8787/api/health',
      env: { WRANGLER_SEND_METRICS: 'false' },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
