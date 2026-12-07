import type { MarketSection } from '../types/cookbook';

export type PantryStatus = 'buy' | 'pantry_staple' | 'tap_water';

export type RetailPackUnit =
  | 'bag'
  | 'bottle'
  | 'jar'
  | 'can'
  | 'tin'
  | 'carton'
  | 'box'
  | 'pack'
  | 'bunch'
  | 'head'
  | 'hand'
  | 'lb'
  | 'kg'
  | 'each';

export interface RetailPackInput {
  name: string;
  quantity: number | null;
  unit: string;
  displayAmount: string;
  marketSection: MarketSection;
  /** Exact dimensional totals when supplied (e.g. from Dinner Clock orchestrator) */
  weightGrams?: number;
  volumeMl?: number;
  countAmount?: number;
  countUnit?: string;
  unitSystem?: 'us' | 'metric';
}

export interface RetailPackConversion {
  /** Clean grocery store item name stripped of prep verbs & notes */
  retailName: string;
  /** Original recipe requirement text (e.g. "3 1/3 cups") */
  recipeNeedLabel: string;
  /** Default integer count of retail packs/units to buy */
  packCount: number;
  /** Retail container/sellable unit */
  packUnit: RetailPackUnit;
  /** Size of a single retail pack (e.g. "2 lb bag", "16 fl oz bottle", "whole") */
  packSizeLabel: string;
  /** Human-readable buy summary (e.g. "1 × 2 lb bag", "3 fresh limes", "3 lb") */
  retailSummary: string;
  /** Optional friendly pantry note when a retail pack leaves useful extras */
  leftoverNote?: string;
  /** Whether item should be bought, auto-unchecked as a home pantry staple, or skipped as tap water */
  pantryStatus: PantryStatus;
  /** Realistic estimated USD per single retail pack/unit */
  unitPackPriceUsd: number;
  /** Instacart Developer Platform quantity for 1× default packCount */
  idpUnitMultiplier: number;
  /** Official Instacart IDP unit enum (pound, kilogram, each, bunch, can, jar, bag, bottle, etc.) */
  idpUnit: string;
}

const WEIGHT_TO_G: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  kilogram: 1000,
  kilograms: 1000,
  oz: 28.3495,
  ounce: 28.3495,
  ounces: 28.3495,
  lb: 453.592,
  lbs: 453.592,
  pound: 453.592,
  pounds: 453.592,
};

const VOLUME_TO_ML: Record<string, number> = {
  ml: 1,
  milliliter: 1,
  milliliters: 1,
  l: 1000,
  liter: 1000,
  liters: 1000,
  tsp: 4.92892,
  teaspoon: 4.92892,
  teaspoons: 4.92892,
  tbsp: 14.7868,
  tablespoon: 14.7868,
  tablespoons: 14.7868,
  'fl oz': 29.5735,
  cup: 236.588,
  cups: 236.588,
  'packed cup': 236.588,
  'packed cups': 236.588,
  quart: 946.353,
  quarts: 946.353,
  qt: 946.353,
};

function parseMixedFraction(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  // Mixed fraction e.g. "3 1/3" or "1 1/2"
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    return den > 0 ? Number(mixed[1]) + Number(mixed[2]) / den : null;
  }
  // Simple fraction e.g. "1/3" or "2/3"
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    return den > 0 ? Number(frac[1]) / den : null;
  }
  const num = Number(s);
  return Number.isFinite(num) ? num : null;
}

interface ParsedDimensions {
  grams: number;
  ml: number;
  count: number;
  countUnit: string;
}

/**
 * Extracts dimensional measurements (grams, ml, or discrete count) from either
 * structured orchestrator fields, `(quantity, unit)` pairs, or formatted display strings
 * like `"3 1/3 cups"`, `"2 lb 6 oz"`, `"1 1/2 large"`, or `"2 28-oz cans"`.
 */
function resolveDimensions(input: RetailPackInput): ParsedDimensions {
  let grams = input.weightGrams && input.weightGrams > 0 ? input.weightGrams : 0;
  let ml = input.volumeMl && input.volumeMl > 0 ? input.volumeMl : 0;
  let count = input.countAmount && input.countAmount > 0 ? input.countAmount : 0;
  let countUnit = (input.countUnit || '').trim().toLowerCase();

  if (grams > 0 || ml > 0 || count > 0) {
    return { grams, ml, count, countUnit };
  }

  // Try structured (quantity, unit) when unit is real (not placeholder "each" on a rich displayAmount)
  const rawUnit = (input.unit || '').trim().toLowerCase();
  if (
    input.quantity !== null &&
    Number.isFinite(input.quantity) &&
    input.quantity > 0 &&
    rawUnit !== 'each'
  ) {
    if (rawUnit in WEIGHT_TO_G) {
      return { grams: input.quantity * WEIGHT_TO_G[rawUnit], ml: 0, count: 0, countUnit: '' };
    }
    if (rawUnit in VOLUME_TO_ML) {
      return { grams: 0, ml: input.quantity * VOLUME_TO_ML[rawUnit], count: 0, countUnit: '' };
    }
    // Check embedded can weight like "28-oz cans" or "6-oz can" or "12-oz can"
    const canOz = rawUnit.match(/(\d+(?:\.\d+)?)\s*-?\s*oz/);
    if (canOz) {
      return {
        grams: input.quantity * Number(canOz[1]) * 28.3495,
        ml: 0,
        count: input.quantity,
        countUnit: 'can',
      };
    }
    return { grams: 0, ml: 0, count: input.quantity, countUnit: rawUnit };
  }

  // Fallback: parse formatted displayAmount string (e.g. "3 1/3 cups", "2 lb 6 oz", "1 1/2 large")
  const parseText = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    // Compound US weight: "2 lb 6 oz"
    const lbOz = text.match(/(\d+(?:\.\d+)?)\s*lbs?\s+(\d+(?:\.\d+)?)\s*oz/i);
    if (lbOz) {
      grams += Number(lbOz[1]) * 453.592 + Number(lbOz[2]) * 28.3495;
      return;
    }

    // Range like "3 to 4 ripe plantains" -> take upper bound
    const rangeLead = text.match(/^(\d+(?:\.\d+)?)\s*(?:to|-|–)\s*(\d+(?:\.\d+)?)\b\s*(lbs?|pounds?|kg|g|oz|cups?|ml|l|[a-z-]+)?/i);
    if (rangeLead) {
      const upper = Number(rangeLead[2]);
      const u = (rangeLead[3] || '').trim().toLowerCase();
      if (u in WEIGHT_TO_G) {
        grams += upper * WEIGHT_TO_G[u];
      } else if (u in VOLUME_TO_ML) {
        ml += upper * VOLUME_TO_ML[u];
      } else {
        count += upper;
        if (!countUnit && u) countUnit = u;
      }
      return;
    }

    // Split on "+" for merged multi-part summaries like "1 lb + 2 whole"
    const segments = text.split('+').map((s) => s.trim());
    for (const seg of segments) {
      const canMatch = seg.match(/^(\d+(?:\s+\d+\/\d+|\.\d+|\/\d+)?)\s+(\d+(?:\.\d+)?)\s*-?\s*oz\s+(can|tin)s?/i);
      if (canMatch) {
        const n = parseMixedFraction(canMatch[1]) ?? 1;
        const oz = Number(canMatch[2]);
        grams += n * oz * 28.3495;
        count += n;
        countUnit = canMatch[3].toLowerCase();
        continue;
      }

      const m = seg.match(
        /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*(fl\s+oz|packed\s+cups?|kg|kilograms?|g|grams?|lbs?|pounds?|oz|ounces?|ml|milliliters?|l|liters?|cups?|tbsp|tablespoons?|tsp|teaspoons?|quarts?|qt|[a-z-]+)?/i
      );
      if (!m) continue;
      const val = parseMixedFraction(m[1]);
      if (val === null || val <= 0) continue;
      const u = (m[2] || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (u in WEIGHT_TO_G) {
        grams += val * WEIGHT_TO_G[u];
      } else if (u in VOLUME_TO_ML) {
        ml += val * VOLUME_TO_ML[u];
      } else {
        count += val;
        if (!countUnit && u) countUnit = u;
      }
    }
  };

  parseText(input.displayAmount || '');
  if (grams === 0 && ml === 0 && count === 0) {
    // Kit freshItemsNeeded entries embed leading quantities in the name (e.g. "3 lb cubed beef sirloin")
    parseText(input.name || '');
  }

  return { grams, ml, count, countUnit };
}

