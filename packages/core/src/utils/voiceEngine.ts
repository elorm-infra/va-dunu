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
  /** Optional explicit phonetic guide (e.g. "WAH-chay", "FEH-tree DEH-tsee") for short Ghanaian terms */
  pronunciationHint?: string;
  /** True for short dish/glossary pronunciations (slightly unhurried cadence) */
  isShortPhrase?: boolean;
  /** Optional user-preferred browser SpeechSynthesis voiceURI */
  preferredVoiceURI?: string;
  /** Optional style hint when calling live Gemini TTS */
  style?: string;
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

/**
 * Curated Ghanaian culinary & hospitality phonetic pronunciation dictionary.
 * Keeps English TTS engines from mangling Ewe, Twi, Ga, Fante, and Hausa dishes & ingredients.
 */
export const GHANAIAN_PHONETIC_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bva\s*ɖu\s*nu\b/gi, 'Vah doo noo'],
  [/\bva\s+dunu\b/gi, 'Vah doo noo'],
  [/\beɖunu\s+a\??/gi, 'Eh-doo-noo ah'],
  [/\bnuduɖu\s+bi\b/gi, 'Noo-doo-doo bee'],
  [/(?<![\p{L}\p{N}_])woezɔ(?![\p{L}\p{N}_])/giu, 'Woh-eh-zoh'],
  [/\bakwaaba\b/gi, 'Ah-kwah-bah'],
  [/\bojekoo\b/gi, 'Oh-jeh-koh'],
  [/\bdasuba\b/gi, 'Dah-soo-bah'],
  [/\bmaraba\b/gi, 'Mah-rah-bah'],
  [/\bsaɣim\b/gi, 'Sah-ghim'],
  [/\bsaɣabo\b/gi, 'Sah-ghah-boh'],
  [/\bkpakpo\s+shito\b/gi, 'kpah-kpoh shee-toh'],
  [/\bfetri\s+detsi\b/gi, 'feh-tree deh-tsee'],
  [/\btuo\s+zaafi\b/gi, 'too-oh zah-fee'],
  [/\bomo\s+tuo\b/gi, 'oh-moh too-oh'],
  [/\bangwa\s+mo\b/gi, 'ahn-gwah moh'],
  [/\bgari\s+foto\b/gi, 'gah-ree foh-toh'],
  [/\bfante\s+fante\b/gi, 'fahn-teh fahn-teh'],
  [/\baprapransa\b/gi, 'ah-prah-prahn-sah'],
  [/\bakplidzi\b/gi, 'ahk-plee-dzee'],
  [/\babolo\b/gi, 'ah-boh-loh'],
  [/\babobi\s+tadi\b/gi, 'ah-boh-bee tah-dee'],
  [/\babobi\b/gi, 'ah-boh-bee'],
  [/\bgboma\s+detsi\b/gi, 'gboh-mah deh-tsee'],
  [/\bgboma\b/gi, 'gboh-mah'],
  [/\bagbeli\s+kaklo\b/gi, 'ahg-beh-lee kahk-loh'],
  [/(?<![\p{L}\p{N}_])akyɛkɛ(?![\p{L}\p{N}_])/giu, 'ah-cheh-keh'],
  [/\bakyeke\b/gi, 'ah-cheh-keh'],
  [/(?<![\p{L}\p{N}_])attiéké(?![\p{L}\p{N}_])/giu, 'ah-tyeh-keh'],
  [/\battieke\b/gi, 'ah-tyeh-keh'],
  [/\btubaani\b/gi, 'too-bah-nee'],
  [/\bkpokpoi\b/gi, 'kpoh-kpoy'],
  [/\bkpekple\b/gi, 'kpeh-kpleh'],
  [/\batadwe\b/gi, 'ah-tah-dweh'],
  [/\bkolizɔkpui\b/gi, 'koh-lee-zaw-kpwee'],
  [/\bkolizokpui\b/gi, 'koh-lee-zaw-kpwee'],
  [/\bwaakye\b/gi, 'wah-chay'],
  [/\bkelewele\b/gi, 'keh-leh-weh-leh'],
  [/\bshito\b/gi, 'shee-toh'],
  [/\bkpakpo\b/gi, 'kpah-kpoh'],
  [/\bakple\b/gi, 'ahk-pleh'],
  [/\bbanku\b/gi, 'bahn-koo'],
  [/\basanka\b/gi, 'ah-sahn-kah'],
  [/\btapoli\b/gi, 'tah-poh-lee'],
  [/(?<![\p{L}\p{N}_])ɛta(?![\p{L}\p{N}_])/giu, 'eh-tah'],
  [/\babenkwan\b/gi, 'ah-behn-kwahn'],
  [/\bnkatenkwan\b/gi, 'en-kah-teh en-kwahn'],
  [/\bnkrakra\b/gi, 'en-krah-krah'],
  [/\bkontomire\b/gi, 'kohn-toh-mee-reh'],
  [/\bprekese\b/gi, 'preh-keh-seh'],
  [/\bxeleti\b/gi, 'heh-leh-tee'],
  [/\bhwentia\b/gi, 'hwehn-tee-ah'],
  [/\bchichinga\b/gi, 'chee-chin-gah'],
  [/\bbofrot\b/gi, 'boh-froht'],
  [/\btogbei\b/gi, 'tohg-beh'],
  [/\bsobolo\b/gi, 'soh-boh-loh'],
  [/\bzomi\b/gi, 'zoh-mee'],
  [/\bdzomi\b/gi, 'zoh-mee'],
  [/\bgob3\b/gi, 'goh-beh'],
  [/\bgobe\b/gi, 'goh-beh'],
  [/\bampesi\b/gi, 'ahm-peh-see'],
  [/(?<![\p{L}\p{N}_])ɔtɔ(?![\p{L}\p{N}_])/giu, 'aw-toh'],
  [/(?<![\p{L}\p{N}_])etɔ(?![\p{L}\p{N}_])/giu, 'eh-toh'],
  [/\beto\b/gi, 'eh-toh'],
  [/\babomu\b/gi, 'ah-boh-moo'],
  [/\btatale\b/gi, 'tah-tah-leh'],
  [/\bkoose\b/gi, 'koh-seh'],
  [/\bapatram\b/gi, 'ah-pah-trahm'],
  [/\bdawadawa\b/gi, 'dah-wah-dah-wah'],
  [/\bkpalgu\b/gi, 'kpahl-goo'],
  [/\bmomoni\b/gi, 'moh-moh-nee'],
  [/\bgari\b/gi, 'gah-ree'],
  [/\bkɔmi\b/gi, 'koh-mee'],
  [/\bkomi\b/gi, 'koh-mee'],
  [/\bdokono\b/gi, 'doh-koh-noh'],
  [/\baflata\b/gi, 'ah-flah-tah'],
  [/\babunuabunu\b/gi, 'ah-boo-noo ah-boo-noo'],
  [/\bayoyo\b/gi, 'ah-yoh-yoh'],
  [/\bademe\b/gi, 'ah-deh-meh'],
  [/\basaana\b/gi, 'ah-sah-nah'],
  [/\blamugin\b/gi, 'lah-moo-jeen'],
  [/\bburkina\b/gi, 'boor-kee-nah'],
  [/\bmpoto-?mpoto\b/gi, 'em-poh-tohm poh-toh'],
  [/\bkpando\b/gi, 'kpahn-doh'],
  [/\bnyadwaa\b/gi, 'nyah-dwah'],
  [/\bnyaadua\b/gi, 'nyah-dwah'],
  [/\bagbitsa\b/gi, 'ahg-bee-tsah'],
  [/(?<![\p{L}\p{N}_])akokɔ(?![\p{L}\p{N}_])/giu, 'ah-koh-koh'],
  [/\baponkye\b/gi, 'ah-pohn-cheh'],
  [/\bagushie\b/gi, 'ah-goo-shee'],
  [/\bakatoa\b/gi, 'ah-kah-twah'],
  [/\bkoobi\b/gi, 'koh-bee'],
  [/\bkanwe\b/gi, 'kahn-weh'],
  [/\bakaun\b/gi, 'ah-kah-oon'],
  [/\bkwahu\s+nsusuaa\b/gi, 'kwah-hoo en-soo-soo-ah'],
  [/\bnsusuaa\b/gi, 'en-soo-soo-ah'],
  [/\babeduru\b/gi, 'ah-beh-doo-roo'],
  [/\bfamwisa\b/gi, 'fahm-wee-sah'],
  [/\bataku\b/gi, 'ah-tah-koo'],
  [/\bawerewa\b/gi, 'ah-weh-reh-wah'],
  [/\bwedeaba\b/gi, 'weh-deh-ah-bah'],
  [/\bayiku\b/gi, 'ah-yee-koo'],
  [/\bnunum\b/gi, 'noo-noom'],
  [/\bnkuto\b/gi, 'en-koo-toh'],
  [/\bkokonte\b/gi, 'koh-kohn-teh'],
  [/\bsabala\b/gi, 'sah-bah-lah'],
  [/\bnnwa\b/gi, 'en-wah'],
  [/\bakakaduro\b/gi, 'ah-kah-kah-doo-roh'],
  [/\bnkrawusa\b/gi, 'en-krah-woo-sah'],
  [/\batadi\b/gi, 'ah-tah-dee'],
  [/\bmako\b/gi, 'mah-koh'],
  [/\bbrode\b/gi, 'broh-deh'],
  [/\babladzo\b/gi, 'ah-blah-joh'],
  [/\bamadaa\b/gi, 'ah-mah-dah'],
  [/\bbankye\b/gi, 'bahn-cheh'],
  [/\bagbelima\b/gi, 'ahg-beh-lee-mah'],
  [/\bagbeli\b/gi, 'ahg-beh-lee'],
  [/\bduade\b/gi, 'dwah-deh'],
  [/\bbayere\b/gi, 'bah-yeh-reh'],
  [/\bmankani\b/gi, 'mahn-kah-nee'],
  [/\badua\b/gi, 'ah-dwah'],
  [/\bnkate\b/gi, 'en-kah-teh'],
  [/\bnkatie\b/gi, 'en-kah-tee-eh'],
  [/\bmmore\b/gi, 'em-moh-reh'],
  [/\blanhoin\b/gi, 'lahn-hwehn'],
  [/\bamane\b/gi, 'ah-mah-neh'],
  [/\badwene\b/gi, 'ah-jweh-neh'],
  [/\bafeti\b/gi, 'ah-feh-tee'],
  [/\bbolu\b/gi, 'boh-loo'],
  [/\bsesew\b/gi, 'seh-seh-oo'],
  [/(?<![\p{L}\p{N}_])mufɔ(?![\p{L}\p{N}_])/giu, 'moo-foh'],
  [/\betso\b/gi, 'eh-tsoh'],
  [/(?<![\p{L}\p{N}_])sɛbɛ(?![\p{L}\p{N}_])/giu, 'seh-beh'],
  [/\bahaban\b/gi, 'ah-hah-bahn'],
];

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

