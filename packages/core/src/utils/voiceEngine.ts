/**
 * Va Dunu Unified Voice Engine
 * 3-tier zero-robotic-voice playback waterfall:
 *   1. Pre-generated Gemini 3.8 Flash TTS studio clips (public/audio/manifest.json) — $0/mo ongoing
 *   2. Optional live Gemini 3.8 Flash-Lite TTS server route (POST /api/tts, blob-cached in browser)
 *   3. Ranked device neural TTS (Web Speech API / Expo Speech) + Ghanaian phonetic dictionary + natural sentence pacing
 */

export interface VoiceManifest {
  version: number;
  provider: string;
  model?: string;
  voiceLabel?: string;
  generatedAt?: string;
  clips: Record<string, string>;
}

export const DINNER_SERVE_READY_CUE =
  'The planned serving time has arrived. Check each dish before serving.';
export const NO_PRESET_TIMER_CUE = 'This step has no preset timer.';

export interface SpeakOptions {
  /** Deterministic clip ID to match pre-generated Gemini 3.8 audio in public/audio/manifest.json */
  clipId?: string;
  /** Optional secondary deterministic clip IDs to check if clipId is not yet in the audio manifest */
  fallbackClipIds?: readonly string[];
  /** Optional explicit phonetic guide (e.g. "WAH-cheh", "FEH-tree deh-TSEE") for short Ghanaian terms */
  pronunciationHint?: string;
  /** True for short dish/glossary pronunciations (slightly unhurried cadence) */
  isShortPhrase?: boolean;
  /** Optional user-preferred browser SpeechSynthesis voiceURI */
  preferredVoiceURI?: string;
  /** Optional style hint when calling live Gemini TTS */
  style?: string;
  /** Optional Bearer token for authenticated live Gemini TTS requests */
  authToken?: string;
  /** Callback invoked when speech starts */
  onStart?: (source: 'gemini-pack' | 'gemini-live' | 'neural-device') => void;
  /** Callback invoked when speech finishes or stops */
  onEnd?: () => void;
}

export interface VoiceOptionInfo {
  uri: string;
  name: string;
  lang: string;
  tier: 'neural' | 'enhanced' | 'standard';
}

export interface VoiceEngineStatus {
  mode: 'gemini-pack' | 'gemini-live' | 'neural-device';
  label: string;
  clipCount: number;
  selectedVoiceName: string | null;
}

function wordRule(pattern: string, replacement: string): readonly [RegExp, string] {
  return [new RegExp(`(?<![\\p{L}\\p{N}_])(?:${pattern})(?![\\p{L}\\p{N}_])`, 'giu'), replacement];
}