/**
 * Strips recipe preparation instructions, leading kit quantities, and parenthetical culinary notes
 * so store search & Instacart line items match real grocery products cleanly.
 */
export function cleanRetailProductName(rawName: string): string {
  const cleaned = rawName
    .replace(/\([^)]*\)/g, '')
    .replace(/^\d+(?:\s*(?:to|-|–)\s*\d+|\.\d+|\s+\d+\/\d+|\/\d+)?\s*(?:fl\s+oz|lbs?|pounds?|kg|g|oz|cups?|ml|l|whole)?\s+/i, '')
    .replace(/,\s*(finely|coarsely|thinly|thickly|lightly|freshly|thoroughly|well|peeled|sliced|diced|minced|chopped|grated|crushed|beaten|divided|boned|flaked|warmed|chilled|fully|plus\s+more|to\s+taste|starting\s+amount|adjusted|then\s+adjust|only\s+as\s+needed|for\s+.*).*$/i, '')
    .replace(/\s+to\s+taste$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return rawName.trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function pluralize(n: number, singular: string, plural?: string): string {
  if (n === 1) return singular;
  if (plural) return plural;
  if (/\bfish$/i.test(singular)) return singular;
  if (singular.endsWith('ch') || singular.endsWith('sh') || singular.endsWith('x') || singular.endsWith('s')) {
    return `${singular}es`;
  }
  return `${singular}s`;
}

/** Pack overrides edit a copyable list, not a retailer cart quantity. */
export function stepRetailPackCount(current: number, delta: -1 | 1): number {
  const packs = Number.isFinite(current) ? Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, Math.round(current))) : 1;
  return Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, packs + delta));
}

export function formatRetailPackLabel(
  packCount: number,
  packUnit: RetailPackUnit,
  packSizeLabel: string
): string {
  const count = Math.max(1, Math.round(packCount));

  // Direct weight increments (e.g. butcher "3 lb" or "1.5 kg")
  if (packUnit === 'lb') {
    return `${count} lb`;
  }
  if (packUnit === 'kg') {
    if (packSizeLabel === '500 g') {
      const totalG = count * 500;
      return totalG >= 1000
        ? `${(totalG / 1000).toFixed(1).replace(/\.0$/, '')} kg`
        : `${totalG} g`;
    }
    return `${count} kg`;
  }

  // Whole discrete items (e.g. "3 fresh limes", "2 whole", "4 whole plantains")
  if (packUnit === 'each') {
    if (packSizeLabel === 'whole') return `${count} whole`;
    return `${count} ${pluralize(count, packSizeLabel)}`;
  }

  if (packUnit === 'bunch' || packUnit === 'head' || packUnit === 'hand') {
    if (packSizeLabel === packUnit) {
      return `${count} ${pluralize(count, packUnit)}`;
    }
    return `${count} × ${packSizeLabel}`;
  }

  return `${count} × ${packSizeLabel}`;
}

/**
 * Formats an Instacart line item display string without repeating the product noun
 * (e.g. ("3 fresh limes", "Fresh Limes") -> "3 fresh limes", while
 * ("1 × 2 lb bag", "Golden Sella Basmati Rice") -> "1 × 2 lb bag Golden Sella Basmati Rice").
 */
export function buildInstacartDisplayText(retailSummary: string, retailName: string): string {
  const summary = retailSummary.trim();
  const name = retailName.trim();
  if (!summary) return name;
  if (!name) return summary;

  const summaryLower = summary.toLowerCase();
  const nameLower = name.toLowerCase();
  if (summaryLower.includes(nameLower)) {
    return summary;
  }

  // Avoid redundancy like "4 whole plantains Ripe Yellow Plantains" or "2 whole fish Whole Cleaned Tilapia"
  const lastWord = nameLower.split(/\s+/).pop() || '';
  const singularLast = lastWord.replace(/s$/, '');
  const numericLead = summary.match(/^(\d+)\s+(?:whole|fresh)\s+(.+)$/i);
  if (
    numericLead &&
    (summaryLower.includes('fish') || (singularLast.length >= 4 && numericLead[2].toLowerCase().includes(singularLast)))
  ) {
    return `${numericLead[1]} ${name}`;
  }

  return `${summary} ${name}`;
}

function makePack(params: {
  retailName: string;
  recipeNeedLabel: string;
  packCount: number;
  packUnit: RetailPackUnit;
  packSizeLabel: string;
  unitPackPriceUsd: number;
  pantryStatus?: PantryStatus;
  leftoverNote?: string;
  idpUnit?: string;
  idpUnitMultiplier?: number;
}): RetailPackConversion {
  const count = Math.max(params.pantryStatus === 'tap_water' ? 0 : 1, Math.round(params.packCount));
  const summary =
    params.pantryStatus === 'tap_water'
      ? 'From home tap'
      : formatRetailPackLabel(count, params.packUnit, params.packSizeLabel);

  const defaultIdpUnitMap: Record<RetailPackUnit, string> = {
    bag: 'bag',
    bottle: 'bottle',
    jar: 'jar',
    can: 'can',
    tin: 'can',
    carton: 'carton',
    box: 'box',
    pack: 'package',
    bunch: 'bunch',
    head: 'head',
    hand: 'each',
    lb: 'pound',
    kg: 'kilogram',
    each: 'each',
  };

  return {
    retailName: params.retailName,
    recipeNeedLabel: params.recipeNeedLabel || 'As needed',
    packCount: count,
    packUnit: params.packUnit,
    packSizeLabel: params.packSizeLabel,
    retailSummary: summary,
    leftoverNote: params.leftoverNote,
    pantryStatus: params.pantryStatus ?? 'buy',
    unitPackPriceUsd: params.unitPackPriceUsd,
    idpUnitMultiplier: params.idpUnitMultiplier ?? 1,
    idpUnit: params.idpUnit ?? defaultIdpUnitMap[params.packUnit],
  };
}

