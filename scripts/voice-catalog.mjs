import { createHash } from 'node:crypto';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

/**
 * Computes a short, deterministic SHA-256 hash of a clip's canonical spoken text
 * plus optional phonetic guide. Stored in public/audio/manifest.json (`hashes`) so
 * edited recipes, terms, or pronunciation guides automatically register as outdated
 * in `npm run voices:coverage` and regenerate on the next delta sync.
 */
export function hashVoiceText(text, pronunciationHint = '') {
  const normalizedText = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  const normalizedHint = String(pronunciationHint || '')
    .replace(/\s+/g, ' ')
    .trim();
  const payload = normalizedHint ? `${normalizedText} || ${normalizedHint}` : normalizedText;
  return createHash('sha256').update(payload).digest('hex').slice(0, 12);
}

const LANGUAGE_TAG_TOKEN =
  '(?:Twi|Ga|Ewe|Fante|Hausa|Dagbani|Gurune|Frafra|Nzema|Ahanta|Akan|Northern|National|Coastal|Southern|Volta|Ashanti|Accra)';
const LANGUAGE_TAG_PAREN_RE = new RegExp(
  `\\s*\\(${LANGUAGE_TAG_TOKEN}(?:\\s*(?:&|\\/|,)\\s*${LANGUAGE_TAG_TOKEN})*\\)`,
  'gi'
);

/**
 * Removes parenthetical language attribution labels like "(Ga)", "(Fante)", "(Twi)",
 * or "(Ga & Ewe)" before TTS so Gemini speaks only the dish or ingredient names.
 */
