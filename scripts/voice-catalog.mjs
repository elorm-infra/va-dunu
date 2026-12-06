import { createHash } from 'node:crypto';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

/**
 * Computes a short, deterministic SHA-256 hash of a clip's canonical spoken text.
 * Stored in public/audio/manifest.json (`hashes`) so edited recipes or terms
 * automatically register as outdated in `npm run voices:coverage` and regenerate
 * on the next delta sync without manual tracking.
 */
export function hashVoiceText(text) {
  const normalized = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return createHash('sha256').update(normalized).digest('hex').slice(0, 12);
}

/**
 * Expands culinary shorthand for natural studio speech while preserving authentic
 * Ghanaian dish spellings (except edge cases like Gob3 -> Gobɛ and Waakye -> Wah-chay).
 */
export function cleanStepTextForGemini(text) {
  return String(text || '')
    .replace(/(\d+)\s*°\s*F\b/gi, '$1 degrees Fahrenheit')
    .replace(/(\d+)\s*°\s*C\b/gi, '$1 degrees Celsius')
    .replace(/\b(\d+)\s*[–-]\s*(\d+)\s*(min|mins|minutes)\b/gi, '$1 to $2 minutes')
    .replace(/\b(\d+)\s*[–-]\s*(\d+)\s*(hrs?|hours?)\b/gi, '$1 to $2 hours')
    .replace(/\b(\d+(?:\.\d+)?)\s*tbsp\.?\b/gi, '$1 tablespoons')
    .replace(/\b(\d+(?:\.\d+)?)\s*tsp\.?\b/gi, '$1 teaspoons')
    .replace(/\b(\d+(?:\.\d+)?)\s*qt\.?\b/gi, '$1 quarts')
    .replace(/\b(\d+(?:\.\d+)?)\s*oz\.?\b/gi, '$1 ounces')
    .replace(/\b(\d+(?:\.\d+)?)\s*lbs?\.?\b/gi, '$1 pounds')
    .replace(/\b(\d+(?:\.\d+)?)\s*mins?\b/gi, '$1 minutes')
    .replace(/\b1\/2\b/g, 'half')
    .replace(/\b1\/4\b/g, 'quarter')
    .replace(/\b3\/4\b/g, 'three quarters')
    .replace(/\b1\/3\b/g, 'one third')
    .replace(/\b2\/3\b/g, 'two thirds')
    .replace(/½/g, ' half ')
    .replace(/¼/g, ' quarter ')
    .replace(/¾/g, ' three quarters ')
    .replace(/⅓/g, ' one third ')
    .replace(/⅔/g, ' two thirds ')
    .replace(/\bgob3\b/gi, 'Gobɛ')
    .replace(/\bwaakye\b/gi, 'Wah-chay')
    .replace(/\bkyinkyinga\b/gi, 'Chichinga')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatPronunciationForGemini(rawPhrase) {
  let out = String(rawPhrase || '')
    .replace(/\bGob3\s*\(([^)]+)\)/gi, 'Gobɛ, <short pause> $1')
    .replace(/\bgob3\b/gi, 'Gobɛ')
    .replace(/\bTuo Zaafi\s*\(TZ\)/gi, 'Tuo Zaafi')
    .replace(/\bKyinkyinga\s*\/\s*Chichinga\b/gi, 'Chichinga')
    .replace(/\bSuya\s*\/\s*Kyinkyinga Spice\b/gi, 'Suya, <short pause> Chichinga Spice')
    .replace(/\bWaakye\b/gi, 'Wah-chay')
    .replace(/\s*\/\s*/g, ', <short pause> ')
    .replace(/\s*·\s*/g, ', <short pause> ')
    .replace(/\s+/g, ' ')
    .trim();

  if (out && !/[.!?]$/.test(out)) {
    out = `${out}.`;
  }
  return out;
}