export function getPantryPhraseFallbackIds(name: string, localNames: string): string[] {
  const candidates = [
    name,
    ...name.split(/[()/,·]+/),
    ...localNames.split(/[()/,·]+/),
  ]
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
 * Converts written recipe instructions or Ghanaian dish names into smooth, speakable prose.
 * Prevents TTS engines from spelling ALL-CAPS pronunciation syllabaries letter-by-letter
 * or reading culinary shorthand ("tbsp", "°F", "1/2") awkwardly.
 */
export function normalizeForSpeech(text: string, pronunciationHint?: string): string {
  // For short pronunciation lookups, prefer the hand-crafted phonetic guide converted to lowercase
  if (pronunciationHint && text.trim().length <= 42) {
    const cleanHint = pronunciationHint
      .split('/')[0] // Speak the primary pronunciation cleanly
      .replace(/·/g, ', ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (cleanHint.length > 0) {
      return cleanHint;
    }
  }

  let out = text
    // Expand common culinary units & fractions before TTS sees them
    .replace(/(\d+)\s*°\s*F\b/gi, '$1 degrees Fahrenheit')
    .replace(/(\d+)\s*°\s*C\b/gi, '$1 degrees Celsius')
    .replace(/\b(\d+)\s*–\s*(\d+)\s*(min|mins|minutes)\b/gi, '$1 to $2 minutes')
    .replace(/\b(\d+)\s*-\s*(\d+)\s*(min|mins|minutes)\b/gi, '$1 to $2 minutes')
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
    .replace(/–|—/g, ', ')
    .replace(/·/g, ', ');

  for (const [pattern, spoken] of GHANAIAN_PHONETIC_MAP) {
    out = out.replace(pattern, spoken);
  }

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
let audioBaseUrl = './audio';
let apiBaseUrl = '/api';
let liveTtsEnabled = false;
let preferredVoiceURI: string | undefined;
let manifestCache: VoiceManifest | null = null;
let manifestPromise: Promise<VoiceManifest | null> | null = null;
let activeAudioElement: HTMLAudioElement | null = null;
let playbackGeneration = 0;
const liveBlobCache = new Map<string, string>();
let voicesReadyHooked = false;

export function configureVoiceEngine(options: {
  audioBaseUrl?: string;
  apiBaseUrl?: string;
  liveTtsEnabled?: boolean;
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
  if (liveTtsEnabled) {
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

export function stopSpeech(): void {
  playbackGeneration += 1;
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

function playAudioUrl(url: string, gen: number, onEnd?: () => void): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      activeAudioElement = audio;
      let settled = false;

      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (activeAudioElement === audio) {
          activeAudioElement = null;
        }
        if (ok) onEnd?.();
        resolve(ok);
      };

      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (gen !== playbackGeneration) {
              audio.pause();
              finish(false);
            }
          })
          .catch(() => finish(false));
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
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  ensureVoicesListener();
  const chunks = splitIntoNaturalChunks(spokenText);
  if (chunks.length === 0) return;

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
  if (typeof window === 'undefined') return;
  stopSpeech();
  const gen = playbackGeneration;
  const isShort = options.isShortPhrase ?? text.trim().length <= 42;
  const spokenText = normalizeForSpeech(text, options.pronunciationHint);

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
        options.onStart?.('gemini-pack');
        const played = await playAudioUrl(clipUrl, gen, options.onEnd);
        if (played || gen !== playbackGeneration) return;
      }
    }

    // Tier 2: Optional live Gemini 3.8 Flash-Lite TTS API (cached in-browser as Blob URL)
    if (liveTtsEnabled && typeof fetch !== 'undefined') {
      const cacheKey = `${options.clipId || ''}|${spokenText}`;
      let blobUrl = liveBlobCache.get(cacheKey);
      if (!blobUrl) {
        try {
          const res = await fetch(`${apiBaseUrl}/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
            blobUrl = URL.createObjectURL(blob);
            liveBlobCache.set(cacheKey, blobUrl);
          }
        } catch {
          // Graceful fallback to Tier 3
        }
      }
      if (gen !== playbackGeneration) return;
      if (blobUrl) {
        options.onStart?.('gemini-live');
        const played = await playAudioUrl(blobUrl, gen, options.onEnd);
        if (played || gen !== playbackGeneration) return;
      }
    }

    // Tier 3: Ranked device neural TTS + Ghanaian phonetic dictionary + natural sentence pacing
    if (gen !== playbackGeneration) return;
    speakWithRankedWebVoice(spokenText, gen, { ...options, isShortPhrase: isShort });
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
