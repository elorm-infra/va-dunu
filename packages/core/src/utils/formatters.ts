// Culinary fraction & unit formatting, internal-ID sanitization, workback clock calculations, and pronunciation audio

const INTERNAL_RECIPE_NAMES: Record<string, string> = {
  'VD-001': 'Black Shito',
  'VD-002': 'House Seasoning Base',
  'VD-003': 'Tomato Stew Base',
  'VD-004': 'Green Kpakpo Shito',
  'VD-005': 'Zomi Palm Pepper Oil',
  'VD-006': 'Kelewele Spice Paste',
  'VD-007': 'Chichinga Spice Blend',
  'VD-008': 'Sobolo Concentrate',
  'VD-009': 'Party Jollof',
  'VD-010': 'Waakye',
  'VD-011': 'Angwa Mo',
  'VD-012': 'Red Red',
  'VD-015': 'Banku',
  'VD-016': 'Akple',
  'VD-017': 'Ampesi',
  'VD-018': 'Fufu',
  'VD-019': 'Omo Tuo',
  'VD-021': 'Tuo Zaafi',
  'VD-023': 'Light Soup',
  'VD-024': 'Groundnut Soup',
  'VD-025': 'Palm-Nut Soup',
  'VD-027': 'Kontomire Stew',
  'VD-028': 'Garden-Egg Stew',
  'VD-041': 'Ayoyo Soup',
  'VD-044': 'Spiced Tomato Meat Stew',
  'VD-049': 'Fante Fante',
  'VD-050': 'Aprapransa',
  'VD-051': 'Abolo and One Man Thousand',
  'VD-052': 'Gboma Detsi and Agbeli Kaklo',
  'VD-053': 'Akyɛkɛ with Coastal Grilled Fish',
  'VD-054': 'Tubaani',
  'VD-055': 'Kpokpoi',
  'VD-056': 'Atadwe Milk',
};

/**
 * Strip raw internal recipe IDs (e.g. VD-003, (VD-018), (VD-003 + VD-044)) from user-facing UI copy.
 * Keeps recipe prose natural while never leaking catalog codes to cooks.
 */