export function formatPronunciationForBatch(rawPhrase) {
  return formatPronunciationForGemini(rawPhrase)
    .replace(/,\s*<short pause>\s*/g, ', ')
    .replace(/<short pause>/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildPantrySpeakablePhrase(item) {
  const localLead = item.localNames
    .split(',')[0]
    ?.replace(/\([^)]*\)/g, '')
    .split('/')[0]
    ?.trim();
  return localLead && !item.name.toLowerCase().includes(localLead.toLowerCase())
    ? `${item.name}, ${localLead}`
    : item.name;
}

/**
 * Loads the canonical Va Dunu voice catalog directly from `@va-dunu/core`.
 * Every clip entry includes a deterministic `textHash` so coverage checks and
 * delta synthesis stay in lockstep across both single-clip and batch generators.
 */
export async function buildVoiceCatalog(options = {}) {
  const scope = options.scope || 'all';
  const recipeFilter = options.recipe ? String(options.recipe).toUpperCase() : '';
  const prioritizeKits = Boolean(options.prioritizeKits);

  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    logLevel: 'error',
  });

  try {
    const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
    const {
      ALL_RECIPES,
      GHANA_REGIONS,
      CULINARY_GLOSSARY,
      PANTRY_INGREDIENTS,
      DINNER_SERVE_READY_CUE,
      NO_PRESET_TIMER_CUE,
      getPantryPhraseFallbackIds,
      makeDishClipId,
      makePantryClipId,
      makePhraseClipId,
      makeStepClipId,
    } = core;

    const baseRecipes = recipeFilter
      ? ALL_RECIPES.filter((r) => r.id.toUpperCase() === recipeFilter)
      : ALL_RECIPES;
    const recipes = prioritizeKits
      ? [...baseRecipes.filter((r) => Boolean(r.kitMode)), ...baseRecipes.filter((r) => !r.kitMode)]
      : baseRecipes;

    const items = [];
    const seen = new Set();

    const enqueue = (item) => {
      if (seen.has(item.clipId)) return;
      seen.add(item.clipId);
      items.push({
        ...item,
        textHash: hashVoiceText(item.batchText || item.text),
      });
    };

    if (scope === 'all' || scope === 'pronunciations') {
      for (const r of recipes) {
        if (!r.localName && !r.pronunciation) continue;
        const phrase = r.localName || r.title;
        enqueue({
          clipId: makeDishClipId(r.id),
          category: 'dish',
          kind: 'pronunciation',
          folder: 'pronunciations',
          text: formatPronunciationForGemini(phrase),
          batchText: formatPronunciationForBatch(phrase),
          style: `Warm Ghanaian chef clearly pronouncing this ${r.language || 'Ghanaian'} dish once, unhurried${r.pronunciation ? `. Phonetic guide: ${r.pronunciation}` : ''}`,
        });
      }

      if (!recipeFilter) {
        for (const region of GHANA_REGIONS) {
          if (!region.greeting) continue;
          enqueue({
            clipId: makePhraseClipId(region.greeting.phrase),
            category: 'greeting',
            kind: 'pronunciation',
            folder: 'pronunciations',
            text: formatPronunciationForGemini(region.greeting.phrase),
            batchText: formatPronunciationForBatch(region.greeting.phrase),
            style: `Warm, welcoming Ghanaian host speaking ${region.greeting.language} naturally once, unhurried. Phonetic guide: ${region.greeting.pronunciation}`,
          });
        }

        for (const term of CULINARY_GLOSSARY) {
          enqueue({
            clipId: makePhraseClipId(term.term),
            category: 'glossary',
            kind: 'pronunciation',
            folder: 'pronunciations',
            text: formatPronunciationForGemini(term.term),
            batchText: formatPronunciationForBatch(term.term),
            style: `Warm Ghanaian chef clearly pronouncing this ${term.language} term naturally once, unhurried. Phonetic guide: ${term.pronunciation}`,
          });
        }

        for (const item of PANTRY_INGREDIENTS) {
          const fallbackIds = getPantryPhraseFallbackIds(item.name, item.localNames);
          if (fallbackIds.some((id) => seen.has(id))) continue;
          const phrase = buildPantrySpeakablePhrase(item);
          enqueue({
            clipId: makePantryClipId(item.id),
            category: 'pantry',
            kind: 'pronunciation',
            folder: 'pronunciations',
            text: formatPronunciationForGemini(phrase),
            batchText: formatPronunciationForBatch(phrase),
            style: `Warm Ghanaian chef clearly pronouncing this pantry ingredient once, unhurried. Local names: ${item.localNames}`,
          });
        }

        enqueue({
          clipId: makePhraseClipId('Dinner is ready to serve.'),
          category: 'cue',
          kind: 'pronunciation',
          folder: 'pronunciations',
          text: 'Dinner is ready to serve. <short pause> Va ɖu nu!',
          batchText: 'Dinner is ready to serve. Va ɖu nu!',
          style: 'Warm, joyful Ghanaian host announcing dinner is ready at the table',
        });
        enqueue({
          clipId: makePhraseClipId(DINNER_SERVE_READY_CUE),
          category: 'cue',
          kind: 'pronunciation',
          folder: 'pronunciations',
          text: DINNER_SERVE_READY_CUE,
          batchText: DINNER_SERVE_READY_CUE,
          style: 'Warm, grounded Ghanaian host letting the cook know serve time has arrived',
        });
        enqueue({
          clipId: makePhraseClipId(NO_PRESET_TIMER_CUE),
          category: 'cue',
          kind: 'pronunciation',
          folder: 'pronunciations',
          text: NO_PRESET_TIMER_CUE,
          batchText: NO_PRESET_TIMER_CUE,
          style: 'Calm, helpful Ghanaian home cook guiding beside the stove',
        });
      }
    }

    if (scope === 'all' || scope === 'steps') {
      for (const r of recipes) {
        r.method.forEach((step, idx) => {
          const cleanTitle = cleanStepTextForGemini(step.title);
          const cleanInstruction = cleanStepTextForGemini(step.instruction);
          enqueue({
            clipId: makeStepClipId(r.id, 'scratch', idx),
            category: 'step',
            kind: 'step',
            folder: 'steps',
            text: `Step ${idx + 1}: ${cleanTitle}. <short pause> ${cleanInstruction}`,
            batchText: `Step ${idx + 1}: ${cleanTitle}. ${cleanInstruction}`,
            style: 'Warm, calm, encouraging Ghanaian home cook guiding a friend beside the stove, unhurried natural pacing',
          });
        });

        if (r.kitMode && Array.isArray(r.kitMode.expressSteps)) {
          r.kitMode.expressSteps.forEach((step, idx) => {
            const cleanTitle = cleanStepTextForGemini(step.title);
            const cleanInstruction = cleanStepTextForGemini(step.instruction);
            enqueue({
              clipId: makeStepClipId(r.id, 'kit', idx),
              category: 'step',
              kind: 'step',
              folder: 'steps',
              text: `Step ${idx + 1}: ${cleanTitle}. <short pause> ${cleanInstruction}`,
              batchText: `Step ${idx + 1}: ${cleanTitle}. ${cleanInstruction}`,
              style: 'Warm, calm, encouraging Ghanaian home cook guiding a friend cooking a Va Dunu meal kit, natural unhurried cadence',
            });
          });
        }
      }
    }

    return items;
  } finally {
    await vite.close();
  }
}

