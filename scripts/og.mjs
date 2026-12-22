// Gera public/og.png e public/og-en.png a partir da própria abertura do site. Use `npm run og`, que refaz o build antes.
import { chromium } from '@playwright/test';
import { preview } from 'astro';

const server = await preview({ root: new URL('..', import.meta.url).pathname, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });

for (const [path, file] of [
  ['/', 'public/og.png'],
  ['/en/', 'public/og-en.png'],
]) {
  await page.goto(`http://localhost:${server.port}${path}`);
  await page.addStyleTag({
    content: `
      body > header, .hint, .intro p:not(.lead), #metodo { display: none !important; }
      flow-name { height: 630px; align-content: space-between; }
      .band { padding-top: 48px !important; }
      .text { padding-bottom: 48px !important; }
      .intro { grid-column: 1 / -1 !important; }
      .lead { max-width: none !important; font-size: 44px !important; line-height: 1.2 !important; }
    `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: file });
}

await browser.close();
await server.stop();