const GHANAIAN_PHONETIC_RULE_SPECS: ReadonlyArray<readonly [string, string]> = [
  // Multi-word hospitality phrases & compounds (ordered before component words)
  ['va\\s*ɖu\\s*nu', 'Vah doo noo'],
  ['va\\s+dunu', 'Vah doo noo'],
  ['[eè]?ɖu\\s*nu\\s+a', 'Eh-doo-noo ah'],
  ['nu[dɖ]u[dɖ]u\\s+bi', 'Noo-doo-doo bee'],
  ['w[oò]ez[oɔ]r?', 'Way-zaw'],
  ['akwaaba', 'Ah-kwah-bah'],
  ['bra\\s+bedzi', 'brah beh-dzee'],
  ['ojekoo', 'Oh-jeh-koh'],
  ['agoo', 'Ah-goh'],
  ['dasuba', 'Dah-soo-bah'],
  ['maraba', 'Mah-rah-bah'],
  ['kpakpo\\s+shito', 'kpah-kpoh shee-taw'],
  ['fetri\\s+detsi', 'feh-tree deh-tsee'],
  ['gboma\\s+detsi', 'gboh-mah deh-tsee'],
  ['ademe\\s+detsi', 'ah-deh-meh deh-tsee'],
  ['de\\s+detsi', 'deh deh-tsee'],
  ['tuo\\s+zaafi', 'too-oh zah-fee'],
  ['omo\\s+tuo', 'oh-moh too-oh'],
  ['angwa\\s+mo', 'ahng-gwah moh'],
  ['gari\\s+f[oɔ]t[oɔ]', 'gah-ree faw-taw'],
  ['yoo\\s+ke\\s+gari|yɔɔ\\s+kɛ\\s+gari', 'yaw keh gah-ree'],
  ['fante\\s+fante', 'fahn-teh fahn-teh'],
  ['abobi\\s+tadi', 'ah-boh-bee tah-dee'],
  ['agbeli\\s+kaklo', 'ah-gbeh-lee kah-kloh'],
  ['ap[oɔ]nkye\\s+nam', 'ah-pawn-cheh nahm'],
  ['banku\\s+ta', 'bahn-koo tah'],
  ['hausa\\s+koko', 'how-sah koh-koh'],
  ['kwahu\\s+nsusuaa', 'kwah-hoo un-soo-soo-ah'],
  ['ami\\s+dz[ĩi]', 'ah-mee dzeen'],
  ['mankani\\s+aŋgba', 'mahn-kah-nee ahng-gbah'],

  // Regional dishes & swallows
  ['waakye', 'wah-cheh'],
  ['shito|shitɔ', 'shee-taw'],
  ['kpakpo', 'kpah-kpoh'],
  ['kelewele', 'keh-leh-weh-leh'],
  ['aprapransa', 'ah-prah-prahn-sah'],
  ['akplidzi', 'ah-kplee-dzee'],
  ['abolo', 'ah-boh-loh'],
  ['abobi', 'ah-boh-bee'],
  ['gboma', 'gboh-mah'],
  ['akyɛkɛ|akyeke', 'ah-cheh-keh'],
  ['attiéké|attieke', 'ah-tyeh-kay'],
  ['tubaani|tubani', 'too-bah-nee'],
  ['kpokpoi', 'kpoh-kpoy'],
  ['kpekple', 'kpeh-kpleh'],
  ['homowo|hɔmɔwɔ', 'haw-maw-waw'],
  ['atadwe', 'ah-tah-jweh'],
  ['kolizɔkpui|kolizokpui', 'koh-lee-zaw-kpwee'],
  ['sa[ɣg]im', 'Sah-ghim'],
  ['sa[ɣg]abo', 'Sah-ghah-boh'],
  ['akple', 'ah-kpleh'],
  ['banku', 'bahn-koo'],
  ['asanka', 'ah-sahn-kah'],
  ['ayewa', 'ah-yeh-wah'],
  ['tapoli', 'tah-poh-lee'],
  ['ɛta', 'eh-tah'],
  ['ab[eɛ]nkwan', 'ah-behn-kwahn'],
  ['nkatenkwan', 'un-kah-ten-kwahn'],
  ['nkrakra', 'un-krah-krah'],
  ['abunuabunu', 'ah-boo-noo-ah-boo-noo'],
  ['ebunuebunu', 'eh-boo-noo-eh-boo-noo'],
  ['nkwan', 'un-kwahn'],
  ['kontomire', 'kohn-toh-mee-reh'],
  ['kyinkyinga', 'chin-ching-gah'],
  ['chichinga', 'chee-ching-gah'],
  ['suya', 'soo-yah'],
  ['bofrot', 'boh-froht'],
  ['t[oɔ]gbei|toogbei', 'taw-gbay'],
  ['sobolo', 'soh-boh-loh'],
  ['bissap', 'bee-sahp'],
  ['zomi', 'zoh-mee'],
  ['dzomi', 'dzoh-mee'],
  ['gob[3eɛ]', 'goh-beh'],
  ['ampesi', 'ahm-peh-see'],
  ['fufuo', 'foo-foo-oh'],
  ['[ɔo]tɔ', 'aw-taw'],
  ['[ɛe]tɔ|etor|eto', 'eh-taw'],
  ['ab[oɔ]mu', 'ah-baw-moo'],
  ['ab[oɔ]m', 'ah-bawm'],
  ['tatale', 'tah-tah-leh'],
  ['koose', 'koh-seh'],
  ['apatram', 'ah-pah-trahm'],
  ['akpa', 'ah-kpah'],
  ['tsile', 'chee-leh'],
  ['akok[oɔ]', 'ah-koh-kaw'],
  ['ap[oɔ]nkye', 'ah-pawn-cheh'],
  ['k[oɔ]mi', 'kaw-mee'],
  ['d[oɔ]kono', 'daw-koh-noh'],
  ['dɔkon', 'daw-kohn'],
  ['fante', 'fahn-teh'],
  ['aflata', 'ah-flah-tah'],
  ['ayoyo', 'ah-yoh-yoh'],
  ['ademe', 'ah-deh-meh'],
  ['detsi', 'deh-tsee'],
  ['fetri', 'feh-tree'],
  ['asaana', 'ah-sah-nah'],
  ['elewonyo', 'eh-leh-woh-nyoh'],
  ['liha', 'lee-hah'],
  ['fio', 'fee-oh'],
  ['lamugin', 'lah-moo-jin'],
  ['lamugee', 'lah-moo-jee'],
  ['emuduro', 'eh-moo-doo-roh'],
  ['brukina', 'broo-kee-nah'],
  ['burkina', 'boor-kee-nah'],
  ['mp[oɔ]t[oɔ][\\s-]?mp[oɔ]t[oɔ]', 'um-paw-tawm-paw-taw'],
  ['kpando', 'kpahn-doh'],

  // Pantry ingredients, aromatics & botanicals
  ['prekese', 'preh-keh-seh'],
  ['xeleti', 'heh-leh-tee'],
  ['hwent[ie]a', 'shwen-tee-ah'],
  ['dawadawa', 'dah-wah-dah-wah'],
  ['kpalgu', 'kpahl-goo'],
  ['momoni', 'moh-moh-nee'],
  ['gari', 'gah-ree'],
  ['nyaadua|nyadwaa', 'nyah-dwah'],
  ['agbitsa', 'ah-gbee-tsah'],
  ['agushie', 'ah-goo-shee'],
  ['akatoa', 'ah-kah-twah'],
  ['koobi', 'koh-bee'],
  ['kanwe', 'kahn-weh'],
  ['akaun', 'ah-kah-oon'],
  ['nsusuaa', 'un-soo-soo-ah'],
  ['abeduru', 'ah-beh-doo-roo'],
  ['famwisa', 'fahm-wee-sah'],
  ['ataku', 'ah-tah-koo'],
  ['awerewa', 'ah-weh-reh-wah'],
  ['wedeaba', 'weh-deh-ah-bah'],
  ['ayiku', 'ah-yee-koo'],
  ['nunum', 'noo-noom'],
  ['dzeviti', 'dzeh-vee-tee'],
  ['esro', 'eh-sroh'],
  ['sulu', 'soo-loo'],
  ['nkuto', 'un-koo-toh'],
  ['yɔkumi', 'yaw-koo-mee'],
  ['kpakahili', 'kpah-kah-hee-lee'],
  ['kokonte', 'koh-kohn-teh'],
  ['agbeliwɔ', 'ah-gbeh-lee-waw'],
  ['sabala', 'sah-bah-lah'],
  ['gyeene', 'jee-neh'],
  ['keta', 'keh-tah'],
  ['nnwa', 'un-wah'],
  ['akakaduro', 'ah-kah-kah-doo-roh'],
  ['nkrawusa', 'un-krah-woo-sah'],
  ['kakaotsofa', 'kah-kah-oh-choh-fah'],
  ['atadi', 'ah-tah-dee'],
  ['mako', 'mah-koh'],
  ['br[oɔ]deɛ|br[oɔ]de', 'braw-deh'],
  ['abladzo', 'ah-blah-dzoh'],
  ['amadaa', 'ah-mah-dah'],
  ['bankye', 'bahn-cheh'],
  ['agbelima', 'ah-gbeh-lee-mah'],
  ['agbeli', 'ah-gbeh-lee'],
  ['duade', 'dwah-deh'],
  ['pona', 'poh-nah'],
  ['bayere', 'bah-yeh-reh'],
  ['y[eɛ]l[eɛ]', 'yeh-leh'],
  ['mankani', 'mahn-kah-nee'],
  ['aŋgba', 'ahng-gbah'],
  ['adua', 'ah-doo-ah'],
  ['ayi', 'ah-yee'],
  ['azi', 'ah-zee'],
  ['nkatie', 'un-kah-tee-eh'],
  ['nkate', 'un-kah-teh'],
  ['mm[oɔ]re', 'um-maw-reh'],
  ['mɔ', 'maw'],
  ['mã', 'mahn'],
  ['ɛmo|emo', 'eh-moh'],
  ['m[oɔ]lu', 'maw-loo'],
  ['omɔ', 'oh-maw'],
  ['nkruma', 'un-kroo-mah'],
  ['ɛŋmɔmi|ŋmɔmi|enmomi', 'eng-maw-mee'],
  ['abɛ', 'ah-beh'],
  ['ŋmɛ|nme', 'ung-meh'],
  ['awio', 'ah-wee-oh'],
  ['ewie', 'eh-wee-eh'],
  ['gero', 'geh-roh'],
  ['ngo', 'un-goh'],
  ['lanhoin', 'lahn-hwehn'],
  ['amane', 'ah-mah-neh'],
  ['adwene', 'ah-jweh-neh'],
  ['afeti', 'ah-feh-tee'],
  ['gbɔlu', 'gbaw-loo'],
  ['bolu', 'boh-loo'],
  ['sesew', 'seh-sew'],
  ['muf[oɔ]', 'moo-faw'],
  ['etso', 'eh-tsoh'],
  ['sɛbɛ', 'seh-beh'],
  ['ahaban', 'ah-hah-bahn'],
];

