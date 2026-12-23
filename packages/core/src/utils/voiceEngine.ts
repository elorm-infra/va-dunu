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

/**
 * Curated Ghanaian culinary & hospitality phonetic pronunciation dictionary.
 * Uses Unicode-aware boundaries so extended-Latin Ghanaian letters (ɛ, ɔ, ɖ, ɣ, ŋ, ƒ, ĩ, ã, é)
 * match cleanly and keeps English TTS engines from mangling Ewe, Twi, Fante, Ga, Nzema,
 * Dagbani, Gurune, and Hausa dishes & ingredients.
 */
export const GHANAIAN_PHONETIC_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  // Multi-word hospitality phrases & compounds (ordered before component words)
  wordRule('va\\s*ɖu\\s*nu', 'Vah doo noo'),
  wordRule('va\\s+dunu', 'Vah doo noo'),
  wordRule('[eè]?ɖu\\s*nu\\s+a', 'Eh-doo-noo ah'),
  wordRule('nu[dɖ]u[dɖ]u\\s+bi', 'Noo-doo-doo bee'),
  wordRule('w[oò]ez[oɔ]r?', 'Way-zaw'),
  wordRule('akwaaba', 'Ah-kwah-bah'),
  wordRule('bra\\s+bedzi', 'brah beh-dzee'),
  wordRule('ojekoo', 'Oh-jeh-koh'),
  wordRule('agoo', 'Ah-goh'),
  wordRule('dasuba', 'Dah-soo-bah'),
  wordRule('maraba', 'Mah-rah-bah'),
  wordRule('kpakpo\\s+shito', 'kpah-kpoh shee-taw'),
  wordRule('fetri\\s+detsi', 'feh-tree deh-tsee'),
  wordRule('gboma\\s+detsi', 'gboh-mah deh-tsee'),
  wordRule('ademe\\s+detsi', 'ah-deh-meh deh-tsee'),
  wordRule('de\\s+detsi', 'deh deh-tsee'),
  wordRule('tuo\\s+zaafi', 'too-oh zah-fee'),
  wordRule('omo\\s+tuo', 'oh-moh too-oh'),
  wordRule('angwa\\s+mo', 'ahng-gwah moh'),
  wordRule('gari\\s+f[oɔ]t[oɔ]', 'gah-ree faw-taw'),
  wordRule('yoo\\s+ke\\s+gari|yɔɔ\\s+kɛ\\s+gari', 'yaw keh gah-ree'),
  wordRule('fante\\s+fante', 'fahn-teh fahn-teh'),
  wordRule('abobi\\s+tadi', 'ah-boh-bee tah-dee'),
  wordRule('agbeli\\s+kaklo', 'ah-gbeh-lee kah-kloh'),
  wordRule('ap[oɔ]nkye\\s+nam', 'ah-pawn-cheh nahm'),
  wordRule('banku\\s+ta', 'bahn-koo tah'),
  wordRule('hausa\\s+koko', 'how-sah koh-koh'),
  wordRule('kwahu\\s+nsusuaa', 'kwah-hoo un-soo-soo-ah'),
  wordRule('ami\\s+dz[ĩi]', 'ah-mee dzeen'),
  wordRule('mankani\\s+aŋgba', 'mahn-kah-nee ahng-gbah'),

  // Regional dishes & swallows
  wordRule('waakye', 'wah-cheh'),
  wordRule('shito|shitɔ', 'shee-taw'),
  wordRule('kpakpo', 'kpah-kpoh'),
  wordRule('kelewele', 'keh-leh-weh-leh'),
  wordRule('aprapransa', 'ah-prah-prahn-sah'),
  wordRule('akplidzi', 'ah-kplee-dzee'),
  wordRule('abolo', 'ah-boh-loh'),
  wordRule('abobi', 'ah-boh-bee'),
  wordRule('gboma', 'gboh-mah'),
  wordRule('akyɛkɛ|akyeke', 'ah-cheh-keh'),
  wordRule('attiéké|attieke', 'ah-tyeh-kay'),
  wordRule('tubaani|tubani', 'too-bah-nee'),
  wordRule('kpokpoi', 'kpoh-kpoy'),
  wordRule('kpekple', 'kpeh-kpleh'),
  wordRule('homowo|hɔmɔwɔ', 'haw-maw-waw'),
  wordRule('atadwe', 'ah-tah-jweh'),
  wordRule('kolizɔkpui|kolizokpui', 'koh-lee-zaw-kpwee'),
  wordRule('sa[ɣg]im', 'Sah-ghim'),
  wordRule('sa[ɣg]abo', 'Sah-ghah-boh'),
  wordRule('akple', 'ah-kpleh'),
  wordRule('banku', 'bahn-koo'),
  wordRule('asanka', 'ah-sahn-kah'),
  wordRule('ayewa', 'ah-yeh-wah'),
  wordRule('tapoli', 'tah-poh-lee'),
  wordRule('ɛta', 'eh-tah'),
  wordRule('ab[eɛ]nkwan', 'ah-behn-kwahn'),
  wordRule('nkatenkwan', 'un-kah-ten-kwahn'),
  wordRule('nkrakra', 'un-krah-krah'),
  wordRule('abunuabunu', 'ah-boo-noo-ah-boo-noo'),
  wordRule('ebunuebunu', 'eh-boo-noo-eh-boo-noo'),
  wordRule('nkwan', 'un-kwahn'),
  wordRule('kontomire', 'kohn-toh-mee-reh'),
  wordRule('kyinkyinga', 'chin-ching-gah'),
  wordRule('chichinga', 'chee-ching-gah'),
  wordRule('suya', 'soo-yah'),
  wordRule('bofrot', 'boh-froht'),
  wordRule('t[oɔ]gbei|toogbei', 'taw-gbay'),
  wordRule('sobolo', 'soh-boh-loh'),
  wordRule('bissap', 'bee-sahp'),
  wordRule('zomi', 'zoh-mee'),
  wordRule('dzomi', 'dzoh-mee'),
  wordRule('gob[3eɛ]', 'goh-beh'),
  wordRule('ampesi', 'ahm-peh-see'),
  wordRule('fufuo', 'foo-foo-oh'),
  wordRule('[ɔo]tɔ', 'aw-taw'),
  wordRule('[ɛe]tɔ|etor|eto', 'eh-taw'),
  wordRule('ab[oɔ]mu', 'ah-baw-moo'),
  wordRule('ab[oɔ]m', 'ah-bawm'),
  wordRule('tatale', 'tah-tah-leh'),
  wordRule('koose', 'koh-seh'),
  wordRule('apatram', 'ah-pah-trahm'),
  wordRule('akpa', 'ah-kpah'),
  wordRule('tsile', 'chee-leh'),
  wordRule('akok[oɔ]', 'ah-koh-kaw'),
  wordRule('ap[oɔ]nkye', 'ah-pawn-cheh'),
  wordRule('k[oɔ]mi', 'kaw-mee'),
  wordRule('d[oɔ]kono', 'daw-koh-noh'),
  wordRule('dɔkon', 'daw-kohn'),
  wordRule('fante', 'fahn-teh'),
  wordRule('aflata', 'ah-flah-tah'),
  wordRule('ayoyo', 'ah-yoh-yoh'),
  wordRule('ademe', 'ah-deh-meh'),
  wordRule('detsi', 'deh-tsee'),
  wordRule('fetri', 'feh-tree'),
  wordRule('asaana', 'ah-sah-nah'),
  wordRule('elewonyo', 'eh-leh-woh-nyoh'),
  wordRule('liha', 'lee-hah'),
  wordRule('fio', 'fee-oh'),
  wordRule('lamugin', 'lah-moo-jin'),
  wordRule('lamugee', 'lah-moo-jee'),
  wordRule('emuduro', 'eh-moo-doo-roh'),
  wordRule('brukina', 'broo-kee-nah'),
  wordRule('burkina', 'boor-kee-nah'),
  wordRule('mp[oɔ]t[oɔ][\\s-]?mp[oɔ]t[oɔ]', 'um-paw-tawm-paw-taw'),
  wordRule('kpando', 'kpahn-doh'),

  // Pantry ingredients, aromatics & botanicals
  wordRule('prekese', 'preh-keh-seh'),
  wordRule('xeleti', 'heh-leh-tee'),
  wordRule('hwent[ie]a', 'shwen-tee-ah'),
  wordRule('dawadawa', 'dah-wah-dah-wah'),
  wordRule('kpalgu', 'kpahl-goo'),
  wordRule('momoni', 'moh-moh-nee'),
  wordRule('gari', 'gah-ree'),
  wordRule('nyaadua|nyadwaa', 'nyah-dwah'),
  wordRule('agbitsa', 'ah-gbee-tsah'),
  wordRule('agushie', 'ah-goo-shee'),
  wordRule('akatoa', 'ah-kah-twah'),
  wordRule('koobi', 'koh-bee'),
  wordRule('kanwe', 'kahn-weh'),
  wordRule('akaun', 'ah-kah-oon'),
  wordRule('nsusuaa', 'un-soo-soo-ah'),
  wordRule('abeduru', 'ah-beh-doo-roo'),
  wordRule('famwisa', 'fahm-wee-sah'),
  wordRule('ataku', 'ah-tah-koo'),
  wordRule('awerewa', 'ah-weh-reh-wah'),
  wordRule('wedeaba', 'weh-deh-ah-bah'),
  wordRule('ayiku', 'ah-yee-koo'),
  wordRule('nunum', 'noo-noom'),
  wordRule('dzeviti', 'dzeh-vee-tee'),
  wordRule('esro', 'eh-sroh'),
  wordRule('sulu', 'soo-loo'),
  wordRule('nkuto', 'un-koo-toh'),
  wordRule('yɔkumi', 'yaw-koo-mee'),
  wordRule('kpakahili', 'kpah-kah-hee-lee'),
  wordRule('kokonte', 'koh-kohn-teh'),
  wordRule('agbeliwɔ', 'ah-gbeh-lee-waw'),
  wordRule('sabala', 'sah-bah-lah'),
  wordRule('gyeene', 'jee-neh'),
  wordRule('keta', 'keh-tah'),
  wordRule('nnwa', 'un-wah'),
  wordRule('akakaduro', 'ah-kah-kah-doo-roh'),
  wordRule('nkrawusa', 'un-krah-woo-sah'),
  wordRule('kakaotsofa', 'kah-kah-oh-choh-fah'),
  wordRule('atadi', 'ah-tah-dee'),
  wordRule('mako', 'mah-koh'),
  wordRule('br[oɔ]deɛ|br[oɔ]de', 'braw-deh'),
  wordRule('abladzo', 'ah-blah-dzoh'),
  wordRule('amadaa', 'ah-mah-dah'),
  wordRule('bankye', 'bahn-cheh'),
  wordRule('agbelima', 'ah-gbeh-lee-mah'),
  wordRule('agbeli', 'ah-gbeh-lee'),
  wordRule('duade', 'dwah-deh'),
  wordRule('pona', 'poh-nah'),
  wordRule('bayere', 'bah-yeh-reh'),
  wordRule('y[eɛ]l[eɛ]', 'yeh-leh'),
  wordRule('mankani', 'mahn-kah-nee'),
  wordRule('aŋgba', 'ahng-gbah'),
  wordRule('adua', 'ah-doo-ah'),
  wordRule('ayi', 'ah-yee'),
  wordRule('azi', 'ah-zee'),
  wordRule('nkatie', 'un-kah-tee-eh'),
  wordRule('nkate', 'un-kah-teh'),
  wordRule('mm[oɔ]re', 'um-maw-reh'),
  wordRule('mɔ', 'maw'),
  wordRule('mã', 'mahn'),
  wordRule('ɛmo|emo', 'eh-moh'),
  wordRule('m[oɔ]lu', 'maw-loo'),
  wordRule('omɔ', 'oh-maw'),
  wordRule('nkruma', 'un-kroo-mah'),
  wordRule('ɛŋmɔmi|ŋmɔmi|enmomi', 'eng-maw-mee'),
  wordRule('abɛ', 'ah-beh'),
  wordRule('ŋmɛ|nme', 'ung-meh'),
  wordRule('awio', 'ah-wee-oh'),
  wordRule('ewie', 'eh-wee-eh'),
  wordRule('gero', 'geh-roh'),
  wordRule('ngo', 'un-goh'),
  wordRule('lanhoin', 'lahn-hwehn'),
  wordRule('amane', 'ah-mah-neh'),
  wordRule('adwene', 'ah-jweh-neh'),
  wordRule('afeti', 'ah-feh-tee'),
  wordRule('gbɔlu', 'gbaw-loo'),
  wordRule('bolu', 'boh-loo'),
  wordRule('sesew', 'seh-sew'),
  wordRule('muf[oɔ]', 'moo-faw'),
  wordRule('etso', 'eh-tsoh'),
  wordRule('sɛbɛ', 'seh-beh'),
  wordRule('ahaban', 'ah-hah-bahn'),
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
    for (const [pattern, spoken] of GHANAIAN_PHONETIC_MAP) {
      cleanHint = cleanHint.replace(pattern, spoken.toLowerCase());
    }

    cleanHint = cleanHint.replace(/\s+/g, ' ').trim();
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
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ');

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

export function stopSpeech(): void {
  playbackGeneration += 1;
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
        const played = await playAudioUrl(
          clipUrl,
          gen,
          () => options.onStart?.('gemini-pack'),
          options.onEnd
        );
        if (played || gen !== playbackGeneration) return;
      }
    }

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
