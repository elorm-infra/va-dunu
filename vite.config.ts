import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const pilotHost = process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'integration/hosting-native-experience' &&
  process.env.VITE_VA_DUNU_HOSTING_PILOT === 'true' &&
  /^[a-z0-9-]+\.vercel\.app$/.test(process.env.VERCEL_URL ?? '') ? process.env.VERCEL_URL : '';

export default defineConfig({
  // GitHub Pages uses relative './' under /va-dunu/; Vercel sets VITE_BASE_PATH='/'
  base: process.env.VITE_BASE_PATH || './',
  resolve: {
    alias: {
      '@va-dunu/core': fileURLToPath(new URL('./packages/core/src/index.ts', import.meta.url)),
    },
  },
  plugins: [react(), {
    name: 'va-dunu-public-offline-snapshot',
    apply: 'build',
    enforce: 'post',
    writeBundle(output, bundle) {
      const dir = output.dir ?? 'dist';
      const workerPath = join(dir, 'sw.js');
      const source = readFileSync(workerPath, 'utf8');
      const marker = '/* VA_DUNU_BUILD */ null';
      if (!source.includes(marker)) throw new Error('Va Dunu service worker build marker missing');
      const assets = Object.keys(bundle)
        .filter((path) => /^assets\/[A-Za-z0-9_-]+\.(?:m?js|css)$/.test(path)).sort();
      const indexHtml = readFileSync(join(dir, 'index.html'), 'utf8');
      const entryRefs = new Set<string>();
      const addEntryRef = (rawUrl: string) => {
        const clean = rawUrl.split(/[?#]/, 1)[0];
        const match = clean.match(/(?:^|\/)(assets\/[A-Za-z0-9_-]+\.(?:m?js|css))$/);
        if (match) entryRefs.add(match[1]);
      };
      for (const match of indexHtml.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
        addEntryRef(match[1]);
      }
      for (const match of indexHtml.matchAll(/<link\b[^>]*>/gi)) {
        const tag = match[0];
        if (!/\brel=["'](?:stylesheet|modulepreload)["']/i.test(tag)) continue;
        const href = tag.match(/\bhref=["']([^"']+)["']/i);
        if (href) addEntryRef(href[1]);
      }
      const entryAssets = assets.filter((path) => entryRefs.has(path));
      const lazyAssets = assets.filter((path) => !entryRefs.has(path));
      if (!entryAssets.some((path) => path.endsWith('.js'))) throw new Error('Va Dunu web bundle is missing');
      const warm = ['images', 'icons', 'audio'].flatMap((folder) =>
        readdirSync(join(dir, folder), { recursive: true, encoding: 'utf8' })
          .filter((file) => /^[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|gif|svg|avif|ico|mp3|wav|ogg|m4a|json)$/i.test(file))
          .map((file) => folder + '/' + file),
      ).sort();
      const snapshot = {
        html: pilotHost ? '' : indexHtml,
        entryAssets: pilotHost ? [] : entryAssets,
        lazyAssets: pilotHost ? [] : lazyAssets,
        warm: pilotHost ? [] : warm,
        networkOnly: Boolean(pilotHost),
      };
      const hash = createHash('sha256').update(source).update(JSON.stringify(snapshot));
      for (const path of snapshot.warm) {
        hash.update('\0').update(path).update('\0').update(readFileSync(join(dir, path)));
      }
      const id = hash.digest('hex').slice(0, 20);
      writeFileSync(workerPath, source.replace(marker, () => JSON.stringify({ id, ...snapshot })));
    },
  }],
  // Compile an exact preview deployment hostname; public/main builds cannot opt in accidentally.
  define: {
    __VA_DUNU_PILOT_HOST__: JSON.stringify(pilotHost),
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