interface CompiledPhoneticMatcher {
  combinedPattern: RegExp;
  literalReplacements: ReadonlyMap<string, string>;
  fallbackRules: ReadonlyArray<readonly [RegExp, string]>;
}

const LITERAL_RULE_BRANCH_RE = /^[^\\[\]().?*+{}^$|]+$/;

let compiledPhoneticMatcher: CompiledPhoneticMatcher | null = null;
let compiledPhoneticMap: ReadonlyArray<readonly [RegExp, string]> | null = null;

function getCompiledPhoneticMatcher(): CompiledPhoneticMatcher {
  if (!compiledPhoneticMatcher) {
    const literalReplacements = new Map<string, string>();
    const fallbackRules: Array<readonly [RegExp, string]> = [];

    for (const [pattern, replacement] of GHANAIAN_PHONETIC_RULE_SPECS) {
      const branches = pattern.split('|');
      if (branches.every((branch) => LITERAL_RULE_BRANCH_RE.test(branch))) {
        for (const branch of branches) {
          const key = branch.toLowerCase();
          if (!literalReplacements.has(key)) {
            literalReplacements.set(key, replacement);
          }
        }
      } else {
        fallbackRules.push([new RegExp(`^(?:${pattern})$`, 'iu'), replacement]);
      }
    }

    const combinedSource = GHANAIAN_PHONETIC_RULE_SPECS.map(([pattern]) => pattern).join('|');
    compiledPhoneticMatcher = {
      combinedPattern: new RegExp(
        `(?<![\\p{L}\\p{N}_])(?:${combinedSource})(?![\\p{L}\\p{N}_])`,
        'giu'
      ),
      literalReplacements,
      fallbackRules,
    };
  }
  return compiledPhoneticMatcher;
}

function applyPhoneticRules(text: string, lowercaseReplacements: boolean): string {
  const { combinedPattern, literalReplacements, fallbackRules } = getCompiledPhoneticMatcher();
  return text.replace(combinedPattern, (match) => {
    const replacement =
      literalReplacements.get(match.toLowerCase()) ??
      fallbackRules.find(([pattern]) => pattern.test(match))?.[1];
    if (replacement === undefined) return match;
    return lowercaseReplacements ? replacement.toLowerCase() : replacement;
  });
}

