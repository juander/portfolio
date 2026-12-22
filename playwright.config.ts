import { defineConfig } from '@playwright/test';

const port = 4329;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `npm run build && npm run preview -- --ignore-lock --port ${port}`,
    port,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
