import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const MAX_INITIAL_ENTRY_RAW_BYTES = 500_000;
const MAX_INITIAL_ENTRY_GZIP_BYTES = 140_000;
const MAX_INITIAL_ENTRY_CSS_RAW_BYTES = 85_000;
const MAX_INITIAL_ENTRY_CSS_GZIP_BYTES = 16_000;
const MAX_PARTNERS_VIEW_RAW_BYTES = 85_000;
const MAX_PARTNERS_VIEW_GZIP_BYTES = 25_000;
const MAX_PARTNERS_VIEW_CSS_RAW_BYTES = 22_000;
const MAX_PARTNERS_VIEW_CSS_GZIP_BYTES = 5_000;
const ASSET_NAME_PATTERN = /^assets\/[A-Za-z0-9_-]+\.(?:m?js|css)$/;
const VITE_BIN = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const FORBIDDEN_LAZY_CSS_SELECTORS = [
  '.live-clock-deck',
  '.gantt-phase-bar',
  '.clock-ros-',
  '.hosting-hero-band',
  '.hosting-workbench',
  '.hosting-playbook-',
  '.atlas-stage-grid',
  '.atlas-map-plate',
  '.atlas-glossary-',
  '.voice-copilot-bar',
  '.sensory-dial-panel',
  '.acoustic-wave',
  '.cook-ring-card',
  '.recipe-specs-grid',
  '.method-list',
  '.step-checkpoint',
  '.two-basket-grid',
  '.retail-pack-list',
  '.retail-pack-row',
  '.grocery-saved-bar',
  '.va-dunu-shopping-dialog',
  '.timer-dock-pill',
];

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
    assert.ok(entryStylesheets.length > 0, 'Expected at least one initial CSS entry stylesheet in index.html');

    let totalRawBytes = 0;
    let totalGzipBytes = 0;
    let entryJsSource = '';
    for (const relPath of initialScripts) {
      const content = readFileSync(join(outDir, relPath));
      totalRawBytes += content.length;
      totalGzipBytes += gzipSync(content, { level: 9 }).length;
      entryJsSource += content.toString('utf8');
    }

    let totalCssRawBytes = 0;
    let totalCssGzipBytes = 0;
    let entryCssSource = '';
    for (const relPath of entryStylesheets) {
      const content = readFileSync(join(outDir, relPath));
      totalCssRawBytes += content.length;
      totalCssGzipBytes += gzipSync(content, { level: 9 }).length;
      entryCssSource += content.toString('utf8');
    }

    assert.ok(
      totalRawBytes < MAX_INITIAL_ENTRY_RAW_BYTES,
      `Initial web JS entry raw size ${totalRawBytes} bytes must stay under Vite's ${MAX_INITIAL_ENTRY_RAW_BYTES} byte limit`
    );

    assert.ok(
      totalGzipBytes <= MAX_INITIAL_ENTRY_GZIP_BYTES,
      `Initial web JS entry gzip-9 size ${totalGzipBytes} bytes exceeds budget of ${MAX_INITIAL_ENTRY_GZIP_BYTES} bytes`
    );

    assert.ok(
      totalCssRawBytes < MAX_INITIAL_ENTRY_CSS_RAW_BYTES,
      `Initial web CSS entry raw size ${totalCssRawBytes} bytes must stay under ${MAX_INITIAL_ENTRY_CSS_RAW_BYTES} bytes`
    );

    assert.ok(
      totalCssGzipBytes < MAX_INITIAL_ENTRY_CSS_GZIP_BYTES,
      `Initial web CSS entry gzip-9 size ${totalCssGzipBytes} bytes must stay under ${MAX_INITIAL_ENTRY_CSS_GZIP_BYTES} bytes`
    );

    // Deferred route and dock CSS must stay out of the entry stylesheet.
    for (const forbiddenSelector of FORBIDDEN_LAZY_CSS_SELECTORS) {
      assert.equal(
        entryCssSource.includes(forbiddenSelector),
        false,
        `Initial entry CSS must not bundle deferred selector "${forbiddenSelector}"`
      );
    }

    // Full recipe bodies, atlas/geography data, voice playback, and lazy dock/timer UI must stay out of the entry chunk.
    for (const forbiddenInEntry of [
      'holdingAndStorage',
      'Northern & Savannah Belt',
      'Ghana Statistical Service',
      'manifest.json',
      'Preview bag and fresh grocery list',
      'Active kitchen timers',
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
    const cssChunks = emittedAssets.filter((path) => path.endsWith('.css'));

    for (const expectedCssPrefix of [
      'assets/AtlasView-',
      'assets/CookModeOverlay-',
      'assets/DinnerClockView-',
      'assets/GroceryOrderModal-',
      'assets/PartnersView-',
      'assets/RecipeDetailView-',
    ]) {
      assert.ok(
        cssChunks.some((chunk) => chunk.startsWith(expectedCssPrefix)),
        `Expected split lazy CSS chunk starting with ${expectedCssPrefix}, found: ${cssChunks.join(', ')}`
      );
      assert.equal(
        entryStylesheets.some((chunk) => chunk.startsWith(expectedCssPrefix)),
        false,
        `Expected ${expectedCssPrefix} CSS chunk to remain a non-entry lazy chunk`
      );
    }

    // Secondary routes, modals, and heavy data modules must be split into separate chunks.
    for (const expectedPrefix of [
      'assets/AtlasView-',
      'assets/BoxScannerModal-',
      'assets/CommandPaletteModal-',
      'assets/CookModeOverlay-',
      'assets/DinnerClockView-',
      'assets/GroceryOrderModal-',
      'assets/KitDetailView-',
      'assets/KitchenDock-',
      'assets/KitchenTimerDock-',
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

    // Production builds must not emit a HostingPilot chunk or bundle pilot code/styles into PartnersView.
    assert.equal(
      emittedAssets.some((asset) => asset.startsWith('assets/HostingPilot-')),
      false,
      `Production build must not emit an assets/HostingPilot-* chunk, found: ${emittedAssets.join(', ')}`
    );

    const partnersJsChunk = jsChunks.find((chunk) => chunk.startsWith('assets/PartnersView-'));
    const partnersCssChunk = emittedAssets.find(
      (asset) => asset.startsWith('assets/PartnersView-') && asset.endsWith('.css')
    );
    assert.ok(partnersJsChunk, 'Expected a split PartnersView JS chunk');
    assert.ok(partnersCssChunk, 'Expected a split PartnersView CSS chunk');

    const partnersJsBuf = readFileSync(join(outDir, partnersJsChunk));
    const partnersJsGzip = gzipSync(partnersJsBuf, { level: 9 }).length;
    assert.ok(
      partnersJsBuf.length <= MAX_PARTNERS_VIEW_RAW_BYTES,
      `Production ${partnersJsChunk} raw size ${partnersJsBuf.length} bytes exceeds ceiling of ${MAX_PARTNERS_VIEW_RAW_BYTES} bytes`
    );
    assert.ok(
      partnersJsGzip <= MAX_PARTNERS_VIEW_GZIP_BYTES,
      `Production ${partnersJsChunk} gzip-9 size ${partnersJsGzip} bytes exceeds ceiling of ${MAX_PARTNERS_VIEW_GZIP_BYTES} bytes`
    );
    const partnersJsSource = partnersJsBuf.toString('utf8');
    for (const forbiddenInPartnersJs of [
      'VA DUNU · INVITATION ONLY',
      'anlqytozkwxhhyugffns.supabase.co',
      '/auth/v1/token',
      '/api/hosting/v1',
      'HostingRequestWorkspace',
      'ProfessionalOnboarding',
    ]) {
      assert.equal(
        partnersJsSource.includes(forbiddenInPartnersJs),
        false,
        `Production ${partnersJsChunk} must not bundle pilot string "${forbiddenInPartnersJs}"`
      );
    }

    const partnersCssBuf = readFileSync(join(outDir, partnersCssChunk));
    const partnersCssGzip = gzipSync(partnersCssBuf, { level: 9 }).length;
    assert.ok(
      partnersCssBuf.length <= MAX_PARTNERS_VIEW_CSS_RAW_BYTES,
      `Production ${partnersCssChunk} raw size ${partnersCssBuf.length} bytes exceeds ceiling of ${MAX_PARTNERS_VIEW_CSS_RAW_BYTES} bytes`
    );
    assert.ok(
      partnersCssGzip <= MAX_PARTNERS_VIEW_CSS_GZIP_BYTES,
      `Production ${partnersCssChunk} gzip-9 size ${partnersCssGzip} bytes exceeds ceiling of ${MAX_PARTNERS_VIEW_CSS_GZIP_BYTES} bytes`
    );
    const partnersCssSource = partnersCssBuf.toString('utf8');
    for (const forbiddenInPartnersCss of ['.hosting-ws-workspace', '.hosting-ws-card']) {
      assert.equal(
        partnersCssSource.includes(forbiddenInPartnersCss),
        false,
        `Production ${partnersCssChunk} must not bundle pilot CSS selector "${forbiddenInPartnersCss}"`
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
    assert.equal(
      snapshot.lazyAssets.some((asset) => asset.startsWith('assets/HostingPilot-')),
      false,
      'sw.js BUILD.lazyAssets must not contain any HostingPilot asset in production'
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

test('invited preview build emits HostingPilot as a separate lazy chunk without bloating PartnersView', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'va-dunu-preview-bundle-'));
  try {
    execFileSync(process.execPath, [VITE_BIN, 'build', '--outDir', outDir, '--logLevel', 'silent'], {
      env: {
        ...process.env,
        VERCEL_ENV: 'preview',
        VERCEL_GIT_COMMIT_REF: 'integration/hosting-native-experience',
        VITE_VA_DUNU_HOSTING_PILOT: 'true',
        VERCEL_URL: 'va-dunu-preview.vercel.app',
      },
    });

    const html = readFileSync(join(outDir, 'index.html'), 'utf8');
    const emittedAssets = readdirSync(join(outDir, 'assets'))
      .map((name) => `assets/${name}`)
      .sort();
    const hostingPilotJs = emittedAssets.find(
      (asset) => asset.startsWith('assets/HostingPilot-') && asset.endsWith('.js')
    );
    const hostingPilotCss = emittedAssets.find(
      (asset) => asset.startsWith('assets/HostingPilot-') && asset.endsWith('.css')
    );
    assert.ok(
      hostingPilotJs,
      `Expected invited preview build to emit a split assets/HostingPilot-*.js chunk, found: ${emittedAssets.join(', ')}`
    );
    assert.ok(
      hostingPilotCss,
      `Expected invited preview build to emit a split assets/HostingPilot-*.css chunk, found: ${emittedAssets.join(', ')}`
    );
    assert.equal(
      html.includes(hostingPilotJs),
      false,
      'HostingPilot JS chunk must remain lazy-loaded and not be referenced in index.html'
    );

    const partnersJs = emittedAssets.find(
      (asset) => asset.startsWith('assets/PartnersView-') && asset.endsWith('.js')
    );
    const partnersCss = emittedAssets.find(
      (asset) => asset.startsWith('assets/PartnersView-') && asset.endsWith('.css')
    );
    assert.ok(partnersJs, 'Expected PartnersView JS chunk in preview build');
    assert.ok(partnersCss, 'Expected PartnersView CSS chunk in preview build');
    assert.equal(
      readFileSync(join(outDir, partnersJs), 'utf8').includes('/api/hosting/v1'),
      false,
      'Preview PartnersView JS chunk must keep hosting API client code inside the lazy HostingPilot chunk'
    );
    assert.equal(
      readFileSync(join(outDir, partnersCss), 'utf8').includes('.hosting-ws-workspace'),
      false,
      'Preview PartnersView CSS chunk must keep HostingRequestWorkspace.css inside the lazy HostingPilot chunk'
    );
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});
