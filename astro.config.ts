import { defineConfig } from 'astro/config';
import { site } from './src/content/site';

export default defineConfig({
  site: site.url,
  // A CSP só aceita scripts e folhas de estilo em arquivo próprio.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
});
