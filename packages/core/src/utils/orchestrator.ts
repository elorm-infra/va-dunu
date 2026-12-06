import { PRODUCT_BY_ID } from '../data/commerce';
import { ALL_RECIPES, recipeForTable, RECIPE_BY_ID } from '../data/recipes';
import { convertToRetailPack, type RetailPackConversion } from '../data/retailPacks';
import type { MarketSection, MethodStep, Recipe } from '../types/cookbook';
import {
  formatDiscreteCount,
  formatScaledAmount,
  normalizeUsVolumeFromTeaspoons,
  stripInternalRecipeIds,
  toKitchenFraction,
} from './formatters';

export interface DinnerDishSelection {
  recipeId: string;
  mode: 'kit' | 'scratch';
  /** Optional meal-slot inputs. Standalone Clock retains the default guest count. */
  slotKey?: string;
  portions?: number;
  finishMinutesBeforeServe?: number;
}

export interface DinnerPreset {
  id: string;
  name: string;
  tagline: string;
  defaultGuests: number;
  dishes: DinnerDishSelection[];
}

export interface ScheduledPhase {
  id: string;
  recipeId: string;
  recipeTitle: string;
  stepIndex: number;
  stepTitle: string;
  instruction: string;
  checkpoint?: string;
  mode: 'kit' | 'scratch';
  /** Minutes before target serve time (positive number, e.g. 45 means T-45 min) */
  startBeforeServe: number;
  /** Minutes before target serve time when this step finishes */
  endBeforeServe: number;
  durationMinutes: number;
  timerMinutes?: number;
  liveFire: boolean;
  laneIndex: number;
}

export interface ConsolidatedIngredient {
  name: string;
  marketSection: MarketSection;
  sourceDishes: string[];
  amountSummary: string;
  breakdownNote?: string;
  mergedAcrossDishes: boolean;
  coveredByKit: boolean;
  weightGrams?: number;
  volumeMl?: number;
  countAmount?: number;
  countUnit?: string;
  retailPack: RetailPackConversion;
}

export interface OrchestratedDinnerPlan {
  totalLeadMinutes: number;
  scratchLeadMinutes: number;
  minutesSavedByKits: number;
  phases: ScheduledPhase[];
  dishes: {
    recipe: Recipe;
    mode: 'kit' | 'scratch';
    effectiveMinutes: number;
    laneIndex: number;
    kitProductId?: string;
  }[];
  collisions: string[];
  preparedIngredients: string[];
  recommendedKitProductIds: string[];
  consolidatedIngredients: ConsolidatedIngredient[];
  mergedLinesCount: number;
}

export const DINNER_PRESETS: DinnerPreset[] = [
  {
    id: 'friday-jollof-fire',
    name: 'Friday Party Jollof & Fire Table',
    tagline: 'Party Jollof, charred Chichinga skewers, crisp Kelewele, and chilled Ruby Sobolo hitting the table together.',
    defaultGuests: 8,
    dishes: [
      { recipeId: 'VD-009', mode: 'scratch' },
      { recipeId: 'VD-031', mode: 'scratch' },
      { recipeId: 'VD-029', mode: 'scratch' },
      { recipeId: 'VD-035', mode: 'scratch' },
    ],
  },
  {
    id: 'coastal-banku-night',
    name: 'Coastal Banku & Grilled Tilapia',
    tagline: 'Silky lump-free Banku, whole herb-stuffed grilled tilapia, kpakpo shito, and Ruby Sobolo.',
    defaultGuests: 6,
    dishes: [
      { recipeId: 'VD-015', mode: 'kit' },
      { recipeId: 'VD-032', mode: 'kit' },
      { recipeId: 'VD-004', mode: 'scratch' },
    ],
  },
  {
    id: 'sunday-palm-fufu',
    name: 'Sunday Palm-Nut Soup & Fufu Table',
    tagline: 'Velvety Abenkwan palm-nut soup steeped with prekese, smooth plantain fufu, and roasted kelewele bites.',
    defaultGuests: 8,
    dishes: [
      { recipeId: 'VD-025', mode: 'kit' },
      { recipeId: 'VD-018', mode: 'kit' },
      { recipeId: 'VD-029', mode: 'scratch' },
    ],
  },
  {
    id: 'weeknight-gob3',
    name: 'Weeknight Red Red (Gob3) Express',
    tagline: '35-minute Zomi black-eyed pea stew, sweet fried plantain, toasted gari, and pineapple ginger sobolo.',
    defaultGuests: 4,
    dishes: [
      { recipeId: 'VD-012', mode: 'kit' },
      { recipeId: 'VD-035', mode: 'kit' },
    ],
  },
];

