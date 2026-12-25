import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const MAX_INITIAL_ENTRY_RAW_BYTES = 500_000;
const MAX_INITIAL_ENTRY_GZIP_BYTES = 140_000;
const ASSET_NAME_PATTERN = /^assets\/[A-Za-z0-9_-]+\.(?:m?js|css)$/;

test('production web build splits secondary routes/modals, stays under initial JS budget, and preserves sw.js asset caching', async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'va-dunu-bundle-budget-'));
  try {
    await build({
      logLevel: 'silent',
      build: {
        outDir,
        emptyOutDir: true,
      },
    });

    const html = readFileSync(join(outDir, 'index.html'), 'utf8');
    const entryScripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) =>
      m[1].replace(/^\.\//, '')
    );
    const preloadScripts = [...html.matchAll(/rel="modulepreload"[^>]+href="([^"]+\.js)"/g)].map(
      (m) => m[1].replace(/^\.\//, '')
    );
    const initialScripts = [...new Set([...entryScripts, ...preloadScripts])];

    assert.ok(initialScripts.length > 0, 'Expected at least one initial JS entry script in index.html');

    let totalRawBytes = 0;
    let totalGzipBytes = 0;
    let entryJsSource = '';
    for (const relPath of initialScripts) {
      const content = readFileSync(join(outDir, relPath));
      totalRawBytes += content.length;
      totalGzipBytes += gzipSync(content, { level: 9 }).length;
      entryJsSource += content.toString('utf8');
    }

    assert.ok(
      totalRawBytes < MAX_INITIAL_ENTRY_RAW_BYTES,
      `Initial web JS entry raw size ${totalRawBytes} bytes must stay under Vite's ${MAX_INITIAL_ENTRY_RAW_BYTES} byte limit`
    );

    assert.ok(
      totalGzipBytes <= MAX_INITIAL_ENTRY_GZIP_BYTES,
      `Initial web JS entry gzip-9 size ${totalGzipBytes} bytes exceeds budget of ${MAX_INITIAL_ENTRY_GZIP_BYTES} bytes`
    );

    // Full recipe bodies, atlas/geography data, and voice playback must stay out of the entry chunk.
    for (const forbiddenInEntry of [
      'holdingAndStorage',
      'Northern & Savannah Belt',
      'Ghana Statistical Service',
      'manifest.json',
    ]) {
      assert.equal(
        entryJsSource.includes(forbiddenInEntry),
        false,
        `Initial entry chunk must not bundle "${forbiddenInEntry}"`
      );
    }

    const emittedAssets = readdirSync(join(outDir, 'assets'))
      .map((name) => `assets/${name}`)
      .sort();
    const jsChunks = emittedAssets.filter((path) => path.endsWith('.js'));

    // Secondary routes, modals, and heavy data modules must be split into separate chunks.
    for (const expectedPrefix of [
      'assets/AtlasView-',
      'assets/BoxScannerModal-',
      'assets/CommandPaletteModal-',
      'assets/CookModeOverlay-',
      'assets/DinnerClockView-',
      'assets/GroceryOrderModal-',
      'assets/KitDetailView-',
      'assets/PantryView-',
      'assets/PartnersView-',
      'assets/RecipeDetailView-',
      'assets/ShopView-',
      'assets/commerce-',
      'assets/partners-',
      'assets/orchestrator-',
      'assets/recipes-',
      'assets/retailPacks-',
      'assets/voiceEngine-',
    ]) {
      assert.ok(
        jsChunks.some((chunk) => chunk.startsWith(expectedPrefix)),
        `Expected split JS chunk starting with ${expectedPrefix}, found: ${jsChunks.join(', ')}`
      );
      assert.equal(
        initialScripts.some((chunk) => chunk.startsWith(expectedPrefix)),
        false,
        `Expected ${expectedPrefix} to remain a non-entry lazy chunk`
      );
    }

    // All emitted chunks must match the service worker offline snapshot regex.
    for (const asset of emittedAssets) {
      assert.match(asset, ASSET_NAME_PATTERN, `Asset filename ${asset} does not match sw.js allowlist`);
    }

    const swSource = readFileSync(join(outDir, 'sw.js'), 'utf8');
    const buildMatch = swSource.match(/const BUILD = (\{.*\});/);
    assert.ok(buildMatch, 'Expected injected BUILD snapshot in dist/sw.js');
    const snapshot = JSON.parse(buildMatch[1]);
    assert.deepEqual(
      snapshot.assets,
      emittedAssets,
      'sw.js BUILD.assets must pre-cache every emitted split JS and CSS chunk'
    );
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});