/**
 * Returns true if a clip is missing on disk or its recorded textHash differs
 * from the current catalog textHash.
 */
export function clipNeedsGeneration(item, manifest, audioRoot, resume = true) {
  if (!resume) return true;
  const rel = manifest?.clips?.[item.clipId];
  if (!rel || !existsSync(join(audioRoot, rel))) return true;
  const recordedHash = manifest?.hashes?.[item.clipId];
  if (recordedHash && recordedHash !== item.textHash) return true;
  return false;
}

export function evaluateVoiceCoverage(catalog, manifest, audioRoot) {
  const manifestClips = manifest?.clips || {};
  const manifestHashes = manifest?.hashes || {};
  const expectedIds = new Set(catalog.map((item) => item.clipId));

  const present = [];
  const missing = [];
  const outdated = [];

  for (const item of catalog) {
    const rel = manifestClips[item.clipId];
    const hasFile = Boolean(rel && existsSync(join(audioRoot, rel)));
    if (!hasFile) {
      missing.push(item);
      continue;
    }
    const recordedHash = manifestHashes[item.clipId];
    if (recordedHash && recordedHash !== item.textHash) {
      outdated.push(item);
      continue;
    }
    present.push(item);
  }

  const missingSafety = [...missing, ...outdated].filter((item) => /-safety-v\d+$/.test(item.clipId));
  const staleKeys = Object.keys(manifestClips).filter((key) => !expectedIds.has(key));

  return {
    total: catalog.length,
    present,
    missing,
    outdated,
    missingSafety,
    staleKeys,
  };
}