// ========================================================
// TRUE INGREDIENT SYNONYM NORMALIZATION & UNIT ARITHMETIC
// ========================================================

interface CanonicalIngredientRule {
  canonicalKey: string;
  displayName: string;
  patterns: RegExp[];
}

const CANONICAL_RULES: CanonicalIngredientRule[] = [
  {
    canonicalKey: 'plum-tomatoes',
    displayName: 'Plum / Roma tomatoes',
    patterns: [/\b(plum|roma|ripe|fresh)\s+tomatoes\b/i, /^tomatoes$/i],
  },
  {
    canonicalKey: 'tomato-paste',
    displayName: 'Tomato paste',
    patterns: [/tomato\s+paste/i],
  },
  {
    canonicalKey: 'red-onion',
    displayName: 'Red onions',
    patterns: [/\bred\s+onions?\b/i],
  },
  {
    canonicalKey: 'yellow-onion',
    displayName: 'Yellow / sweet onions',
    patterns: [/\b(yellow|sweet|white|medium|large)\s+onions?\b/i, /^onions?$/i],
  },
  {
    canonicalKey: 'fresh-ginger',
    displayName: 'Fresh ginger root',
    patterns: [/\b(fresh\s+)?ginger(\s+root)?\b/i],
  },
  {
    canonicalKey: 'garlic',
    displayName: 'Garlic',
    patterns: [/\bgarlic(\s+cloves?)?\b/i],
  },
  {
    canonicalKey: 'scotch-bonnet',
    displayName: 'Scotch bonnet / habanero chiles',
    patterns: [/scotch\s+bonnet|habanero/i],
  },
  {
    canonicalKey: 'neutral-oil',
    displayName: 'Neutral cooking oil',
    patterns: [/\b(neutral|vegetable|canola|sunflower|grapeseed|frying)\s+(cooking\s+)?oil\b/i],
  },
  {
    canonicalKey: 'red-palm-oil',
    displayName: 'Unrefined red palm oil (Zomi)',
    patterns: [/\b(zomi|red\s+palm)\s+oil\b/i],
  },
  {
    canonicalKey: 'kosher-salt',
    displayName: 'Fine sea / kosher salt',
    patterns: [/\b(kosher|sea|fine|table)?\s*salt\b/i],
  },
  {
    canonicalKey: 'ripe-plantains',
    displayName: 'Ripe yellow plantains',
    patterns: [/\b(ripe|sweet|yellow)\s+plantains?\b/i],
  },
  {
    canonicalKey: 'black-eyed-peas',
    displayName: 'Black-eyed peas',
    patterns: [/black-eyed\s+peas|cowpeas/i],
  },
  {
    canonicalKey: 'golden-sella-rice',
    displayName: 'Golden Sella parboiled basmati rice',
    patterns: [/golden\s+sella|parboiled\s+basmati/i],
  },
  {
    canonicalKey: 'water',
    displayName: 'Water',
    patterns: [/^water$/i, /^(cold|warm|hot)\s+water$/i],
  },
  {
    canonicalKey: 'bay-leaf',
    displayName: 'Bay leaves',
    patterns: [/\bbay\s+lea(f|ves)\b/i],
  },
  {
    canonicalKey: 'cloves-spice',
    displayName: 'Whole cloves',
    patterns: [/\b(whole\s+)?cloves\b/i],
  },
  {
    canonicalKey: 'black-pepper',
    displayName: 'Black pepper',
    patterns: [/\b(freshly\s+ground\s+)?black\s+pepper\b/i],
  },
];

