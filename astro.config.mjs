// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  // [NEEDED] final domain; *.pages.dev / workers.dev until the owner approves a custom one
  site: process.env.SITE_URL ?? 'https://uko.pages.dev',
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  devToolbar: { enabled: false },
  // Keep every style and script in external files so the strict CSP (no 'unsafe-inline') holds.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
});