/**
 * Lazily compiles the 186 Unicode-aware Ghanaian phonetic RegExp rules on first use
 * so initial page load performs zero RegExp compilation when speech is never invoked.
 */
export function getGhanaianPhoneticMap(): ReadonlyArray<readonly [RegExp, string]> {
  if (!compiledPhoneticMap) {
    compiledPhoneticMap = GHANAIAN_PHONETIC_RULE_SPECS.map(([pattern, replacement]) =>
      wordRule(pattern, replacement)
    );
  }
  return compiledPhoneticMap;
}

/**
 * Curated Ghanaian culinary & hospitality phonetic pronunciation dictionary.
 * Uses Unicode-aware boundaries so extended-Latin Ghanaian letters (ɛ, ɔ, ɖ, ɣ, ŋ, ƒ, ĩ, ã, é)
 * match cleanly and keeps English TTS engines from mangling Ewe, Twi, Fante, Ga, Nzema,
 * Dagbani, Gurune, and Hausa dishes & ingredients.
 *
 * Backed by a lazy Proxy so accessing this export compiles rules on first read.
 */
export const GHANAIAN_PHONETIC_MAP: ReadonlyArray<readonly [RegExp, string]> = new Proxy(
  [] as unknown as ReadonlyArray<readonly [RegExp, string]>,
  {
    get(_target, prop) {
      const map = getGhanaianPhoneticMap();
      const value = Reflect.get(map, prop, map);
      return typeof value === 'function' ? value.bind(map) : value;
    },
    has(_target, prop) {
      return Reflect.has(getGhanaianPhoneticMap(), prop);
    },
  }
);

const ROBOTIC_VOICE_BLOCKLIST = [
  'espeak',
  'compact',
  'fred',
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'good news',
  'hysterical',
  'jester',
  'organ',
  'superstar',
  'trinoids',
  'whisper',
  'wobble',
  'zarvox',
  'microsoft david',
  'microsoft zira',
  'microsoft mark',
];

export function slugifyClipKey(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ɖ/gi, 'd')
    .replace(/ɔ/gi, 'o')
    .replace(/ɛ/gi, 'e')
    .replace(/ɣ/gi, 'g')
    .replace(/ŋ/gi, 'ng')
    .replace(/ƒ/gi, 'f')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

// A changed safety cue must never play an older studio clip. Version the
// individual keys so the current text is read until a new clip is produced.
const REVISED_SAFETY_STEP_CLIPS = new Set([
  'step-VD-001-scratch-7',
  'step-VD-003-scratch-6',
  'step-VD-009-kit-3',
  'step-VD-010-kit-2',
  'step-VD-011-scratch-3',
  'step-VD-014-scratch-1',
  'step-VD-015-scratch-0',
  'step-VD-015-scratch-4',
  'step-VD-015-kit-0',
  'step-VD-015-kit-1',
  'step-VD-015-kit-2',
  'step-VD-015-kit-3',
  'step-VD-016-scratch-3',
  'step-VD-017-scratch-0',
  'step-VD-017-scratch-2',
  'step-VD-018-scratch-0',
  'step-VD-018-scratch-1',
  'step-VD-020-scratch-0',
  'step-VD-020-scratch-3',
  'step-VD-023-scratch-3',
  'step-VD-024-scratch-3',
  'step-VD-024-kit-1',
  'step-VD-025-scratch-3',
  'step-VD-025-kit-1',
  'step-VD-026-scratch-1',
  'step-VD-026-scratch-3',
  'step-VD-031-scratch-1',
  'step-VD-031-scratch-2',
  'step-VD-031-scratch-3',
  'step-VD-031-kit-0',
  'step-VD-031-kit-1',
  'step-VD-032-kit-1',
  'step-VD-034-scratch-0',
  'step-VD-034-scratch-1',
  'step-VD-034-scratch-2',
  'step-VD-042-scratch-0',
  'step-VD-043-scratch-2',
  'step-VD-044-scratch-0',
  'step-VD-044-scratch-1',
  'step-VD-045-scratch-0',
  'step-VD-047-scratch-1',
]);

// Clips revised a second time after a safety-v2 MP3 already existed on disk.
const REVISED_SAFETY_STEP_CLIPS_V3 = new Set([
  'step-VD-031-kit-2',
]);

export function makeStepClipId(recipeId: string, mode: 'scratch' | 'kit', stepIndex: number): string {
  const clipId = `step-${recipeId}-${mode}-${stepIndex}`;
  if (REVISED_SAFETY_STEP_CLIPS_V3.has(clipId)) return `${clipId}-safety-v3`;
  return REVISED_SAFETY_STEP_CLIPS.has(clipId) ? `${clipId}-safety-v2` : clipId;
}

export function makeDishClipId(recipeId: string): string {
  return `dish-${recipeId}`;
}

export function makePhraseClipId(phrase: string): string {
  return `phrase-${slugifyClipKey(phrase)}`;
}

export function makePantryClipId(ingredientId: string): string {
  return `pantry-${ingredientId}`;
}