export function canonicalizeIngredientName(rawName: string): {
  key: string;
  displayName: string;
} {
  const cleaned = rawName.trim();
  for (const rule of CANONICAL_RULES) {
    if (rule.patterns.some((p) => p.test(cleaned))) {
      return { key: rule.canonicalKey, displayName: rule.displayName };
    }
  }
  const normalizedKey = cleaned
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { key: normalizedKey || cleaned.toLowerCase(), displayName: cleaned };
}

type UnitFamily = 'weight' | 'volume' | 'count' | 'other';

interface NormalizedMeasurement {
  family: UnitFamily;
  /** Grams for weight, milliliters for volume, raw count for count */
  baseAmount: number;
  countUnitLabel?: string;
}

const WEIGHT_TO_GRAMS: Record<string, number> = {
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
  quart: 946.353,
  quarts: 946.353,
  qt: 946.353,
};

const COUNT_UNITS: Record<string, string> = {
  '': 'whole',
  whole: 'whole',
  medium: 'medium',
  large: 'large',
  small: 'small',
  clove: 'cloves',
  cloves: 'cloves',
  pod: 'pods',
  pods: 'pods',
  leaf: 'leaves',
  leaves: 'leaves',
  stalk: 'stalks',
  stalks: 'stalks',
  sprig: 'sprigs',
  sprigs: 'sprigs',
  piece: 'pieces',
  pieces: 'pieces',
  can: 'cans',
  cans: 'cans',
  bunch: 'bunches',
  bunches: 'bunches',
  head: 'heads',
  heads: 'heads',
};

export function normalizeMeasurement(
  amount: number | null,
  unit: string,
  scale: number
): NormalizedMeasurement | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  const scaled = amount * scale;
  const u = unit.trim().toLowerCase();

  if (u in WEIGHT_TO_GRAMS) {
    return { family: 'weight', baseAmount: scaled * WEIGHT_TO_GRAMS[u] };
  }
  if (u in VOLUME_TO_ML) {
    return { family: 'volume', baseAmount: scaled * VOLUME_TO_ML[u] };
  }
  if (u in COUNT_UNITS) {
    return { family: 'count', baseAmount: scaled, countUnitLabel: COUNT_UNITS[u] };
  }
  return { family: 'other', baseAmount: scaled, countUnitLabel: unit.trim() };
}

