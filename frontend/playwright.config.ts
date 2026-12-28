import { defineConfig, devices } from '@playwright/test';

const inCi = Boolean(process.env.CI);
// Windows may block the browser that Playwright downloads, so the installed Chrome is used there.
const browser = inCi ? {} : { channel: 'chrome' };

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: inCi,
  fullyParallel: true,
  workers: 3,
  use: { baseURL: 'http://localhost:5174', actionTimeout: 5_000, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...browser } },
    {
      name: 'phone',
      // After desktop, because both review the same flag in one database.
      dependencies: ['desktop'],
      use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, ...browser },
    },
  ],
  webServer: [
    {
      command: 'npm run e2e-server --prefix ../backend',
      url: 'http://localhost:4100/api/v1/filters?source=assam',
      timeout: 60_000,
    },
    {
      command: 'npm run build && npm run preview -- --port 5174 --strictPort',
      url: 'http://localhost:5174',
      env: { API_URL: 'http://localhost:4100' },
    },
  ],
});
