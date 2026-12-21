import { defineConfig } from 'astro/config';

// SITE_URL y BASE_PATH sólo hacen falta si el sitio vive en una subcarpeta,
// por ejemplo en GitHub Pages: BASE_PATH=/portfoliowebdg
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base: process.env.BASE_PATH || '/',
  // three.js pesa más que el resto y se descarga aparte, sólo en la página que lo usa.
  vite: { build: { chunkSizeWarningLimit: 700 } },
});