export function stripLanguageParentheticals(text) {
  return String(text || '')
    .replace(LANGUAGE_TAG_PAREN_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts unique "Term = phonetic" guidance hints for Ghanaian culinary terms present
 * in spoken text using the canonical `GHANAIAN_PHONETIC_MAP`. Consumes longer multi-word
 * matches first so compounds like "Fetri Detsi" or "Kpakpo Shito" are not duplicated.
 */
export function extractPhoneticHintsFromMap(text, phoneticMap) {
  const source = String(text || '');
  if (!source.trim() || !Array.isArray(phoneticMap)) return '';
  let working = source;
  const seenTerms = new Set();
  const hints = [];

  for (const [pattern, spoken] of phoneticMap) {
    const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
    const matcher = new RegExp(pattern.source, flags);
    let matched = false;
    working = working.replace(matcher, (match) => {
      matched = true;
      const key = match.trim().toLowerCase();
      if (!seenTerms.has(key)) {
        seenTerms.add(key);
        hints.push(`${match.trim()} = ${spoken}`);
      }
      return ' '.repeat(match.length);
    });
    if (matched && hints.length >= 12) break;
  }

  return hints.join('; ');
}

/**
 * Builds a batch-level `speechMetadata.style` prompt that preserves per-item Ghanaian
 * pronunciation hints and language context without causing Gemini TTS to speak the guide aloud.
 */
export function buildBatchStylePrompt(kind, items) {
  if (kind === 'pronunciation') {
    const base =
      'Warm Ghanaian chef clearly pronouncing each Ghanaian dish name, ingredient, or greeting one at a time, pausing quietly for two full seconds between each item. Pronounce Ghanaian vowels pure and unglided: e as pure close-mid /e/ (no heavy English -ay glide), ɔ as rounded open-o /ɔ/ (like British "saw", never unrounded "ah"), and u as pure /u/. Follow the silent pronunciation guide below without ever reading the guide, brackets, or language labels aloud.';
    const guideLines = items
      .filter((item) => item.pronunciationHint || item.language)
      .map((item) => {
        const lang = item.language ? ` [${item.language}]` : '';
        const hint = item.pronunciationHint ? `: ${item.pronunciationHint}` : '';
        return `- ${item.text}${lang}${hint}`;
      });
    return guideLines.length > 0 ? `${base}\nPronunciation guide (silent):\n${guideLines.join('\n')}` : base;
  }

  const base =
    'Warm, calm, encouraging Ghanaian home cook guiding a friend beside the stove. Read each numbered step naturally, and pause quietly for two full seconds between steps.';
  const seenHints = new Set();
  const uniqueHints = [];
  for (const item of items) {
    if (!item.pronunciationHint) continue;
    for (const part of item.pronunciationHint.split(';')) {
      const clean = part.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seenHints.has(key)) {
        seenHints.add(key);
        uniqueHints.push(clean);
      }
    }
  }
  return uniqueHints.length > 0
    ? `${base} Pronounce Ghanaian culinary terms authentically using this silent guide (never read the guide aloud): ${uniqueHints.join('; ')}.`
    : base;
}

/**
 * Sanity-checks aligned batch audio segment durations before slicing MP3s to disk.
 * Prevents transient alignment fallbacks (e.g. DP fallback during Gemini 503) from
 * overwriting packaged steps with truncated (<3.2s) or merged (>48s / >2.5x expected) audio.
 */
export function validateBatchSegments(kind, items, segments) {
  if (!Array.isArray(segments) || segments.length !== items.length) {
    throw new Error(`Segment count mismatch: expected ${items.length}, got ${segments?.length ?? 0}`);
  }
  const minWeight = kind === 'pronunciation' ? 8 : 24;
  const weights = items.map((item) => Math.max(minWeight, String(item.text || item.batchText || '').length));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const durs = segments.map((s) => (typeof s.dur === 'number' ? s.dur : Math.max(0, (s.end || 0) - (s.start || 0))));
  const totalDur = durs.reduce((a, b) => a + b, 0);

  const violations = [];
  for (let i = 0; i < items.length; i += 1) {
    const dur = durs[i];
    const clipId = items[i].clipId || `item-${i}`;
    if (kind === 'step') {
      const expDur = items.length > 1 ? (totalDur * weights[i]) / totalWeight : dur;
      if (dur < 3.2 || dur > 48.0 || (items.length > 1 && (dur < expDur * 0.32 || dur > expDur * 2.5))) {
        violations.push(`${clipId} (${dur.toFixed(2)}s, expected ~${expDur.toFixed(1)}s)`);
      }
    } else if (dur < 0.35 || dur > 9.5) {
      violations.push(`${clipId} (${dur.toFixed(2)}s)`);
    }
  }

  if (violations.length > 0) {
    throw new Error(
      `Refusing to write mis-aligned ${kind} batch (${violations.length} segment(s) out of bounds: ${violations.slice(0, 5).join(', ')}). Cached WAV kept for --reuse-wav.`
    );
  }
}

/**
 * Expands culinary shorthand for natural studio speech while preserving authentic
 * Ghanaian dish spellings (except TTS traps like Gob3 -> Gobɛ, Waakye -> Wah-cheh, Woezɔ -> Wezɔ).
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
    .replace(/\bwaakye\b/gi, 'Wah-cheh')
    .replace(/\bkyinkyinga\b/gi, 'Chichinga')
    .replace(/(?<![\p{L}\p{N}_])w[oò]ez[oɔ]r?(?![\p{L}\p{N}_])/giu, 'Wezɔ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatPronunciationForGemini(rawPhrase) {
  let out = stripLanguageParentheticals(rawPhrase)
    .replace(/\bGob3\s*\(([^)]+)\)/gi, 'Gobɛ, <short pause> $1')
    .replace(/\bgob3\b/gi, 'Gobɛ')
    .replace(/\bTuo Zaafi\s*\(TZ\)/gi, 'Tuo Zaafi')
    .replace(/\bKyinkyinga\s*\/\s*Chichinga\b/gi, 'Chichinga')
    .replace(/\bSuya\s*\/\s*Kyinkyinga Spice\b/gi, 'Suya, <short pause> Chichinga Spice')
    .replace(/\bWaakye\b/gi, 'Wah-cheh')
    .replace(/(?<![\p{L}\p{N}_])w[oò]ez[oɔ]r?(?![\p{L}\p{N}_])/giu, 'Wezɔ')
    .replace(/(?<![\p{L}\p{N}_])Va\s+ɖu\s+nu(?![\p{L}\p{N}_])/giu, 'Va du nu')
    .replace(/\bTsile\b/gi, 'Chee-leh')
    .replace(/\bAtadwe\b/gi, 'Ah-tah-jweh')
    .replace(/\bFio\b/gi, 'Fee-yoh')
    .replace(/\bHwentia\b/gi, 'Shwen-tee-ah')
    .replace(/(?<![\p{L}\p{N}_])Ɛta(?![\p{L}\p{N}_])/giu, 'Eh-tah')
    .replace(/\bKpokpoi\b/gi, 'Kpoh-kpoy')
    .replace(/\bKpekple\b/gi, 'Kpeh-kpleh')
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
      GHANAIAN_PHONETIC_MAP,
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
        textHash: hashVoiceText(item.batchText || item.text, item.pronunciationHint || ''),
      });
    };

    if (scope === 'all' || scope === 'pronunciations') {
      for (const r of recipes) {
        if (!r.localName && !r.pronunciation) continue;
        const phrase = r.localName || r.title;
        const pronunciationHint = r.pronunciation || '';
        enqueue({
          clipId: makeDishClipId(r.id),
          category: 'dish',
          kind: 'pronunciation',
          folder: 'pronunciations',
          language: r.language || 'Ghanaian',
          pronunciationHint,
          text: formatPronunciationForGemini(phrase),
          batchText: formatPronunciationForBatch(phrase),
          style: `Warm Ghanaian chef clearly pronouncing this ${r.language || 'Ghanaian'} dish once, unhurried${pronunciationHint ? `. Phonetic guide: ${pronunciationHint}` : ''}`,
        });
      }

      if (!recipeFilter) {
        for (const region of GHANA_REGIONS) {
          if (!region.greeting) continue;
          const pronunciationHint = region.greeting.pronunciation || '';
          enqueue({
            clipId: makePhraseClipId(region.greeting.phrase),
            category: 'greeting',
            kind: 'pronunciation',
            folder: 'pronunciations',
            language: region.greeting.language || 'Ghanaian',
            pronunciationHint,
            text: formatPronunciationForGemini(region.greeting.phrase),
            batchText: formatPronunciationForBatch(region.greeting.phrase),
            style: `Warm, welcoming Ghanaian host speaking ${region.greeting.language} naturally once, unhurried${pronunciationHint ? `. Phonetic guide: ${pronunciationHint}` : ''}`,
          });
        }

        for (const term of CULINARY_GLOSSARY) {
          const pronunciationHint = term.pronunciation || '';
          enqueue({
            clipId: makePhraseClipId(term.term),
            category: 'glossary',
            kind: 'pronunciation',
            folder: 'pronunciations',
            language: term.language || 'Ghanaian',
            pronunciationHint,
            text: formatPronunciationForGemini(term.term),
            batchText: formatPronunciationForBatch(term.term),
            style: `Warm Ghanaian chef clearly pronouncing this ${term.language} term naturally once, unhurried${pronunciationHint ? `. Phonetic guide: ${pronunciationHint}` : ''}`,
          });
        }

        for (const item of PANTRY_INGREDIENTS) {
          const fallbackIds = getPantryPhraseFallbackIds(item.name, item.localNames);
          if (fallbackIds.some((id) => seen.has(id))) continue;
          const phrase = buildPantrySpeakablePhrase(item);
          const batchText = formatPronunciationForBatch(phrase);
          const pronunciationHint = extractPhoneticHintsFromMap(batchText, GHANAIAN_PHONETIC_MAP);
          enqueue({
            clipId: makePantryClipId(item.id),
            category: 'pantry',
            kind: 'pronunciation',
            folder: 'pronunciations',
            language: 'Ghanaian',
            pronunciationHint,
            text: formatPronunciationForGemini(phrase),
            batchText,
            style: `Warm Ghanaian chef clearly pronouncing this pantry ingredient once, unhurried. Local names: ${item.localNames}${pronunciationHint ? `. Phonetic guide: ${pronunciationHint}` : ''}`,
          });
        }

        enqueue({
          clipId: makePhraseClipId('Dinner is ready to serve.'),
          category: 'cue',
          kind: 'pronunciation',
          folder: 'pronunciations',
          language: 'Ghanaian English & Ewe',
          pronunciationHint: 'Va ɖu nu = VAH doo noo',
          text: 'Dinner is ready to serve. <short pause> Va ɖu nu!',
          batchText: 'Dinner is ready to serve. Va ɖu nu!',
          style:
            'Warm, joyful Ghanaian host announcing dinner is ready at the table. Phonetic guide: Va ɖu nu = VAH doo noo',
        });
        enqueue({
          clipId: makePhraseClipId(DINNER_SERVE_READY_CUE),
          category: 'cue',
          kind: 'pronunciation',
          folder: 'pronunciations',
          language: 'Ghanaian English',
          pronunciationHint: '',
          text: DINNER_SERVE_READY_CUE,
          batchText: DINNER_SERVE_READY_CUE,
          style: 'Warm, grounded Ghanaian host letting the cook know serve time has arrived',
        });
        enqueue({
          clipId: makePhraseClipId(NO_PRESET_TIMER_CUE),
          category: 'cue',
          kind: 'pronunciation',
          folder: 'pronunciations',
          language: 'Ghanaian English',
          pronunciationHint: '',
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
          const batchText = `Step ${idx + 1}: ${cleanTitle}. ${cleanInstruction}`;
          const pronunciationHint = extractPhoneticHintsFromMap(batchText, GHANAIAN_PHONETIC_MAP);
          enqueue({
            clipId: makeStepClipId(r.id, 'scratch', idx),
            category: 'step',
            kind: 'step',
            folder: 'steps',
            pronunciationHint,
            text: `Step ${idx + 1}: ${cleanTitle}. <short pause> ${cleanInstruction}`,
            batchText,
            style: `Warm, calm, encouraging Ghanaian home cook guiding a friend beside the stove, unhurried natural pacing${pronunciationHint ? `. Silent phonetic guide: ${pronunciationHint}` : ''}`,
          });
        });

        if (r.kitMode && Array.isArray(r.kitMode.expressSteps)) {
          r.kitMode.expressSteps.forEach((step, idx) => {
            const cleanTitle = cleanStepTextForGemini(step.title);
            const cleanInstruction = cleanStepTextForGemini(step.instruction);
            const batchText = `Step ${idx + 1}: ${cleanTitle}. ${cleanInstruction}`;
            const pronunciationHint = extractPhoneticHintsFromMap(batchText, GHANAIAN_PHONETIC_MAP);
            enqueue({
              clipId: makeStepClipId(r.id, 'kit', idx),
              category: 'step',
              kind: 'step',
              folder: 'steps',
              pronunciationHint,
              text: `Step ${idx + 1}: ${cleanTitle}. <short pause> ${cleanInstruction}`,
              batchText,
              style: `Warm, calm, encouraging Ghanaian home cook guiding a friend cooking a Va Dunu meal kit, natural unhurried cadence${pronunciationHint ? `. Silent phonetic guide: ${pronunciationHint}` : ''}`,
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

export function evaluateVoiceCoverage(catalog, manifest, audioRoot, fullCatalog = catalog) {
  const manifestClips = manifest?.clips || {};
  const manifestHashes = manifest?.hashes || {};
  const expectedIds = new Set(fullCatalog.map((item) => item.clipId));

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