export function stripInternalRecipeIds(text: string): string {
  if (!text || !text.includes('VD-')) return text;
  return text
    // 1. Remove parenthetical ID references such as "(VD-002)" or "(VD-003 + VD-044)"
    .replace(/\s*\(\s*VD-\d{3}(?:\s*[+,/&]\s*VD-\d{3})*\s*\)/g, '')
    // 2. Remove leading ID prefixes directly before a named base (e.g. "VD-003 Ghana Tomato Stew Base" or "VD-008 Sobolo Concentrate")
    .replace(
      /\bVD-\d{3}\s+(?=(?:Va Dunu|Ghana|House|Tomato|Kelewele|Chichinga|Clean|Sobolo|Black|Green|Seasoning|dry seasoning|concentrate|base)\b)/gi,
      ''
    )
    // 3. Replace any remaining standalone ID references (e.g. "Fix VD-003 before combining" or "built on VD-003") with readable names
    .replace(/\b(VD-\d{3})\b/g, (_, id: string) => INTERNAL_RECIPE_NAMES[id] ?? '')
    // Clean up stray double spaces or space before punctuation
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

const WHOLE_COUNT_UNITS: Record<string, [string, string]> = {
  leaf: ['leaf', 'leaves'],
  leaves: ['leaf', 'leaves'],
  'bay leaf': ['bay leaf', 'bay leaves'],
  'bay leaves': ['bay leaf', 'bay leaves'],
  pod: ['pod', 'pods'],
  pods: ['pod', 'pods'],
  clove: ['clove', 'cloves'],
  cloves: ['clove', 'cloves'],
  sprig: ['sprig', 'sprigs'],
  sprigs: ['sprig', 'sprigs'],
  stalk: ['stalk', 'stalks'],
  stalks: ['stalk', 'stalks'],
  stick: ['stick', 'sticks'],
  sticks: ['stick', 'sticks'],
  sheet: ['sheet', 'sheets'],
  sheets: ['sheet', 'sheets'],
  egg: ['egg', 'eggs'],
  eggs: ['egg', 'eggs'],
  pepper: ['pepper', 'peppers'],
  peppers: ['pepper', 'peppers'],
  skewer: ['skewer', 'skewers'],
  skewers: ['skewer', 'skewers'],
  crab: ['crab', 'crabs'],
  crabs: ['crab', 'crabs'],
  date: ['date', 'dates'],
  dates: ['date', 'dates'],
  'large husk': ['large husk', 'large husks'],
  'large husks': ['large husk', 'large husks'],
  husk: ['husk', 'husks'],
  husks: ['husk', 'husks'],
};

const HALF_COUNT_UNITS: Record<string, [string, string]> = {
  whole: ['whole', 'whole'],
  medium: ['medium', 'medium'],
  large: ['large', 'large'],
  small: ['small', 'small'],
  can: ['can', 'cans'],
  cans: ['can', 'cans'],
  bunch: ['bunch', 'bunches'],
  bunches: ['bunch', 'bunches'],
  head: ['head', 'heads'],
  heads: ['head', 'heads'],
  piece: ['piece', 'pieces'],
  pieces: ['piece', 'pieces'],
  fish: ['fish', 'fish'],
};

/**
 * Normalize US culinary volumes upward (3 tsp = 1 tbsp, 16 tbsp = 1 cup) so we never emit
 * awkward values like "2 cups + 44 tsp" or "8 cups + 38 1/3 tsp".
 */
export function normalizeUsVolumeFromTeaspoons(totalTeaspoons: number): string {
  if (totalTeaspoons <= 0) return '0 tsp';

  // Below 1/16 tsp (0.0625 tsp): display a pinch instead of rounding down to 0 tsp
  if (totalTeaspoons < 0.0625) {
    return 'Pinch (< 1/8 tsp)';
  }

  // Under 1 tbsp (3 tsp): keep in teaspoons with clean kitchen fractions
  if (totalTeaspoons < 2.92) {
    return `${toKitchenFraction(totalTeaspoons)} tsp`;
  }

  // Between 1 tbsp (3 tsp) and 1/4 cup (12 tsp): normalize to tbsp (+ optional < 3 tsp)
  if (totalTeaspoons < 11.75) {
    const exactTbsp = totalTeaspoons / 3;
    const nearestHalfTbsp = Math.round(exactTbsp * 2) / 2;
    if (Math.abs(exactTbsp - nearestHalfTbsp) <= 0.12) {
      return `${toKitchenFraction(nearestHalfTbsp)} tbsp`;
    }
    const wholeTbsp = Math.floor(totalTeaspoons / 3);
    const remTsp = totalTeaspoons - wholeTbsp * 3;
    if (remTsp < 0.25) return `${wholeTbsp} tbsp`;
    if (remTsp >= 2.75) return `${wholeTbsp + 1} tbsp`;
    return `${wholeTbsp} tbsp + ${toKitchenFraction(remTsp)} tsp`;
  }

  // 1/4 cup (12 tsp) and above: snap to clean cup fractions or decompose into (quarter-cups + <= 3 tbsp)
  const cups = totalTeaspoons / 48;
  const commonFractions = [0, 1 / 8, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];
  const frac = cups - Math.floor(cups);
  const tolerance = cups >= 4 ? 0.055 : cups >= 1.5 ? 0.032 : 0.022;

  let bestFrac = commonFractions[0];
  let bestDiff = Math.abs(frac - bestFrac);
  for (const candidate of commonFractions) {
    const diff = Math.abs(frac - candidate);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestFrac = candidate;
    }
  }

  if (bestDiff <= tolerance) {
    const snapped = Math.floor(cups) + bestFrac;
    return `${toKitchenFraction(snapped)} ${snapped <= 1.001 ? 'cup' : 'cups'}`;
  }

  // Decompose cleanly into quarter-cup increments + remaining tablespoons (strictly < 4 tbsp)
  let quarterCups = Math.floor(totalTeaspoons / 12);
  const remTsp = totalTeaspoons - quarterCups * 12;
  let remTbsp = Math.round((remTsp / 3) * 2) / 2;
  if (remTbsp >= 4) {
    quarterCups += 1;
    remTbsp = 0;
  }
  const cupValue = quarterCups / 4;
  const cupLabel = `${toKitchenFraction(cupValue)} ${cupValue <= 1.001 ? 'cup' : 'cups'}`;
  if (remTbsp <= 0) return cupLabel;
  return `${cupLabel} + ${toKitchenFraction(remTbsp)} tbsp`;
}