const PRUNABLE_SUBDIRS = ['pronunciations', 'steps'];

/**
 * Removes manifest entries and orphaned MP3/WAV files under `pronunciations/` and `steps/`
 * that are no longer referenced by the full canonical voice catalog.
 *
 * Always pass the FULL (`scope: 'all'`, unfiltered) catalog so partial runs cannot prune
 * valid clips from other scopes.
 */
export function pruneStaleClips(fullCatalog, manifest, audioRoot, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const expectedIds = new Set(fullCatalog.map((item) => item.clipId));
  const manifestClips = manifest.clips || {};
  const manifestHashes = manifest.hashes || {};

  const activeRelPaths = new Set();
  for (const [clipId, relPath] of Object.entries(manifestClips)) {
    if (expectedIds.has(clipId) && typeof relPath === 'string' && relPath) {
      activeRelPaths.add(relPath);
    }
  }

  const prunedKeys = [];
  const prunedFilesSet = new Set();
  const isSafeAudioRelPath = (relPath) =>
    typeof relPath === 'string' &&
    PRUNABLE_SUBDIRS.some((dir) => relPath.startsWith(`${dir}/`)) &&
    !relPath.includes('..') &&
    /\.(mp3|wav)$/i.test(relPath);

  const allManifestKeys = new Set([
    ...Object.keys(manifestClips),
    ...Object.keys(manifestHashes),
  ]);

  for (const key of allManifestKeys) {
    if (expectedIds.has(key)) continue;
    prunedKeys.push(key);
    const relPath = manifestClips[key];
    if (!dryRun) {
      delete manifestClips[key];
      delete manifestHashes[key];
    }
    if (isSafeAudioRelPath(relPath) && !activeRelPaths.has(relPath)) {
      const fullPath = join(audioRoot, relPath);
      if (existsSync(fullPath)) {
        prunedFilesSet.add(relPath);
        if (!dryRun) {
          rmSync(fullPath, { force: true });
        }
      }
    }
  }

  for (const subdir of PRUNABLE_SUBDIRS) {
    const dirPath = join(audioRoot, subdir);
    if (!existsSync(dirPath)) continue;
    for (const entry of readdirSync(dirPath)) {
      const relPath = `${subdir}/${entry}`;
      if (!isSafeAudioRelPath(relPath) || activeRelPaths.has(relPath)) continue;
      prunedFilesSet.add(relPath);
      if (!dryRun) {
        rmSync(join(audioRoot, relPath), { force: true });
      }
    }
  }

  return {
    prunedKeys: prunedKeys.sort(),
    prunedFiles: [...prunedFilesSet].sort(),
  };
}