/**
 * Converts a recipe or consolidated Dinner Clock ingredient into a realistic,
 * store-buyable retail pack size (e.g., `3 1/3 cups basmati rice` -> `1 × 2 lb bag`,
 * `1/3 cup fresh lime juice` -> `3 fresh limes`, `1 1/2 bell peppers` -> `2 whole`).
 */
export function convertToRetailPack(input: RetailPackInput): RetailPackConversion {
  const unitSystem = input.unitSystem ?? 'us';
  const lower = input.name.normalize('NFC').toLowerCase();
  const dims = resolveDimensions(input);
  const recipeNeed = (input.displayAmount || '').trim() || 'As needed';
  const cleanName = cleanRetailProductName(input.name);

  // 1. Tap water & home ice — never sent to Instacart
  const isPureWater =
    /\bwater\b/i.test(lower) &&
    !/\b(stock|broth|coconut|rose|orange\s+blossom|milk)\b/i.test(lower);
  const isIce = /\b(fresh\s+ice|ice\s+cubes?)\b/i.test(lower);
  if (isPureWater || isIce) {
    return makePack({
      retailName: isIce ? 'Ice' : 'Water',
      recipeNeedLabel: recipeNeed,
      packCount: 0,
      packUnit: 'each',
      packSizeLabel: 'from home',
      unitPackPriceUsd: 0,
      pantryStatus: 'tap_water',
    });
  }

  // 2. Salt & Pepper — auto-unchecked pantry staples
  if (/\bsalt\b/i.test(lower) && !/\b(salted|unsalted|tilapia|fish|koobi)\b/i.test(lower)) {
    return makePack({
      retailName: /flaky|lime/i.test(lower) ? 'Flaky Sea Salt' : 'Fine Sea / Kosher Salt',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'box',
      packSizeLabel: unitSystem === 'metric' ? '500 g box' : '16 oz box',
      unitPackPriceUsd: 3,
      pantryStatus: 'pantry_staple',
      leftoverNote: 'Pantry staple · likely on hand',
    });
  }

  if (/\b(black\s+pepper|white\s+or\s+black\s+pepper|peppercorns?)\b/i.test(lower)) {
    return makePack({
      retailName: 'Black Pepper',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'jar',
      packSizeLabel: unitSystem === 'metric' ? '55 g jar' : '2 oz jar',
      unitPackPriceUsd: 4,
      pantryStatus: 'pantry_staple',
      leftoverNote: 'Pantry staple · likely on hand',
    });
  }

  if (/\bbaking\s+soda\b/i.test(lower)) {
    return makePack({
      retailName: 'Baking Soda',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'box',
      packSizeLabel: unitSystem === 'metric' ? '450 g box' : '16 oz box',
      unitPackPriceUsd: 2,
      pantryStatus: 'pantry_staple',
      leftoverNote: 'Pantry staple · likely on hand',
    });
  }

  // 3. Rice (Basmati, Golden Sella, Jasmine, Parboiled, White) — ~195 g per cup
  if (/\brice\b/i.test(lower) && !/\b(vinegar|wine|noodle)\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? (dims.ml / 236.588) * 195 : 400;
    const riceTitle = /golden\s+sella|parboiled/i.test(lower)
      ? 'Golden Sella Basmati Rice'
      : /jasmine/i.test(lower)
        ? 'Jasmine Long-Grain Rice'
        : 'Long-Grain Basmati Rice';

    if (unitSystem === 'metric') {
      if (grams <= 1000) {
        return makePack({
          retailName: riceTitle,
          recipeNeedLabel: recipeNeed,
          packCount: 1,
          packUnit: 'bag',
          packSizeLabel: '1 kg bag',
          unitPackPriceUsd: 5,
          leftoverNote: grams <= 650 ? 'Extra rice saved for next cook' : undefined,
        });
      }
      const bags2kg = Math.ceil(grams / 2000);
      return makePack({
        retailName: riceTitle,
        recipeNeedLabel: recipeNeed,
        packCount: bags2kg,
        packUnit: 'bag',
        packSizeLabel: '2 kg bag',
        unitPackPriceUsd: 9,
      });
    }

    if (grams <= 907) {
      return makePack({
        retailName: riceTitle,
        recipeNeedLabel: recipeNeed,
        packCount: 1,
        packUnit: 'bag',
        packSizeLabel: '2 lb bag',
        unitPackPriceUsd: 5.5,
        leftoverNote: grams <= 620 ? 'Extra rice saved for next cook' : undefined,
      });
    }
    const bags5lb = Math.ceil(grams / 2268);
    return makePack({
      retailName: riceTitle,
      recipeNeedLabel: recipeNeed,
      packCount: bags5lb,
      packUnit: 'bag',
      packSizeLabel: '5 lb bag',
      unitPackPriceUsd: 11,
    });
  }

  // 4. Dried Black-Eyed Peas / Cowpeas — ~180 g per cup
  if (/\b(black-eyed\s+peas|cowpeas|dried\s+beans?)\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? (dims.ml / 236.588) * 180 : 340;
    if (unitSystem === 'metric') {
      const bags = Math.max(1, Math.ceil(grams / 500));
      return makePack({
        retailName: 'Dried Black-Eyed Peas',
        recipeNeedLabel: recipeNeed,
        packCount: bags,
        packUnit: 'bag',
        packSizeLabel: '500 g bag',
        unitPackPriceUsd: 3.5,
      });
    }
    const bags = Math.max(1, Math.ceil(grams / 454));
    return makePack({
      retailName: 'Dried Black-Eyed Peas',
      recipeNeedLabel: recipeNeed,
      packCount: bags,
      packUnit: 'bag',
      packSizeLabel: '1 lb bag',
      unitPackPriceUsd: 3.5,
    });
  }

  // 5. Flour, White Corn Flour & Cornmeal — ~125 g per cup
  if (
    /\b(all-purpose\s+flour|cornmeal|corn\s+flour|maize\s+(flour|meal)|cassava\s+flour|kokonte|millet\s+(flour|couscous)|black-eyed\s+pea\s+flour|bean\s+flour|cowpea\s+flour|fufu\s+flour)\b/i.test(
      lower
    )
  ) {
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? (dims.ml / 236.588) * 125 : 480;
    const isCassavaFlour = /\b(cassava\s+flour|kokonte|fufu\s+flour)\b/i.test(lower);
    const isMillet = /\bmillet\b/i.test(lower);
    const isBeanFlour = /\b(black-eyed\s+pea|bean|cowpea)\s+flour\b/i.test(lower);
    const isWhiteCorn = /\b(white\s+corn|white\s+maize|akple|roasted\s+fine\s+white\s+corn|unleavened\s+white\s+cornmeal)\b/i.test(lower);
    const isCorn = /\b(corn|maize)\b/i.test(lower);
    const title = isCassavaFlour
      ? /fufu/i.test(lower)
        ? 'Packaged Fufu Flour'
        : 'Cassava Flour (Kokonte)'
      : isMillet
        ? /couscous|thiakry|dèguè/i.test(lower)
          ? 'Pearl Millet Couscous (Thiakry)'
          : 'Pearl Millet Flour'
        : isBeanFlour
          ? 'Black-Eyed Pea (Cowpea) Flour'
          : isWhiteCorn
            ? 'Fine White Corn Flour (Maize Meal)'
            : isCorn
              ? 'Fine Yellow Cornmeal'
              : 'All-Purpose Flour';
    const bagGrams = unitSystem === 'metric' ? 1000 : 907;
    const bags = Math.max(1, Math.ceil(grams / bagGrams));
    return makePack({
      retailName: title,
      recipeNeedLabel: recipeNeed,
      packCount: bags,
      packUnit: 'bag',
      packSizeLabel: unitSystem === 'metric' ? '1 kg bag' : '2 lb bag',
      unitPackPriceUsd: isCassavaFlour || isMillet || isBeanFlour ? 5.5 : 4,
      pantryStatus: !isCorn && !isCassavaFlour && !isMillet && !isBeanFlour && grams <= 180 ? 'pantry_staple' : 'buy',
      leftoverNote: !isCorn && !isCassavaFlour && !isMillet && !isBeanFlour && grams <= 180 ? 'Pantry staple · likely on hand' : undefined,
    });
  }

  // Estimated cup weights follow the recipes' paired US and metric amounts.
  function specialtyGrams(gramsPerCup: number, fallback: number) {
    if (dims.grams > 0 || dims.ml > 0) return dims.grams + dims.ml / VOLUME_TO_ML.cup * gramsPerCup;
    return fallback;
  }

  // 5b. Ghanaian Specialty Pantry Staples (prevent misclassification into supermarket fresh produce/seafood)
  if (/\b(dried\s+shrimp|shrimp\s+powder)\b/i.test(lower)) {
    const grams = specialtyGrams(100, 50);
    const packs = Math.max(1, Math.ceil(grams / 100));
    return makePack({
      retailName: /ground|powder/i.test(lower) ? 'Ground Dried Shrimp' : 'Whole Sun-Dried Shrimp',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '100 g pack' : '3.5 oz pack',
      unitPackPriceUsd: 5.5,
    });
  }

  if (/\b(keta\s+schoolboys?|dried\s+anchov|abobi)\b/i.test(lower)) {
    const grams = specialtyGrams(80, 120);
    const packs = Math.max(1, Math.ceil(grams / 150));
    return makePack({
      retailName: 'Sun-Dried Anchovies (Keta Schoolboys)',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '150 g pack' : '5 oz pack',
      unitPackPriceUsd: 6,
    });
  }

  if (/\b(koobi|salted\s+dried\s+tilapia|bacalao)\b/i.test(lower)) {
    const grams = specialtyGrams(150, 150);
    const packs = Math.max(1, Math.ceil(grams / 225));
    return makePack({
      retailName: 'Koobi (Salted Dried Tilapia)',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '225 g pack' : '8 oz pack',
      unitPackPriceUsd: 6.5,
    });
  }

  if (/\b(momoni|lanhoin|fermented\s+salted\s+fish)\b/i.test(lower)) {
    return makePack({
      retailName: 'Momoni (Fermented Salted Fish)',
      recipeNeedLabel: recipeNeed,
      packCount: Math.max(1, Math.ceil(specialtyGrams(240, 15 * (dims.count || 1)) / 150)),
      packUnit: 'jar',
      packSizeLabel: unitSystem === 'metric' ? '150 g jar' : '5 oz jar',
      unitPackPriceUsd: 6,
    });
  }

  if (/\b(smoked\s+(mackerel|herring|catfish|tilapia|fish)|dried\s+fish\s+powder)\b/i.test(lower)) {
    const grams = specialtyGrams(/ground|powder/i.test(lower) ? 100 : 147, 250);
    const packs = Math.max(1, Math.ceil(grams / 340));
    return makePack({
      retailName: /herring/i.test(lower)
        ? 'Smoked Herring'
        : /catfish/i.test(lower)
          ? 'Smoked Catfish'
          : /powder/i.test(lower)
            ? 'Smoked Dried Fish Powder'
            : 'Smoked Mackerel / Smoked Fish',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '340 g pack' : '12 oz pack',
      unitPackPriceUsd: 7.5,
    });
  }

  if (/\b(zomi|red\s+palm\s+oil)\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : 120;
    const bottles = Math.max(1, Math.ceil(ml / 500));
    return makePack({
      retailName: 'Unrefined Red Palm Oil (Zomi)',
      recipeNeedLabel: recipeNeed,
      packCount: bottles,
      packUnit: 'bottle',
      packSizeLabel: unitSystem === 'metric' ? '500 ml bottle' : '16.9 fl oz bottle',
      unitPackPriceUsd: 8.5,
    });
  }

  if (/\b(palm\s+fruit\s+cream|palm\s+soup\s+base|banga)\b/i.test(lower)) {
    const grams = specialtyGrams(240, 400);
    const cans = Math.max(1, Math.ceil(grams / 800));
    return makePack({
      retailName: 'Canned Palm Fruit Cream (Abɛ)',
      recipeNeedLabel: recipeNeed,
      packCount: cans,
      packUnit: 'can',
      packSizeLabel: unitSystem === 'metric' ? '800 g tin' : '28 oz can',
      unitPackPriceUsd: 6.5,
    });
  }

  if (/\b(agushie|egusi|melon\s+seeds?)\b/i.test(lower)) {
    const grams = specialtyGrams(120, 180);
    const packs = Math.max(1, Math.ceil(grams / 250));
    return makePack({
      retailName: 'Ground Agushie (Melon Seeds)',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '250 g pack' : '8 oz pack',
      unitPackPriceUsd: 6,
    });
  }

  if (/\bgari\b/i.test(lower)) {
    const grams = specialtyGrams(150, 300);
    const bags = Math.max(1, Math.ceil(grams / 907));
    return makePack({
      retailName: 'Toasted Cassava Gari',
      recipeNeedLabel: recipeNeed,
      packCount: bags,
      packUnit: 'bag',
      packSizeLabel: unitSystem === 'metric' ? '1 kg bag' : '2 lb bag',
      unitPackPriceUsd: 5.5,
    });
  }

  if (/(?<![\p{L}\p{M}\p{N}_])(akyɛkɛ|akyeke|attiéké|attieke)(?![\p{L}\p{M}\p{N}_])/iu.test(lower)) {
    const grams = specialtyGrams(500 / 3, 500);
    const packs = Math.max(1, Math.ceil(grams / 500));
    return makePack({
      retailName: 'Akyɛkɛ (Attiéké Cassava Couscous)',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '500 g pack' : '16 oz pack',
      unitPackPriceUsd: 5,
    });
  }

  if (/\b(tiger\s+nuts?|atadwe)\b/i.test(lower)) {
    const grams = specialtyGrams(150, 300);
    const bags = Math.max(1, Math.ceil(grams / 454));
    return makePack({
      retailName: 'Dried Whole Tiger Nuts (Atadwe)',
      recipeNeedLabel: recipeNeed,
      packCount: bags,
      packUnit: 'bag',
      packSizeLabel: unitSystem === 'metric' ? '450 g bag' : '16 oz bag',
      unitPackPriceUsd: 7.5,
    });
  }

  if (/\b(shea\s+butter|nkuto)\b/i.test(lower)) {
    return makePack({
      retailName: 'Food-Grade Culinary Shea Butter (Nkuto)',
      recipeNeedLabel: recipeNeed,
      packCount: Math.max(1, Math.ceil(specialtyGrams(215, 80) / 250)),
      packUnit: 'jar',
      packSizeLabel: unitSystem === 'metric' ? '250 g jar' : '8 oz jar',
      unitPackPriceUsd: 8,
    });
  }

  // 6. Sugar
  if (/\b(granulated|white|brown)?\s*sugar\b/i.test(lower) && !/\bpea/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? (dims.ml / 236.588) * 200 : 150;
    const isSmall = grams <= 120;
    return makePack({
      retailName: 'Granulated Sugar',
      recipeNeedLabel: recipeNeed,
      packCount: Math.max(1, Math.ceil(grams / (unitSystem === 'metric' ? 1000 : 907))),
      packUnit: 'bag',
      packSizeLabel: unitSystem === 'metric' ? '1 kg bag' : '2 lb bag',
      unitPackPriceUsd: 4,
      pantryStatus: isSmall ? 'pantry_staple' : 'buy',
      leftoverNote: isSmall ? 'Pantry staple · likely on hand' : undefined,
    });
  }

  // 7. Neutral / Vegetable / Frying / Coconut Oil
  if (/\b(neutral|vegetable|canola|sunflower|grapeseed|frying|coconut)\s+(high-heat\s+|cooking\s+)?oil\b/i.test(lower) || /\bneutral\s+oil\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : dims.grams > 0 ? dims.grams * 1.08 : 60;
    const isSmall = ml <= 120; // <= 1/2 cup is standard pantry staple; frying quantities stay checked
    const isLargeFry = ml > 473;
    if (unitSystem === 'metric') {
      const bottleMl = isLargeFry ? 1000 : 500;
      const bottles = Math.max(1, Math.ceil(ml / bottleMl));
      return makePack({
        retailName: /frying/i.test(lower) ? 'Neutral Frying Oil' : 'Neutral Cooking Oil',
        recipeNeedLabel: recipeNeed,
        packCount: bottles,
        packUnit: 'bottle',
        packSizeLabel: isLargeFry ? '1 L bottle' : '500 ml bottle',
        unitPackPriceUsd: isLargeFry ? 6.5 : 4.5,
        pantryStatus: isSmall ? 'pantry_staple' : 'buy',
        leftoverNote: isSmall ? 'Pantry staple · likely on hand' : undefined,
      });
    }
    const bottleMl = isLargeFry ? 1420 : 473;
    const bottles = Math.max(1, Math.ceil(ml / bottleMl));
    return makePack({
      retailName: /frying/i.test(lower) ? 'Neutral Frying Oil' : 'Neutral Cooking Oil',
      recipeNeedLabel: recipeNeed,
      packCount: bottles,
      packUnit: 'bottle',
      packSizeLabel: isLargeFry ? '48 fl oz bottle' : '16 fl oz bottle',
      unitPackPriceUsd: isLargeFry ? 8.5 : 5,
      pantryStatus: isSmall ? 'pantry_staple' : 'buy',
      leftoverNote: isSmall ? 'Pantry staple · likely on hand' : undefined,
    });
  }

  // 8. Tomato Paste & Canned Tomatoes
  if (/tomato\s+paste/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? dims.ml * 1.1 : 170;
    const cans = Math.max(1, Math.ceil(grams / 170));
    return makePack({
      retailName: 'Tomato Paste',
      recipeNeedLabel: recipeNeed,
      packCount: cans,
      packUnit: 'can',
      packSizeLabel: unitSystem === 'metric' ? '170 g can' : '6 oz can',
      unitPackPriceUsd: 1.75,
    });
  }

  if (/\bwhole\s+peeled\s+tomatoes|crushed\s+tomatoes|canned\s+tomatoes\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : 794;
    const cans = Math.max(1, Math.ceil(grams / 794));
    return makePack({
      retailName: 'Whole Peeled Plum Tomatoes',
      recipeNeedLabel: recipeNeed,
      packCount: cans,
      packUnit: 'can',
      packSizeLabel: unitSystem === 'metric' ? '800 g can' : '28 oz can',
      unitPackPriceUsd: 3.5,
    });
  }

  if (/corned\s+beef/i.test(lower)) {
    const cans = Math.max(1, Math.ceil((dims.grams > 0 ? dims.grams : 340) / 340));
    return makePack({
      retailName: 'Canned Corned Beef',
      recipeNeedLabel: recipeNeed,
      packCount: cans,
      packUnit: 'can',
      packSizeLabel: unitSystem === 'metric' ? '340 g can' : '12 oz can',
      unitPackPriceUsd: 5.5,
    });
  }

  if (/\b(sardines?|tuna)\b/i.test(lower)) {
    const tins = Math.max(1, Math.ceil((dims.grams > 0 ? dims.grams : 125) / 125));
    return makePack({
      retailName: 'Sardines in Oil',
      recipeNeedLabel: recipeNeed,
      packCount: tins,
      packUnit: 'tin',
      packSizeLabel: unitSystem === 'metric' ? '125 g tin' : '4.4 oz tin',
      unitPackPriceUsd: 3,
    });
  }

  // 9. Peanut Butter / Groundnut Paste & Roasted Peanuts
  if (/\b(peanut\s+butter|groundnut\s+paste)\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? (dims.ml / 236.588) * 255 : 255;
    const jars = Math.max(1, Math.ceil(grams / 454));
    return makePack({
      retailName: 'Unsweetened Smooth Peanut Butter',
      recipeNeedLabel: recipeNeed,
      packCount: jars,
      packUnit: 'jar',
      packSizeLabel: unitSystem === 'metric' ? '450 g jar' : '16 oz jar',
      unitPackPriceUsd: 5.5,
      leftoverNote: grams <= 260 ? 'Extra jar left for soups & sauces' : undefined,
    });
  }

  if (/\bpeanuts?\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? (dims.ml / 236.588) * 145 : 145;
    const packs = Math.max(1, Math.ceil(grams / 454));
    return makePack({
      retailName: 'Dry-Roasted Unsalted Peanuts',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: unitSystem === 'metric' ? 'pack' : 'jar',
      packSizeLabel: unitSystem === 'metric' ? '450 g pack' : '16 oz jar',
      unitPackPriceUsd: 5,
    });
  }

  // 10. Eggs -> 12-count carton(s)
  if (/\beggs?\b/i.test(lower) && !/\bgarden\s+egg|eggplant\b/i.test(lower)) {
    const eggCount = dims.count > 0 ? Math.ceil(dims.count) : dims.grams > 0 ? Math.ceil(dims.grams / 50) : 6;
    const cartons = Math.max(1, Math.ceil(eggCount / 12));
    return makePack({
      retailName: 'Large Eggs',
      recipeNeedLabel: recipeNeed,
      packCount: cartons,
      packUnit: 'carton',
      packSizeLabel: '12-count carton',
      unitPackPriceUsd: 5,
    });
  }

  // 11. Stock, Broth, Evaporated Milk, Yogurt, Juice, Spirits
  if (/\b(stock|broth)\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : 600;
    const cartons = Math.max(1, Math.ceil(ml / (unitSystem === 'metric' ? 1000 : 946)));
    return makePack({
      retailName: /veg/i.test(lower) ? 'Low-Sodium Vegetable Broth' : 'Low-Sodium Chicken Stock',
      recipeNeedLabel: recipeNeed,
      packCount: cartons,
      packUnit: 'carton',
      packSizeLabel: unitSystem === 'metric' ? '1 L carton' : '32 fl oz carton',
      unitPackPriceUsd: 4,
    });
  }

  if (/\bevaporated\s+milk\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : 180;
    const cans = Math.max(1, Math.ceil(ml / 355));
    return makePack({
      retailName: 'Evaporated Milk',
      recipeNeedLabel: recipeNeed,
      packCount: cans,
      packUnit: 'can',
      packSizeLabel: unitSystem === 'metric' ? '355 ml can' : '12 fl oz can',
      unitPackPriceUsd: 2.5,
    });
  }

  if (/\b(yogurt|kefir|buttermilk)\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : 950;
    const bottles = Math.max(1, Math.ceil(ml / (unitSystem === 'metric' ? 1000 : 946)));
    return makePack({
      retailName: 'Plain Drinkable Yogurt / Kefir',
      recipeNeedLabel: recipeNeed,
      packCount: bottles,
      packUnit: 'bottle',
      packSizeLabel: unitSystem === 'metric' ? '1 L bottle' : '32 fl oz bottle',
      unitPackPriceUsd: 5.5,
    });
  }

  if (/\bpineapple\s+juice\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : 240;
    const bottles = Math.max(1, Math.ceil(ml / (unitSystem === 'metric' ? 1000 : 946)));
    return makePack({
      retailName: '100% Pineapple Juice',
      recipeNeedLabel: recipeNeed,
      packCount: bottles,
      packUnit: 'bottle',
      packSizeLabel: unitSystem === 'metric' ? '1 L bottle' : '32 fl oz bottle',
      unitPackPriceUsd: 4.5,
    });
  }

  if (/\b(tequila|mezcal|cointreau|orange\s+liqueur|triple\s+sec)\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : 360;
    const bottles = Math.max(1, Math.ceil(ml / 750));
    return makePack({
      retailName: cleanName,
      recipeNeedLabel: recipeNeed,
      packCount: bottles,
      packUnit: 'bottle',
      packSizeLabel: '750 ml bottle',
      unitPackPriceUsd: 28,
    });
  }

  if (/\b(agave|honey|simple\s+syrup)\b/i.test(lower)) {
    return makePack({
      retailName: /honey/i.test(lower) ? 'Pure Honey' : 'Organic Agave Syrup',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'bottle',
      packSizeLabel: unitSystem === 'metric' ? '330 ml bottle' : '11.75 oz bottle',
      unitPackPriceUsd: 6,
    });
  }

  if (/\bvanilla\s+extract\b/i.test(lower)) {
    return makePack({
      retailName: 'Pure Vanilla Extract',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'bottle',
      packSizeLabel: unitSystem === 'metric' ? '60 ml bottle' : '2 fl oz bottle',
      unitPackPriceUsd: 6.5,
    });
  }

  // 12. Dried Spices, Dried Herbs, Yeast, Skewers
  if (/\binstant\s+dry\s+yeast\b/i.test(lower)) {
    return makePack({
      retailName: 'Instant Dry Yeast',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'pack',
      packSizeLabel: '3-packet strip',
      unitPackPriceUsd: 2.5,
    });
  }

  if (
    /\bskewers?\b/i.test(cleanName.toLowerCase()) &&
    !/\b(mushrooms?|beef|chicken|gizzard|shrimp|fish)\b/i.test(lower)
  ) {
    return makePack({
      retailName: '10-Inch Bamboo Skewers',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'pack',
      packSizeLabel: '50-count pack',
      unitPackPriceUsd: 3.5,
    });
  }

  if (
    /\b(bay\s+lea|dried\s+thyme|rosemary|paprika|garlic\s+powder|ground\s+ginger|nutmeg|cloves|cayenne|curry\s+powder|aniseed)\b/i.test(
      lower
    ) &&
    !/\bfresh\s+thyme\b/i.test(lower)
  ) {
    const isBayOrCommon = /\b(bay\s+lea|garlic\s+powder|paprika)\b/i.test(lower);
    return makePack({
      retailName: cleanName,
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: 'jar',
      packSizeLabel: unitSystem === 'metric' ? '50 g jar' : '2 oz jar',
      unitPackPriceUsd: 4.5,
      pantryStatus: isBayOrCommon ? 'pantry_staple' : 'buy',
      leftoverNote: isBayOrCommon ? 'Pantry staple · likely on hand' : undefined,
    });
  }

  // 13. Produce — Smart Fresh Conversions (no "1/3 cup lime juice" or "2/3 set" or "1 1/2 peppers"!)
  if (/\blime\s+juice\b/i.test(lower)) {
    const ml = dims.ml > 0 ? dims.ml : 60;
    // 1 medium lime yields ~30 ml (2 tbsp) juice
    const limes = Math.max(2, Math.ceil(ml / 30));
    return makePack({
      retailName: 'Fresh Limes',
      recipeNeedLabel: recipeNeed,
      packCount: limes,
      packUnit: 'each',
      packSizeLabel: 'fresh lime',
      unitPackPriceUsd: 0.65,
      idpUnit: 'each',
    });
  }

  if (/\bpineapple\b/i.test(lower)) {
    const withLimes = /\blime\b/i.test(lower);
    return makePack({
      retailName: withLimes ? 'Fresh Pineapple & Limes' : 'Whole Fresh Pineapple',
      recipeNeedLabel: recipeNeed,
      packCount: 1,
      packUnit: withLimes ? 'pack' : 'each',
      packSizeLabel: withLimes ? 'pineapple + 2 limes' : 'whole pineapple',
      unitPackPriceUsd: withLimes ? 5.5 : 4.5,
    });
  }

  if (/\b(limes?|lemons?)\b/i.test(lower)) {
    const isLemon = /\blemon/i.test(lower);
    const count = dims.count > 0 ? Math.max(1, Math.ceil(dims.count)) : 2;
    return makePack({
      retailName: isLemon ? 'Fresh Lemons' : 'Fresh Limes',
      recipeNeedLabel: recipeNeed,
      packCount: count,
      packUnit: 'each',
      packSizeLabel: isLemon ? 'fresh lemon' : 'fresh lime',
      unitPackPriceUsd: 0.65,
      idpUnit: 'each',
    });
  }

  if (/\bgarlic\b/i.test(lower)) {
    // 1 head garlic ≈ 10 cloves ≈ 50 g
    const heads =
      dims.count > 0
        ? Math.max(1, Math.ceil(dims.count / 10))
        : dims.grams > 0
          ? Math.max(1, Math.ceil(dims.grams / 50))
          : 1;
    return makePack({
      retailName: 'Fresh Garlic',
      recipeNeedLabel: recipeNeed,
      packCount: heads,
      packUnit: 'head',
      packSizeLabel: 'head',
      unitPackPriceUsd: 1.25,
    });
  }

  if (/\bginger\b/i.test(lower)) {
    // 1 medium fresh ginger hand ≈ 115 g (~4 oz)
    const grams = dims.grams > 0 ? dims.grams : dims.ml > 0 ? dims.ml * 0.6 : 90;
    const hands = Math.max(1, Math.ceil(grams / 115));
    return makePack({
      retailName: 'Fresh Ginger Root',
      recipeNeedLabel: recipeNeed,
      packCount: hands,
      packUnit: 'hand',
      packSizeLabel: unitSystem === 'metric' ? '120 g piece' : '4 oz piece',
      unitPackPriceUsd: 2,
    });
  }

  if (/\b(scotch\s+bonnet|habanero)\b/i.test(lower)) {
    const count = dims.count > 0 ? Math.ceil(dims.count) : dims.grams > 0 ? Math.ceil(dims.grams / 14) : 2;
    const packs = Math.max(1, Math.ceil(count / 6));
    return makePack({
      retailName: 'Scotch Bonnet / Habanero Peppers',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: '6-pepper pack',
      unitPackPriceUsd: 3.5,
    });
  }

  if (/\b(cilantro|parsley|scallions?|spring\s+onions?|green\s+onions?|african\s+basil|fresh\s+thyme|mint)\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : 45;
    const bunches = Math.max(1, Math.ceil(grams / 60));
    return makePack({
      retailName: /cilantro/i.test(lower)
        ? 'Fresh Cilantro'
        : /thyme/i.test(lower)
          ? 'Fresh Thyme'
          : /mint/i.test(lower)
            ? 'Fresh Mint'
            : cleanName,
      recipeNeedLabel: recipeNeed,
      packCount: bunches,
      packUnit: 'bunch',
      packSizeLabel: 'bunch',
      unitPackPriceUsd: 2,
    });
  }

  if (/\b(kontomire|cocoyam\s+leaves?|gboma|ayoyo|molokhia|ademe)\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : 400;
    const packs = Math.max(1, Math.ceil(grams / 400));
    const title = /\b(ayoyo|molokhia|ademe)\b/i.test(lower)
      ? 'Ayoyo / Molokhia Leaves'
      : /\bgboma\b/i.test(lower)
        ? 'Gboma (African Eggplant) Leaves'
        : 'Kontomire (Cocoyam Leaves)';
    return makePack({
      retailName: title,
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '400 g pack' : '14 oz pack',
      unitPackPriceUsd: 4.5,
    });
  }

  if (/\bspinach\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : 140;
    const packs = Math.max(1, Math.ceil(grams / 225));
    return makePack({
      retailName: 'Fresh Spinach / Greens',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '225 g bag' : '8 oz bag',
      unitPackPriceUsd: 4,
    });
  }

  if (/\bplantains?\b/i.test(lower)) {
    const count =
      dims.count > 0
        ? Math.max(1, Math.ceil(dims.count))
        : dims.grams > 0
          ? Math.max(1, Math.ceil(dims.grams / 230))
          : 3;
    const title = /green|unripe/i.test(lower)
      ? 'Green Unripe Plantains'
      : 'Ripe Yellow Plantains';
    return makePack({
      retailName: title,
      recipeNeedLabel: recipeNeed,
      packCount: count,
      packUnit: 'each',
      packSizeLabel: 'whole plantain',
      unitPackPriceUsd: 1,
    });
  }

  if (/\bbell\s+peppers?\b/i.test(lower)) {
    const count =
      dims.count > 0
        ? Math.max(1, Math.ceil(dims.count))
        : dims.grams > 0
          ? Math.max(1, Math.ceil(dims.grams / 170))
          : 2;
    return makePack({
      retailName: /green/i.test(lower) && !/red/i.test(lower) ? 'Green Bell Peppers' : 'Bell Peppers',
      recipeNeedLabel: recipeNeed,
      packCount: count,
      packUnit: 'each',
      packSizeLabel: 'whole',
      unitPackPriceUsd: 1.75,
    });
  }

  if (/\b(onions?|shallots?)\b/i.test(lower)) {
    const count =
      dims.count > 0
        ? Math.max(1, Math.ceil(dims.count))
        : dims.grams > 0
          ? Math.max(1, Math.ceil(dims.grams / 180))
          : 2;
    const title = /\bshallot/i.test(lower)
      ? 'Fresh Shallots'
      : /\bred\b/i.test(lower)
        ? 'Red Onions'
        : 'Yellow Onions';
    return makePack({
      retailName: title,
      recipeNeedLabel: recipeNeed,
      packCount: count,
      packUnit: 'each',
      packSizeLabel: 'whole',
      unitPackPriceUsd: 1.25,
    });
  }

  if (/\btomatoes\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : dims.count > 0 ? dims.count * 100 : 450;
    if (unitSystem === 'metric') {
      const halfKgs = Math.max(1, Math.ceil(grams / 500));
      return makePack({
        retailName: 'Roma / Plum Tomatoes',
        recipeNeedLabel: recipeNeed,
        packCount: halfKgs,
        packUnit: 'kg',
        packSizeLabel: '500 g',
        unitPackPriceUsd: 2.5,
        idpUnit: 'kilogram',
        idpUnitMultiplier: 0.5,
      });
    }
    const lbs = Math.max(1, Math.ceil(grams / 454));
    return makePack({
      retailName: 'Roma / Plum Tomatoes',
      recipeNeedLabel: recipeNeed,
      packCount: lbs,
      packUnit: 'lb',
      packSizeLabel: '1 lb',
      unitPackPriceUsd: 2.5,
    });
  }

  if (/\bmushrooms?\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : 227;
    const packs = Math.max(1, Math.ceil(grams / 227));
    return makePack({
      retailName: /king\s+oyster|shiitake/i.test(lower) ? 'King Oyster / Cremini Mushrooms' : 'Cremini Mushrooms',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '250 g pack' : '8 oz pack',
      unitPackPriceUsd: 4,
    });
  }

  if (/\bokra\b/i.test(lower)) {
    const grams = dims.grams > 0 ? dims.grams : 454;
    const packs = Math.max(1, Math.ceil(grams / 454));
    return makePack({
      retailName: 'Fresh Okra',
      recipeNeedLabel: recipeNeed,
      packCount: packs,
      packUnit: 'pack',
      packSizeLabel: unitSystem === 'metric' ? '500 g pack' : '1 lb pack',
      unitPackPriceUsd: 4.5,
    });
  }

  if (/\bavocado\b/i.test(lower)) {
    const count = Math.max(1, Math.ceil(dims.count || 1));
    return makePack({
      retailName: 'Ripe Avocado',
      recipeNeedLabel: recipeNeed,
      packCount: count,
      packUnit: 'each',
      packSizeLabel: 'whole',
      unitPackPriceUsd: 2,
    });
  }

  // 14. Butcher & Fishmonger — whole fresh fish or clean 1 lb / 500 g butcher packs
  const isCuredOrDriedSeafood = /\b(dried|ground|powder|smoked|salted|cured|koobi|momoni|anchov|schoolboy)\b/i.test(lower);
  const isProteinItem =
    !isCuredOrDriedSeafood &&
    (input.marketSection === 'Butcher & Fishmonger' ||
      /\b(tilapia|snapper|beef|sirloin|chicken|goat|oxtail|shrimp|prawns?|crabs?)\b/i.test(lower));
  if (isProteinItem) {
    if (/\b(tilapia|snapper)\b/i.test(lower)) {
      const fishCount = dims.count > 0 ? Math.max(1, Math.ceil(dims.count)) : 2;
      return makePack({
        retailName: /snapper/i.test(lower) ? 'Whole Red Snapper' : 'Whole Cleaned Tilapia',
        recipeNeedLabel: recipeNeed,
        packCount: fishCount,
        packUnit: 'each',
        packSizeLabel: 'whole fish',
        unitPackPriceUsd: /snapper/i.test(lower) ? 12 : 7,
      });
    }
    if (/\bcrabs?\b/i.test(lower)) {
      const crabs = dims.count > 0 ? Math.max(1, Math.ceil(dims.count)) : 2;
      return makePack({
        retailName: 'Fresh Blue Crabs',
        recipeNeedLabel: recipeNeed,
        packCount: crabs,
        packUnit: 'each',
        packSizeLabel: 'whole crab',
        unitPackPriceUsd: 4.5,
      });
    }
    if (/\b(shrimp|prawns?)\b/i.test(lower)) {
      const grams = dims.grams > 0 ? dims.grams : 454;
      const bags = Math.max(1, Math.ceil(grams / 454));
      return makePack({
        retailName: 'Raw Large Shrimp',
        recipeNeedLabel: recipeNeed,
        packCount: bags,
        packUnit: 'bag',
        packSizeLabel: unitSystem === 'metric' ? '500 g bag' : '1 lb bag',
        unitPackPriceUsd: 12,
      });
    }
    // Poultry, beef, goat, gizzards -> whole lb (US) or 500 g increments (metric)
    const grams = dims.grams > 0 ? dims.grams : 907;
    const pricePerHalfKg = /\b(beef|sirloin|goat|oxtail)\b/i.test(lower) ? 8.5 : 4.5;
    if (unitSystem === 'metric') {
      const halfKgs = Math.max(1, Math.ceil(grams / 500));
      return makePack({
        retailName: cleanName,
        recipeNeedLabel: recipeNeed,
        packCount: halfKgs,
        packUnit: 'kg',
        packSizeLabel: '500 g',
        unitPackPriceUsd: pricePerHalfKg,
        idpUnit: 'kilogram',
        idpUnitMultiplier: 0.5,
      });
    }
    const lbs = Math.max(1, Math.ceil(grams / 453.592));
    return makePack({
      retailName: cleanName,
      recipeNeedLabel: recipeNeed,
      packCount: lbs,
      packUnit: 'lb',
      packSizeLabel: '1 lb',
      unitPackPriceUsd: pricePerHalfKg,
    });
  }

  // 15. General intelligent fallback (weight -> lb/500g, count -> rounded whole integer, else 1 pack)
  if (dims.grams > 0) {
    if (unitSystem === 'metric') {
      const packs = Math.max(1, Math.ceil(dims.grams / 500));
      return makePack({
        retailName: cleanName,
        recipeNeedLabel: recipeNeed,
        packCount: packs,
        packUnit: 'pack',
        packSizeLabel: '500 g pack',
        unitPackPriceUsd: 4,
      });
    }
    const lbs = Math.max(1, Math.ceil(dims.grams / 453.592));
    return makePack({
      retailName: cleanName,
      recipeNeedLabel: recipeNeed,
      packCount: lbs,
      packUnit: 'lb',
      packSizeLabel: '1 lb',
      unitPackPriceUsd: 4,
    });
  }

  if (dims.count > 0) {
    const whole = Math.max(1, Math.ceil(dims.count));
    return makePack({
      retailName: cleanName,
      recipeNeedLabel: recipeNeed,
      packCount: whole,
      packUnit: 'each',
      packSizeLabel: 'whole',
      unitPackPriceUsd: input.marketSection === 'Produce' ? 2 : 3.5,
    });
  }

  return makePack({
    retailName: cleanName,
    recipeNeedLabel: recipeNeed,
    packCount: 1,
    packUnit: 'pack',
    packSizeLabel: 'standard pack',
    unitPackPriceUsd: 4,
  });
}