/**
 * Format discrete countable culinary items (leaves, pods, cloves, etc.) without ugly fractions like "1 3/4 leaves".
 */
export function formatDiscreteCount(scaled: number, rawUnit: string): string | null {
  const key = rawUnit.trim().toLowerCase();
  if (key in WHOLE_COUNT_UNITS) {
    const rounded = Math.max(1, Math.round(scaled));
    const [singular, plural] = WHOLE_COUNT_UNITS[key];
    return `${rounded} ${rounded === 1 ? singular : plural}`;
  }
  if (key in HALF_COUNT_UNITS) {
    const rounded = scaled < 0.75 ? 0.5 : Math.round(scaled * 2) / 2;
    const [singular, plural] = HALF_COUNT_UNITS[key];
    const label = rounded <= 1 ? singular : plural;
    return `${toKitchenFraction(rounded)} ${label}`;
  }
  return null;
}

export function formatScaledAmount(amount: number | null, unit: string, scale: number): string {
  if (amount === null) return unit;
  const scaled = amount * scale;
  const trimmedUnit = unit.trim();
  const normUnit = trimmedUnit.toLowerCase();

  // Handle packed cups cleanly
  if ((normUnit === 'packed cup' || normUnit === 'packed cups') && scaled > 0) {
    return `${normalizeUsVolumeFromTeaspoons(scaled * 48)} (packed)`;
  }

  // US volume normalization (exact or compound like "tsp + 2 leaves", "tsp each", "tsp + pinch")
  const volMatch = trimmedUnit.match(/^(cups?|tbsp|tablespoons?|tsp|teaspoons?)(?:\s+(.*))?$/i);
  if (volMatch && scaled > 0) {
    const baseToken = volMatch[1].toLowerCase();
    const rawSuffix = volMatch[2]?.trim() || '';
    const factor = baseToken.startsWith('cup') ? 48 : baseToken.startsWith('t') && baseToken !== 'tsp' && !baseToken.startsWith('teaspoon') ? 3 : 1;
    const normalizedVol = normalizeUsVolumeFromTeaspoons(scaled * factor);
    if (!rawSuffix) return normalizedVol;
    // Scale simple trailing discrete addendum such as "+ 2 leaves" or "+ 1 leaf"
    const scaledSuffix = rawSuffix.replace(/\+\s*(\d+(?:\.\d+)?)\s+(leaves?|leaf|pods?|cloves?)/i, (_, n: string, itemUnit: string) => {
      const discrete = formatDiscreteCount(Number(n) * scale, itemUnit);
      return discrete ? `+ ${discrete}` : `+ ${n} ${itemUnit}`;
    });
    return `${normalizedVol} ${scaledSuffix}`;
  }

  // Metric mass / volume with upward kg / L conversion
  if (normUnit === 'g' || normUnit === 'ml') {
    const rounded = scaled >= 100 ? Math.round(scaled / 5) * 5 : Math.round(scaled);
    if (normUnit === 'g' && rounded >= 1000) {
      return `${(rounded / 1000).toFixed(2).replace(/\.?0+$/, '')} kg`;
    }
    if (normUnit === 'ml' && rounded >= 1000) {
      return `${(rounded / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
    }
    return `${Math.max(1, rounded)} ${normUnit}`;
  }
  if (normUnit === 'kg' || normUnit === 'l') {
    const rounded = scaled > 0 ? Math.max(0.01, Number(scaled.toFixed(2))) : 0;
    return `${rounded} ${normUnit === 'l' ? 'L' : 'kg'}`;
  }

  // Discrete countable items (leaves, pods, cloves, eggs, medium/large produce)
  const discrete = formatDiscreteCount(scaled, trimmedUnit);
  if (discrete) return discrete;

  return `${toKitchenFraction(scaled)}${trimmedUnit ? ` ${trimmedUnit}` : ''}`;
}

/**
 * Splits a leading culinary quantity from an ingredient string (e.g. "3 lb cubed beef" ->
 * { quantity: "3 lb", rest: "cubed beef" }) so box-kit and text-embedded lines can render
 * amounts with canonical measurement tokens.
 */
export function splitLeadingQuantity(text: string): { quantity: string | null; rest: string } {
  const trimmed = text.trim();
  const forMatch = trimmed.match(/^(For\s+\d+)\s+(.+)$/i);
  if (forMatch) return { quantity: forMatch[1].trim(), rest: forMatch[2].trim() };
  const match = trimmed.match(
    /^(\d+(?:\s+\d+\/\d+|[./]\d+)?(?:\s*(?:to|–|-)\s*\d+(?:\s+\d+\/\d+|[./]\d+)?)?(?:\s*(?:cups?|tbsp|tsp|fl\s*oz|oz|lbs?|lb|g|kg|ml|l|qt|pints?|cans?|cloves?|sprigs?|pods?|leaves?|stalks?|bunches?|pieces?|packs?|pouches?|jars?|tins?|bottles?|sets?|boxes?|bags?|sachets?|mixes?|tubs?)\b)?)\s+(.+)$/i
  );
  if (!match) return { quantity: null, rest: trimmed };
  return { quantity: match[1].trim(), rest: match[2].trim() };
}

export function toKitchenFraction(value: number): string {
  if (value <= 0) return '0';
  const whole = Math.floor(value);
  const frac = value - whole;

  const fractions: [number, string][] = [
    [0, ''],
    [0.125, '1/8'],
    [0.25, '1/4'],
    [0.333, '1/3'],
    [0.5, '1/2'],
    [0.666, '2/3'],
    [0.75, '3/4'],
    [1, '1'],
  ];

  let closest = fractions[0];
  let minDiff = Math.abs(frac - closest[0]);
  for (const candidate of fractions) {
    const diff = Math.abs(frac - candidate[0]);
    if (diff < minDiff || (diff === minDiff && candidate[0] > closest[0])) {
      minDiff = diff;
      closest = candidate;
    }
  }

  if (closest[0] === 1) {
    return `${whole + 1}`;
  }
  if (whole === 0) {
    if (closest[1]) return closest[1];
    const rounded = value.toFixed(1).replace(/\.0$/, '');
    return rounded === '0' ? '0.1' : rounded;
  }
  return closest[1] ? `${whole} ${closest[1]}` : `${whole}`;
}

export function formatMinutesReadable(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}

export function formatClockFromOffset(
  arrivalHour: number,
  arrivalMinute: number,
  offsetMinutes: number
): string {
  const baseTotal = arrivalHour * 60 + arrivalMinute;
  let target = baseTotal + offsetMinutes;
  while (target < 0) target += 1440;
  target = target % 1440;
  const h24 = Math.floor(target / 60);
  const m = target % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimerSeconds(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimelineScrubValueText(
  remainingSeconds: number,
  serveHour: number,
  serveMinute: number
): string {
  const clampedSeconds = Number.isFinite(remainingSeconds)
    ? Math.max(0, Math.round(remainingSeconds))
    : 0;
  const clockTime = formatClockFromOffset(
    serveHour,
    serveMinute,
    -Math.ceil(clampedSeconds / 60)
  );
  if (clampedSeconds === 0) {
    return `Serving window, ${clockTime}`;
  }

  const hours = Math.floor(clampedSeconds / 3600);
  const minutes = Math.floor((clampedSeconds % 3600) / 60);
  const seconds = clampedSeconds % 60;
  const parts: string[] = [];

  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
  if (seconds > 0) parts.push(`${seconds} ${seconds === 1 ? 'second' : 'seconds'}`);

  return `${parts.join(' ')} before serving, ${clockTime}`;
}

export { configureVoiceEngine } from './voiceConfig';
export type { VoiceEngineConfigOptions } from './voiceConfig';

export {
  DINNER_SERVE_READY_CUE,
  GHANAIAN_PHONETIC_MAP,
  NO_PRESET_TIMER_CUE,
  clearLiveBlobCache,
  getNaturalWebVoices,
  getPantryPhraseFallbackIds,
  getVoiceEngineStatus,
  hasStudioClip,
  loadVoiceManifest,
  makeDishClipId,
  makePantryClipId,
  makePhraseClipId,
  makeStepClipId,
  normalizeForSpeech,
  pickBestWebVoice,
  registerExternalSpeechStopper,
  scoreWebVoice,
  slugifyClipKey,
  speakPronunciation,
  speakRecipeStep,
  splitIntoNaturalChunks,
  stopSpeech,
} from './voiceEngine';
export type {
  SpeakOptions,
  VoiceEngineStatus,
  VoiceManifest,
  VoiceOptionInfo,
} from './voiceEngine';

export function playTimerChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.5);
    });
  } catch {
    // Graceful no-op if audio blocked
  }
}
