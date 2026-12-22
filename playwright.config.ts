import { defineConfig } from '@playwright/test';

declare const process: { env: Record<string, string | undefined> };

const port = 4329;
/** `BASE_URL=https://… npm run test:e2e` roda a suíte contra o site publicado. */
const published = process.env.BASE_URL;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    baseURL: published ?? `http://localhost:${port}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
  },
  ...(!published && {
    webServer: {
      command: `npm run build && npm run preview -- --ignore-lock --port ${port}`,
      port,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  }),
});
