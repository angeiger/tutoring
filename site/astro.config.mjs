import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Pages that exist only as templates for the PHP handlers or must stay out of search.
const HIDDEN = ['/danke/', '/404/', '/formular-fehler/', '/widerruf/bestaetigen/', '/widerruf/gesendet/'];

export default defineConfig({
  site: 'https://einfachchemie.de',
  outDir: '../frontend',
  trailingSlash: 'always',
  compressHTML: true,
  build: { format: 'directory', inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  devToolbar: { enabled: false },
  integrations: [sitemap({ filter: (page) => !HIDDEN.some((path) => page.endsWith(path)) })],
});