export function getPantryPhraseFallbackIds(name: string, _localNames: string): string[] {
  // Only derive glossary phrase fallbacks from the primary display `name` (full, parenthetical,
  // or slash tokens, plus leading 2-word Ghanaian compound like "Kpakpo shito" from "Kpakpo shito pepper")
  // so secondary regional synonyms (e.g. "Shito (Ga)" on Scotch bonnet pepper) never hijack an entry
  // to an unrelated condiment clip.
  const nameTokens = name
    .split(/[()/,·]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const nameWithoutTrailingType = name.replace(/\s+(pepper|leaves|seeds|oil|flour|drink)$/i, '').trim();

  const candidates = [name, nameWithoutTrailingType, ...nameTokens]
    .map((part) => part.trim())
    .filter((part) => part.length >= 2 && !/^(twi|ewe|ga|fante|hausa|dagbani|akan|national|northern)$/i.test(part));

  const seen = new Set<string>();
  const ids: string[] = [];
  for (const part of candidates) {
    const id = makePhraseClipId(part);
    if (id !== 'phrase-' && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/**
 * Expands culinary units, temperatures, time ranges, fractions, and dash/middle-dot
 * punctuation into smooth spoken phrasing shared by live fallback TTS and studio clip generation.
 */
export function expandCulinaryShorthand(text: string): string {
  return text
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
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ');
}

/**
 * Converts written recipe instructions or Ghanaian dish names into smooth, speakable prose.
 * Prevents TTS engines from spelling ALL-CAPS pronunciation syllabaries letter-by-letter
 * or reading culinary shorthand ("tbsp", "°F", "1/2") awkwardly.
 */
export function normalizeForSpeech(text: string, pronunciationHint?: string): string {
  // For short pronunciation lookups, prefer the hand-crafted phonetic guide converted to lowercase
  if (pronunciationHint && text.trim().length <= 42) {
    let cleanHint = pronunciationHint
      .split('/')[0] // Speak the primary pronunciation cleanly
      .replace(/\s*·\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    // Prevent English Web Speech engines from spelling out bare syllabic prefixes ("n-", "m-", "mm-")
    cleanHint = cleanHint
      .replace(/(^|[\s,(])n-/g, '$1un-')
      .replace(/(^|[\s,(])m{1,2}-/g, '$1um-');

    // If a hint still references Ghanaian orthography (e.g. "Va ɖu nu"), normalize it cleanly
    cleanHint = applyPhoneticRules(cleanHint, true);

    cleanHint = cleanHint.replace(/\s+/g, ' ').trim();
    if (cleanHint.length > 0) {
      return cleanHint;
    }
  }

  const out = applyPhoneticRules(expandCulinaryShorthand(text), false);

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Splits long instructions into natural sentence-sized chunks so Web Speech API breathes
 * cleanly and avoids Chrome's ~15-second long-utterance cutoff bug.
 */
export function splitIntoNaturalChunks(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= 165) return [cleaned];

  const rawSentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let buffer = '';

  for (const sentence of rawSentences) {
    if (!sentence.trim()) continue;
    if (buffer && `${buffer} ${sentence}`.length > 175) {
      chunks.push(buffer.trim());
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer} ${sentence}` : sentence;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

export interface MinimalSpeechVoice {
  name: string;
  lang: string;
  voiceURI: string;
  localService?: boolean;
  default?: boolean;
}

/**
 * Scores OS/browser voices so neural & enhanced voices win over legacy robotic defaults.
 */
export function scoreWebVoice(voice: MinimalSpeechVoice, preferredVoiceURI?: string): number {
  const nameLower = (voice.name || '').toLowerCase();
  const langLower = (voice.lang || '').toLowerCase();

  if (preferredVoiceURI && voice.voiceURI === preferredVoiceURI) {
    return 1000;
  }

  // Only consider English voices for English/Ghanaian-English recipe narration
  if (!langLower.startsWith('en')) {
    return -500;
  }

  let score = 20;

  if (ROBOTIC_VOICE_BLOCKLIST.some((bad) => nameLower.includes(bad))) {
    score -= 120;
  }

  // Tier S: Modern neural online voices (Edge/Chrome/Android/Azure voices)
  if (nameLower.includes('natural') || nameLower.includes('neural')) {
    score += 105;
  }
  if (
    nameLower.includes('sonia') ||
    nameLower.includes('libby') ||
    nameLower.includes('aria') ||
    nameLower.includes('ezinne') ||
    nameLower.includes('abeo') ||
    nameLower.includes('asilia') ||
    nameLower.includes('jenny')
  ) {
    score += 35;
  }

  // Tier A: Apple Premium / Enhanced voices on macOS & iOS Safari
  if (nameLower.includes('premium')) {
    score += 95;
  } else if (nameLower.includes('enhanced')) {
    score += 82;
  } else if (
    nameLower.includes('ava') ||
    nameLower.includes('zoe') ||
    nameLower.includes('serena') ||
    nameLower.includes('moira') ||
    nameLower.includes('tessa') ||
    nameLower.includes('daniel')
  ) {
    score += 48;
  }

  // Tier B: Chrome's built-in Google cloud voices
  if (nameLower.includes('google uk english female')) {
    score += 86;
  } else if (nameLower.includes('google us english') || nameLower.includes('google uk english male')) {
    score += 76;
  } else if (nameLower.includes('google')) {
    score += 65;
  }

  // Regional accent warmth bonus (Ghanaian/West African/Commonwealth English cadence)
  if (langLower === 'en-gh') score += 45;
  else if (langLower === 'en-ng') score += 38;
  else if (langLower === 'en-ke' || langLower === 'en-za') score += 26;
  else if (langLower === 'en-gb') score += 18;
  else if (langLower === 'en-us') score += 12;
  else if (langLower === 'en-au' || langLower === 'en-ca' || langLower === 'en-ie') score += 10;

  return score;
}

export function pickBestWebVoice<T extends MinimalSpeechVoice>(
  voices: readonly T[],
  preferredVoiceURI?: string
): T | null {
  if (!voices || voices.length === 0) return null;
  let best: T | null = null;
  let bestScore = -999;
  for (const voice of voices) {
    const score = scoreWebVoice(voice, preferredVoiceURI);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return bestScore > -100 ? best : null;
}

// --- Runtime singleton state for Web playback ---
const DEFAULT_LIVE_TTS_TIMEOUT_MS = 8000;
const DEFAULT_MAX_LIVE_BLOB_CACHE = 24;

let audioBaseUrl = './audio';
let apiBaseUrl = '/api';
let liveTtsEnabled = false;
let liveTtsTimeoutMs = DEFAULT_LIVE_TTS_TIMEOUT_MS;
let maxLiveBlobCacheSize = DEFAULT_MAX_LIVE_BLOB_CACHE;
let liveTtsAuthRequired = true;
let authTokenProvider: (() => string | null | undefined | Promise<string | null | undefined>) | null = null;
let preferredVoiceURI: string | undefined;
let manifestCache: VoiceManifest | null = null;
let manifestPromise: Promise<VoiceManifest | null> | null = null;
let activeAudioElement: HTMLAudioElement | null = null;
let activeTtsAbortController: AbortController | null = null;
let playbackGeneration = 0;
const externalSpeechStoppers = new Set<() => void>();
const liveBlobCache = new Map<string, string>();
let voicesReadyHooked = false;

function revokeBlobUrl(url: string): void {
  try {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  } catch {
    // Ignore URL revocation errors
  }
}

function evictExcessLiveBlobs(): void {
  while (liveBlobCache.size > maxLiveBlobCacheSize) {
    const oldestKey = liveBlobCache.keys().next().value;
    if (oldestKey === undefined) break;
    const evictedUrl = liveBlobCache.get(oldestKey);
    liveBlobCache.delete(oldestKey);
    if (evictedUrl) revokeBlobUrl(evictedUrl);
  }
}

function getLiveBlobCacheEntry(key: string): string | undefined {
  const existing = liveBlobCache.get(key);
  if (!existing) return undefined;
  liveBlobCache.delete(key);
  liveBlobCache.set(key, existing);
  return existing;
}

function setLiveBlobCacheEntry(key: string, url: string): void {
  const previous = liveBlobCache.get(key);
  if (previous) {
    liveBlobCache.delete(key);
    if (previous !== url) revokeBlobUrl(previous);
  }
  liveBlobCache.set(key, url);
  evictExcessLiveBlobs();
}

export function clearLiveBlobCache(): void {
  for (const url of liveBlobCache.values()) {
    revokeBlobUrl(url);
  }
  liveBlobCache.clear();
}

export function configureVoiceEngine(options: {
  audioBaseUrl?: string;
  apiBaseUrl?: string;
  liveTtsEnabled?: boolean;
  liveTtsTimeoutMs?: number;
  maxLiveBlobCacheSize?: number;
  liveTtsAuthRequired?: boolean;
  authToken?: string | null;
  getAuthToken?: (() => string | null | undefined | Promise<string | null | undefined>) | null;
  preferredVoiceURI?: string;
}): void {
  if (options.audioBaseUrl !== undefined) {
    audioBaseUrl = options.audioBaseUrl.replace(/\/$/, '');
  }
  if (options.apiBaseUrl !== undefined) {
    apiBaseUrl = options.apiBaseUrl.replace(/\/$/, '');
  }
  if (options.liveTtsEnabled !== undefined) {
    liveTtsEnabled = options.liveTtsEnabled;
  }
  if (options.liveTtsTimeoutMs !== undefined && options.liveTtsTimeoutMs > 0) {
    liveTtsTimeoutMs = options.liveTtsTimeoutMs;
  }
  if (options.maxLiveBlobCacheSize !== undefined && options.maxLiveBlobCacheSize >= 1) {
    maxLiveBlobCacheSize = Math.floor(options.maxLiveBlobCacheSize);
    evictExcessLiveBlobs();
  }
  if (options.liveTtsAuthRequired !== undefined) {
    liveTtsAuthRequired = options.liveTtsAuthRequired;
  }
  if (options.authToken !== undefined) {
    const trimmed = options.authToken ? options.authToken.trim() : '';
    authTokenProvider = trimmed ? () => trimmed : null;
  }
  if (options.getAuthToken !== undefined) {
    authTokenProvider = options.getAuthToken ?? null;
  }
  if (options.preferredVoiceURI !== undefined) {
    preferredVoiceURI = options.preferredVoiceURI || undefined;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (preferredVoiceURI) {
          window.localStorage.setItem('va_dunu_preferred_voice', preferredVoiceURI);
        } else {
          window.localStorage.removeItem('va_dunu_preferred_voice');
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
  }
}

function hydratePreferredVoice(): string | undefined {
  if (preferredVoiceURI) return preferredVoiceURI;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem('va_dunu_preferred_voice');
      if (saved) preferredVoiceURI = saved;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return preferredVoiceURI;
}

function ensureVoicesListener(): void {
  if (voicesReadyHooked || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  voicesReadyHooked = true;
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // Ignore unsupported listeners
  }
}

export function getNaturalWebVoices(): VoiceOptionInfo[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  ensureVoicesListener();
  const voices = window.speechSynthesis.getVoices();
  const ranked = voices
    .map((v) => ({ voice: v, score: scoreWebVoice(v) }))
    .filter((entry) => entry.score > -20)
    .sort((a, b) => b.score - a.score);

  const seen = new Set<string>();
  const result: VoiceOptionInfo[] = [];
  for (const { voice, score } of ranked) {
    if (seen.has(voice.name)) continue;
    seen.add(voice.name);
    result.push({
      uri: voice.voiceURI,
      name: voice.name,
      lang: voice.lang,
      tier: score >= 100 ? 'neural' : score >= 70 ? 'enhanced' : 'standard',
    });
    if (result.length >= 8) break;
  }
  return result;
}

export async function loadVoiceManifest(): Promise<VoiceManifest | null> {
  if (manifestCache) return manifestCache;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  if (manifestPromise) return manifestPromise;

  manifestPromise = fetch(`${audioBaseUrl}/manifest.json`, { cache: 'default' })
    .then(async (res) => {
      if (!res.ok) {
        manifestPromise = null;
        return null;
      }
      const json = (await res.json()) as VoiceManifest;
      if (json && typeof json === 'object' && json.clips && typeof json.clips === 'object') {
        manifestCache = json;
        return json;
      }
      manifestPromise = null;
      return null;
    })
    .catch(() => {
      manifestPromise = null;
      return null;
    });

  return manifestPromise;
}

export function hasStudioClip(clipId: string): boolean {
  return Boolean(clipId && manifestCache?.clips?.[clipId]);
}

export function getVoiceEngineStatus(clipId?: string): VoiceEngineStatus {
  const clipCount = manifestCache ? Object.keys(manifestCache.clips).length : 0;
  const studioReady = clipId ? hasStudioClip(clipId) : clipCount > 0;
  if (studioReady) {
    return {
      mode: 'gemini-pack',
      label: manifestCache?.voiceLabel || 'Va Dunu Studio Voice',
      clipCount,
      selectedVoiceName: manifestCache?.voiceLabel || 'Gemini 3.8 Studio',
    };
  }
  if (liveTtsEnabled && (!liveTtsAuthRequired || Boolean(authTokenProvider))) {
    return {
      mode: 'gemini-live',
      label: 'Va Dunu Studio Voice (Live)',
      clipCount,
      selectedVoiceName: 'Gemini 3.8 Studio',
    };
  }
  let voiceName: string | null = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    ensureVoicesListener();
    const picked = pickBestWebVoice(window.speechSynthesis.getVoices(), hydratePreferredVoice());
    voiceName = picked ? picked.name : null;
  }
  return {
    mode: 'neural-device',
    label: voiceName ? `Device voice · ${voiceName}` : 'Device voice',
    clipCount,
    selectedVoiceName: voiceName,
  };
}

export function registerExternalSpeechStopper(stopper: () => void): () => void {
  externalSpeechStoppers.add(stopper);
  return () => {
    externalSpeechStoppers.delete(stopper);
  };
}

export function stopSpeech(): void {
  playbackGeneration += 1;
  for (const stopper of Array.from(externalSpeechStoppers)) {
    try {
      stopper();
    } catch {
      // Ignore external audio stopper errors so built-in cancellation still runs
    }
  }
  if (activeTtsAbortController) {
    try {
      activeTtsAbortController.abort();
    } catch {
      // Ignore abort errors
    }
    activeTtsAbortController = null;
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore media pause errors
    }
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
}

function playAudioUrl(
  url: string,
  gen: number,
  onStart?: () => void,
  onEnd?: () => void
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      activeAudioElement = audio;
      let settled = false;
      let started = false;

      const notifyStart = () => {
        if (settled || started || gen !== playbackGeneration) return;
        started = true;
        onStart?.();
      };

      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (activeAudioElement === audio) {
          activeAudioElement = null;
        }
        if (ok) onEnd?.();
        resolve(ok);
      };

      audio.onended = () => {
        notifyStart();
        finish(true);
      };
      audio.onerror = () => finish(false);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (gen !== playbackGeneration) {
              audio.pause();
              finish(false);
              return;
            }
            notifyStart();
          })
          .catch(() => finish(false));
      } else {
        notifyStart();
      }
    } catch {
      resolve(false);
    }
  });
}

function speakWithRankedWebVoice(
  spokenText: string,
  gen: number,
  options: SpeakOptions = {}
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return;
  }
  ensureVoicesListener();
  const chunks = splitIntoNaturalChunks(spokenText);
  if (chunks.length === 0) {
    options.onEnd?.();
    return;
  }

  const pref = options.preferredVoiceURI ?? hydratePreferredVoice();
  const voices = window.speechSynthesis.getVoices();
  const chosenVoice = pickBestWebVoice(voices, pref);

  options.onStart?.('neural-device');

  let idx = 0;
  const speakNext = () => {
    if (gen !== playbackGeneration) return;
    if (idx >= chunks.length) {
      options.onEnd?.();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunks[idx]);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang;
    } else {
      utterance.lang = 'en-GB';
    }
    utterance.rate = options.isShortPhrase ? 0.91 : 0.98;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    idx += 1;
    utterance.onend = () => {
      if (gen !== playbackGeneration) return;
      if (idx < chunks.length) {
        window.setTimeout(speakNext, 160);
      } else {
        options.onEnd?.();
      }
    };
    utterance.onerror = () => {
      if (gen === playbackGeneration) options.onEnd?.();
    };
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      options.onEnd?.();
    }
  };

  speakNext();
}

/**
 * Speaks a Ghanaian dish name, glossary term, or cooking cue using the best available voice:
 * pre-generated Gemini 3.8 studio clip -> live Gemini 3.8 API (if enabled) -> ranked device neural voice.
 */
export function speakPronunciation(text: string, options: SpeakOptions = {}): void {
  if (typeof window === 'undefined') {
    options.onEnd?.();
    return;
  }
  stopSpeech();
  const gen = playbackGeneration;
  const isShort = options.isShortPhrase ?? text.trim().length <= 42;

  void (async () => {
    // Tier 1: Pre-generated Gemini 3.8 studio audio clip (instant, $0/mo, offline-capable)
    const candidateClipIds = [
      ...(options.clipId ? [options.clipId] : []),
      ...(options.fallbackClipIds ?? []),
    ];
    if (candidateClipIds.length > 0) {
      const manifest = await loadVoiceManifest();
      if (gen !== playbackGeneration) return;
      const relPath = candidateClipIds
        .map((id) => manifest?.clips?.[id])
        .find((path): path is string => Boolean(path));
      if (relPath) {
        const clipUrl = relPath.startsWith('http') || relPath.startsWith('/')
          ? relPath
          : `${audioBaseUrl}/${relPath.replace(/^\.\//, '')}`;
        const played = await playAudioUrl(
          clipUrl,
          gen,
          () => options.onStart?.('gemini-pack'),
          options.onEnd
        );
        if (played || gen !== playbackGeneration) return;
      }
    }

    let cachedSpokenText: string | null = null;
    const getSpokenText = (): string => {
      if (cachedSpokenText === null) {
        cachedSpokenText = normalizeForSpeech(text, options.pronunciationHint);
      }
      return cachedSpokenText;
    };

    // Tier 2: Optional live Gemini 3.8 Flash-Lite TTS API (cached in-browser as bounded LRU Blob URLs)
    if (liveTtsEnabled && typeof fetch !== 'undefined') {
      let bearerToken: string | null = null;
      if (typeof options.authToken === 'string' && options.authToken.trim()) {
        bearerToken = options.authToken.trim();
      } else if (authTokenProvider) {
        try {
          const resolved = await Promise.resolve(authTokenProvider());
          if (typeof resolved === 'string' && resolved.trim()) {
            bearerToken = resolved.trim();
          }
        } catch {
          bearerToken = null;
        }
      }
      if (gen !== playbackGeneration) return;

      if (!liveTtsAuthRequired || bearerToken) {
        const spokenText = getSpokenText();
        const cacheKey = `${options.clipId || ''}|${spokenText}`;
        let blobUrl = getLiveBlobCacheEntry(cacheKey);
        if (!blobUrl) {
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          if (controller) activeTtsAbortController = controller;
          const timeoutId = controller
            ? setTimeout(() => controller.abort(), liveTtsTimeoutMs)
            : null;
          try {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (bearerToken) {
              headers.Authorization = `Bearer ${bearerToken}`;
            }
            const res = await fetch(`${apiBaseUrl}/tts`, {
              method: 'POST',
              headers,
              signal: controller?.signal,
              body: JSON.stringify({
                text: spokenText,
                clipId: options.clipId,
                style:
                  options.style ||
                  (isShort
                    ? 'Speak warmly and clearly as a Ghanaian chef teaching how to pronounce a beloved dish.'
                    : 'Speak warmly, calmly, and clearly as a Ghanaian home cook guiding a friend at the stove.'),
              }),
            });
            if (res.ok && res.headers.get('content-type')?.startsWith('audio/')) {
              const blob = await res.blob();
              if (gen !== playbackGeneration) return;
              blobUrl = URL.createObjectURL(blob);
              setLiveBlobCacheEntry(cacheKey, blobUrl);
            }
          } catch {
            // Graceful fallback to Tier 3 (including AbortError on timeout)
          } finally {
            if (timeoutId !== null) clearTimeout(timeoutId);
            if (controller && activeTtsAbortController === controller) {
              activeTtsAbortController = null;
            }
          }
        }
        if (gen !== playbackGeneration) return;
        if (blobUrl) {
          const played = await playAudioUrl(
            blobUrl,
            gen,
            () => options.onStart?.('gemini-live'),
            options.onEnd
          );
          if (played || gen !== playbackGeneration) return;
        }
      }
    }

    // Tier 3: Ranked device neural TTS + Ghanaian phonetic dictionary + natural sentence pacing
    if (gen !== playbackGeneration) return;
    speakWithRankedWebVoice(getSpokenText(), gen, { ...options, isShortPhrase: isShort });
  })();
}

/**
 * Convenience helper for Cook Mode steps — links automatically to pre-generated Gemini step audio.
 */
export function speakRecipeStep(
  recipeId: string,
  mode: 'scratch' | 'kit',
  stepIndex: number,
  stepTitle: string,
  stepInstruction: string,
  options: Omit<SpeakOptions, 'clipId' | 'isShortPhrase'> = {}
): void {
  const clipId = makeStepClipId(recipeId, mode, stepIndex);
  const fullText = `Step ${stepIndex + 1}. ${stepTitle}. ${stepInstruction}`;
  speakPronunciation(fullText, {
    ...options,
    clipId,
    isShortPhrase: false,
  });
}
