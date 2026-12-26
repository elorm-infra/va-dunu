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
    const normalizeAssetPath = (rawUrl) => {
      const match = rawUrl.split(/[?#]/, 1)[0].match(/(?:^|\/)(assets\/[A-Za-z0-9_-]+\.(?:m?js|css))$/);
      return match ? match[1] : null;
    };
    const entryScripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+\.m?js)["'][^>]*>/gi)]
      .map((m) => normalizeAssetPath(m[1]))
      .filter(Boolean);
    const preloadScripts = [...html.matchAll(/<link\b[^>]*>/gi)]
      .filter((m) => /\brel=["']modulepreload["']/i.test(m[0]))
      .map((m) => m[0].match(/\bhref=["']([^"']+\.m?js)["']/i)?.[1])
      .filter(Boolean)
      .map(normalizeAssetPath)
      .filter(Boolean);
    const entryStylesheets = [...html.matchAll(/<link\b[^>]*>/gi)]
      .filter((m) => /\brel=["']stylesheet["']/i.test(m[0]))
      .map((m) => m[0].match(/\bhref=["']([^"']+\.css)["']/i)?.[1])
      .filter(Boolean)
      .map(normalizeAssetPath)
      .filter(Boolean);
    const initialScripts = [...new Set([...entryScripts, ...preloadScripts])];
    const expectedEntryAssets = [...new Set([...initialScripts, ...entryStylesheets])].sort();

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
      'assets/dinnerPresets-',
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

    // Non-cooking lazy views and global search must not transitively import the full recipes chunk.
    const staticImportsByChunk = new Map();
    for (const relPath of jsChunks) {
      const source = readFileSync(join(outDir, relPath), 'utf8');
      const deps = new Set();
      for (const match of source.matchAll(/\b(?:import|export)\b[^"';]*?\bfrom\s*["']\.\/([^"']+\.js)["']/g)) {
        deps.add(`assets/${match[1]}`);
      }
      for (const match of source.matchAll(/\bimport\s*["']\.\/([^"']+\.js)["']/g)) {
        deps.add(`assets/${match[1]}`);
      }
      staticImportsByChunk.set(relPath, [...deps]);
    }
    const collectTransitiveStaticImports = (startChunk) => {
      const visited = new Set();
      const stack = [startChunk];
      while (stack.length > 0) {
        const current = stack.pop();
        if (visited.has(current)) continue;
        visited.add(current);
        for (const dep of staticImportsByChunk.get(current) ?? []) {
          stack.push(dep);
        }
      }
      return visited;
    };
    const recipeChunks = new Set(jsChunks.filter((chunk) => chunk.startsWith('assets/recipes-')));
    assert.ok(recipeChunks.size > 0, 'Expected at least one recipes-*.js chunk in dist/assets/');

    for (const nonCookingPrefix of [
      'assets/AtlasView-',
      'assets/PantryView-',
      'assets/ShopView-',
      'assets/KitDetailView-',
      'assets/PartnersView-',
      'assets/CommandPaletteModal-',
    ]) {
      const chunk = jsChunks.find((candidate) => candidate.startsWith(nonCookingPrefix));
      assert.ok(chunk, `Expected emitted JS chunk starting with ${nonCookingPrefix}`);
      const closure = collectTransitiveStaticImports(chunk);
      const importedRecipes = [...closure].filter((dep) => recipeChunks.has(dep));
      assert.deepEqual(
        importedRecipes,
        [],
        `Non-cooking chunk ${chunk} must not transitively import recipes chunks (${importedRecipes.join(', ')})`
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
    const expectedLazyAssets = emittedAssets.filter((asset) => !expectedEntryAssets.includes(asset));
    assert.deepEqual(
      snapshot.entryAssets,
      expectedEntryAssets,
      'sw.js BUILD.entryAssets must match only the initial entry assets referenced by index.html'
    );
    assert.deepEqual(
      snapshot.lazyAssets,
      expectedLazyAssets,
      'sw.js BUILD.lazyAssets must contain all remaining emitted split JS and CSS chunks'
    );
    const overlap = snapshot.entryAssets.filter((asset) => snapshot.lazyAssets.includes(asset));
    assert.deepEqual(overlap, [], 'BUILD.entryAssets and BUILD.lazyAssets must be disjoint');
    assert.deepEqual(
      [...snapshot.entryAssets, ...snapshot.lazyAssets].sort(),
      emittedAssets,
      'disjoint union of BUILD.entryAssets and BUILD.lazyAssets must equal all emitted assets'
    );
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});