export function formatMergedMeasurement(
  family: UnitFamily,
  baseAmount: number,
  unitSystem: 'us' | 'metric',
  countLabel?: string
): string {
  if (family === 'weight') {
    if (unitSystem === 'metric') {
      const roundedG = baseAmount >= 100 ? Math.round(baseAmount / 5) * 5 : Math.round(baseAmount);
      if (roundedG >= 1000) {
        return `${(roundedG / 1000).toFixed(2).replace(/\.?0+$/, '')} kg`;
      }
      return `${Math.max(1, roundedG)} g`;
    }
    const totalOz = baseAmount / 28.3495;
    if (totalOz >= 16) {
      const lbs = Math.floor(totalOz / 16);
      const remOz = Math.round(totalOz - lbs * 16);
      if (remOz === 0) return `${lbs} lb`;
      if (remOz === 16) return `${lbs + 1} lb`;
      return `${lbs} lb ${remOz} oz`;
    }
    return `${toKitchenFraction(totalOz)} oz`;
  }

  if (family === 'volume') {
    if (unitSystem === 'metric') {
      const roundedMl = baseAmount >= 100 ? Math.round(baseAmount / 5) * 5 : Math.round(baseAmount);
      if (roundedMl >= 1000) {
        return `${(roundedMl / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
      }
      return `${Math.max(1, roundedMl)} ml`;
    }
    const totalTsp = baseAmount / 4.92892;
    return normalizeUsVolumeFromTeaspoons(totalTsp);
  }

  if (family === 'count') {
    if (countLabel) {
      const discrete = formatDiscreteCount(baseAmount, countLabel);
      if (discrete) return discrete;
    }
    const label = countLabel && countLabel !== 'whole' ? ` ${countLabel}` : '';
    return `${toKitchenFraction(baseAmount)}${label}`;
  }

  return `${toKitchenFraction(baseAmount)}${countLabel ? ` ${countLabel}` : ''}`;
}

function scheduleSteps(steps: MethodStep[], recipeMinutes: number) {
  const timedMinutes = steps.reduce((sum, step) => sum + (step.timerMinutes ?? 0), 0);
  const untimedCount = steps.filter(step => !step.timerMinutes).length;
  const available = Math.max(untimedCount, recipeMinutes - timedMinutes);
  const phases = [];
  if (untimedCount === 0 && available > 0) {
    phases.push({
      step: { title: 'Get ready to cook', instruction: 'Gather the ingredients and equipment before starting the timed steps.' } as MethodStep,
      minutes: available,
      index: -1,
    });
  }
  let untimedIndex = 0;
  for (const [index, step] of steps.entries()) {
    let minutes = step.timerMinutes;
    if (!minutes) {
      minutes = Math.floor(available / untimedCount);
      if (untimedIndex++ < available % untimedCount) minutes++;
    }
    phases.push({ step, minutes, index });
  }
  return phases;
}

export function buildOrchestratedDinnerPlan(
  selections: DinnerDishSelection[],
  guests: number,
  unitSystem: 'us' | 'metric'
): OrchestratedDinnerPlan {
  const resolvedDishes = selections
    .map((sel, laneIndex) => {
      const base = RECIPE_BY_ID[sel.recipeId];
      if (!base) return null;
      const portions = sel.portions ?? guests;
      const recipe = recipeForTable(base, portions, unitSystem);
      const effectiveMode: 'kit' | 'scratch' = sel.mode === 'kit' && recipe.kitMode ? 'kit' : 'scratch';
      const scratchSchedule = scheduleSteps(recipe.method, recipe.totalMinutes);
      const kit = effectiveMode === 'kit' ? recipe.kitMode : undefined;
      const schedule = kit ? scheduleSteps(kit.expressSteps, kit.expressMinutes) : scratchSchedule;
      const finishOffset = sel.finishMinutesBeforeServe ?? (recipe.part === 'The Bar' || recipe.part === 'Foundations' ? 12 : 0);
      return {
        recipe,
        portions,
        slotKey: sel.slotKey,
        mode: effectiveMode,
        schedule,
        finishOffset,
        scratchLead: scratchSchedule.reduce((sum, phase) => sum + phase.minutes, finishOffset),
        effectiveMinutes: schedule.reduce((sum, phase) => sum + phase.minutes, 0),
        laneIndex,
        kitProductId: effectiveMode === 'kit' ? recipe.kitMode?.kitProductId : undefined,
      };
    })
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  const phases: ScheduledPhase[] = [];

  resolvedDishes.forEach((entry) => {
    const { recipe, mode, effectiveMinutes, finishOffset, laneIndex } = entry;
    let cursorBeforeServe = effectiveMinutes + finishOffset;

    entry.schedule.forEach(({ step, minutes: dur, index: idx }) => {
      const startBeforeServe = cursorBeforeServe;
      const endBeforeServe = Math.max(0, cursorBeforeServe - dur);
      cursorBeforeServe = endBeforeServe;

      phases.push({
        id: `${entry.slotKey ? `slot:${entry.slotKey}` : recipe.id}-step-${idx}`,
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        stepIndex: idx,
        stepTitle: stripInternalRecipeIds(step.title),
        instruction: stripInternalRecipeIds(step.instruction),
        checkpoint: step.checkpoint ? stripInternalRecipeIds(step.checkpoint) : step.checkpoint,
        mode,
        startBeforeServe,
        endBeforeServe,
        durationMinutes: dur,
        timerMinutes: step.timerMinutes,
        liveFire: Boolean(recipe.liveFire),
        laneIndex,
      });
    });
  });

  phases.sort((a, b) => b.startBeforeServe - a.startBeforeServe || a.laneIndex - b.laneIndex);

  const totalLeadMinutes = phases.reduce((max, phase) => Math.max(max, phase.startBeforeServe), 0);
  const scratchLeadMinutes = resolvedDishes.reduce((max, dish) => Math.max(max, dish.scratchLead), 0);
  const minutesSavedByKits = Math.max(0, scratchLeadMinutes - totalLeadMinutes);

  const preparedIngredients = Array.from(new Set(resolvedDishes.flatMap(({ recipe, mode }) =>
    mode === 'scratch'
      ? recipe.ingredients.filter(item => item.dependencyRecipeId && !item.optional).map(item => item.name)
      : []
  )));

  const collisions: string[] = [];
  const liveFireDishes = resolvedDishes.filter((d) => d.recipe.liveFire);
  if (liveFireDishes.length > 1) {
    collisions.push(
      `Two live-fire dishes detected (${liveFireDishes.map((d) => d.recipe.title).join(' and ')}). Hold one on indirect grill heat or switch one to a make-ahead braise.`
    );
  }
  const finishingDishes = resolvedDishes.filter(d => d.finishOffset < 10);
  if (finishingDishes.length >= 4) {
    collisions.push(
      `High stove density in the final 10 minutes (${finishingDishes.length} dishes to finish). Hold drinks chilled and condiments plated at T-20.`
    );
  }

  const kitIdSet = new Set<string>();
  resolvedDishes.forEach((d) => {
    if (d.kitProductId && PRODUCT_BY_ID[d.kitProductId]) {
      kitIdSet.add(d.kitProductId);
    }
  });

  // True Dimensional Unit Merging across all selected dishes
  interface MergeBucket {
    displayName: string;
    marketSection: MarketSection;
    sourceDishes: Set<string>;
    weightGrams: number;
    volumeMl: number;
    countsByUnit: Map<string, number>;
    freeformAmounts: string[];
    rawPerDish: string[];
    coveredByKit: boolean;
  }

  const buckets = new Map<string, MergeBucket>();

  resolvedDishes.forEach(({ recipe, mode, portions }) => {
    if (mode === 'kit' && recipe.kitMode) {
      recipe.kitMode.freshItemsNeeded.forEach((fresh) => {
        const canon = canonicalizeIngredientName(fresh);
        const key = `fresh:${canon.key}`;
        const existing = buckets.get(key);
        if (existing) {
          existing.sourceDishes.add(recipe.title);
          existing.rawPerDish.push(`${recipe.title}: ${fresh}`);
        } else {
          const inferredSection: MarketSection =
            /\b(beef|sirloin|chicken|goat|tilapia|snapper|fish|shrimp|crab|oxtail)\b/i.test(fresh)
              ? 'Butcher & Fishmonger'
              : /\b(oil|stock|broth|tequila|liqueur|water|peanut|egg|salt)\b/i.test(fresh)
                ? 'Supermarket Pantry'
                : 'Produce';
          buckets.set(key, {
            displayName: fresh,
            marketSection: inferredSection,
            sourceDishes: new Set([recipe.title]),
            weightGrams: 0,
            volumeMl: 0,
            countsByUnit: new Map(),
            freeformAmounts: [`For ${portions} guests`],
            rawPerDish: [`${recipe.title}: ${fresh}`],
            coveredByKit: false,
          });
        }
      });
    } else {
      const scale = portions / recipe.baseServings;
      recipe.ingredients.forEach((ing) => {
        const canon = canonicalizeIngredientName(ing.name);
        const amount = unitSystem === 'us' ? ing.usAmount : ing.metricAmount;
        const unit = unitSystem === 'us' ? ing.usUnit : ing.metricUnit;
        const formattedSingle = formatScaledAmount(amount, unit, scale);
        const normalized = normalizeMeasurement(amount, unit, scale);

        let bucket = buckets.get(canon.key);
        if (!bucket) {
          bucket = {
            displayName: canon.displayName,
            marketSection: ing.marketSection,
            sourceDishes: new Set<string>(),
            weightGrams: 0,
            volumeMl: 0,
            countsByUnit: new Map<string, number>(),
            freeformAmounts: [],
            rawPerDish: [],
            coveredByKit: false,
          };
          buckets.set(canon.key, bucket);
        }

        bucket.sourceDishes.add(recipe.title);
        bucket.rawPerDish.push(`${recipe.title}: ${formattedSingle}`);

        if (normalized) {
          if (normalized.family === 'weight') {
            bucket.weightGrams += normalized.baseAmount;
          } else if (normalized.family === 'volume') {
            bucket.volumeMl += normalized.baseAmount;
          } else if (normalized.family === 'count') {
            const cKey = normalized.countUnitLabel || 'whole';
            bucket.countsByUnit.set(cKey, (bucket.countsByUnit.get(cKey) || 0) + normalized.baseAmount);
          } else {
            bucket.freeformAmounts.push(formattedSingle);
          }
        } else {
          bucket.freeformAmounts.push(formattedSingle);
        }
      });
    }
  });

  let mergedLinesCount = 0;

  const consolidatedIngredients: ConsolidatedIngredient[] = Array.from(buckets.values())
    .map((bucket) => {
      const parts: string[] = [];
      if (bucket.weightGrams > 0) {
        parts.push(formatMergedMeasurement('weight', bucket.weightGrams, unitSystem));
      }
      if (bucket.volumeMl > 0) {
        parts.push(formatMergedMeasurement('volume', bucket.volumeMl, unitSystem));
      }
      let primaryCountAmount: number | undefined;
      let primaryCountUnit: string | undefined;
      for (const [cUnit, cVal] of bucket.countsByUnit.entries()) {
        parts.push(formatMergedMeasurement('count', cVal, unitSystem, cUnit));
        if (primaryCountAmount === undefined) {
          primaryCountAmount = cVal;
          primaryCountUnit = cUnit;
        }
      }
      if (parts.length === 0 && bucket.freeformAmounts.length > 0) {
        parts.push(Array.from(new Set(bucket.freeformAmounts)).join(' + '));
      }

      const mergedAcrossDishes = bucket.sourceDishes.size > 1;
      if (mergedAcrossDishes) mergedLinesCount += 1;

      const amountSummary = parts.join(' + ') || 'To taste';
      const weightGrams = bucket.weightGrams > 0 ? bucket.weightGrams : undefined;
      const volumeMl = bucket.volumeMl > 0 ? bucket.volumeMl : undefined;

      const retailPack = convertToRetailPack({
        name: bucket.displayName,
        quantity: primaryCountAmount ?? null,
        unit: primaryCountUnit ?? '',
        displayAmount: amountSummary,
        marketSection: bucket.marketSection,
        weightGrams,
        volumeMl,
        countAmount: primaryCountAmount,
        countUnit: primaryCountUnit,
        unitSystem,
      });

      return {
        name: bucket.displayName,
        marketSection: bucket.marketSection,
        sourceDishes: Array.from(bucket.sourceDishes),
        amountSummary,
        breakdownNote: mergedAcrossDishes ? bucket.rawPerDish.join(' · ') : undefined,
        mergedAcrossDishes,
        coveredByKit: bucket.coveredByKit,
        weightGrams,
        volumeMl,
        countAmount: primaryCountAmount,
        countUnit: primaryCountUnit,
        retailPack,
      };
    })
    .sort((a, b) => a.marketSection.localeCompare(b.marketSection) || a.name.localeCompare(b.name));

  return {
    totalLeadMinutes,
    scratchLeadMinutes,
    minutesSavedByKits,
    phases,
    dishes: resolvedDishes,
    collisions,
    preparedIngredients,
    recommendedKitProductIds: Array.from(kitIdSet),
    consolidatedIngredients,
    mergedLinesCount,
  };
}

// ========================================================
// SMART FRIDGE & PANTRY MATCHER ("Cook With What You Have")
// ========================================================

export interface PantryToken {
  id: string;
  label: string;
  keywords: string[];
}

export const QUICK_PANTRY_TOKENS: PantryToken[] = [
  { id: 'rice', label: 'Rice', keywords: ['rice', 'basmati', 'jasmine'] },
  { id: 'tomatoes', label: 'Tomatoes / Paste', keywords: ['tomato', 'tomatoes', 'tomato paste'] },
  { id: 'plantain', label: 'Ripe Plantains', keywords: ['plantain'] },
  { id: 'chicken', label: 'Chicken', keywords: ['chicken'] },
  { id: 'beef', label: 'Beef / Goat', keywords: ['beef', 'goat', 'sirloin', 'steak'] },
  { id: 'fish', label: 'Tilapia / Fish', keywords: ['tilapia', 'snapper', 'fish', 'mackerel', 'herring'] },
  { id: 'beans', label: 'Black-Eyed Peas', keywords: ['black-eyed peas', 'beans', 'cowpeas'] },
  { id: 'peanuts', label: 'Peanut Butter / Nuts', keywords: ['peanut', 'groundnut'] },
  { id: 'spinach', label: 'Spinach / Greens', keywords: ['spinach', 'kontomire', 'taro', 'collard', 'okra'] },
  { id: 'ginger', label: 'Ginger & Onions', keywords: ['ginger', 'onion', 'shallot'] },
  { id: 'cornmeal', label: 'Corn / Cassava Dough', keywords: ['corn', 'cassava', 'banku', 'gari', 'fufu'] },
  { id: 'eggs', label: 'Eggs', keywords: ['egg'] },
];

export interface PantryMatchResult {
  recipe: Recipe;
  matchPercent: number;
  matchedLabels: string[];
  missingCount: number;
  bridgeProductId?: string;
}

export function scoreRecipesByPantry(selectedTokenIds: string[]): PantryMatchResult[] {
  if (selectedTokenIds.length === 0) return [];
  const activeTokens = QUICK_PANTRY_TOKENS.filter((t) => selectedTokenIds.includes(t.id));

  const results: PantryMatchResult[] = [];
  for (const recipe of ALL_RECIPES) {
    const ingText = recipe.ingredients.map((i) => i.name.toLowerCase()).join(' | ');
    const matchedLabels: string[] = [];

    for (const token of activeTokens) {
      if (token.keywords.some((kw) => ingText.includes(kw))) {
        matchedLabels.push(token.label);
      }
    }

    if (matchedLabels.length === 0) continue;

    const coreIngredientsCount = Math.max(3, Math.min(8, recipe.ingredients.length));
    const matchedIngredientCount = recipe.ingredients.filter((ing) => {
      const lower = ing.name.toLowerCase();
      return activeTokens.some((tok) => tok.keywords.some((kw) => lower.includes(kw)));
    }).length;

    const score = Math.min(
      98,
      Math.round(
        (matchedLabels.length / activeTokens.length) * 55 +
          (Math.min(matchedIngredientCount, coreIngredientsCount) / coreIngredientsCount) * 45
      )
    );

    const missingCount = Math.max(1, recipe.ingredients.length - matchedIngredientCount);
    const bridgeProductId = recipe.kitMode?.kitProductId || recipe.recommendedProductIds?.[0];

    results.push({
      recipe,
      matchPercent: score,
      matchedLabels,
      missingCount,
      bridgeProductId,
    });
  }

  return results.sort((a, b) => b.matchPercent - a.matchPercent || a.missingCount - b.missingCount);
}
