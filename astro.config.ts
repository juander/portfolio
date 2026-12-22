import { defineConfig } from 'astro/config';
import { site } from './src/content/pt/site';

export default defineConfig({
  site: site.url,
  i18n: { defaultLocale: 'pt', locales: ['pt', 'en'] },
  // A CSP só aceita scripts e folhas de estilo em arquivo próprio.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
});
