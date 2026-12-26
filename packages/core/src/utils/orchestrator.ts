import { PRODUCT_BY_ID } from '../data/commerce';
import {
  DINNER_PRESETS,
  type DinnerDishSelection,
  type DinnerPreset,
} from '../data/dinnerPresets';
import { recipeForTable, RECIPE_BY_ID } from '../data/recipes';
import {
  convertToRetailPack,
  detectTapWaterOrIce,
  type RetailPackConversion,
} from '../data/retailPacks';
import type { MarketSection, MethodStep, Recipe } from '../types/cookbook';
import {
  formatDiscreteCount,
  formatScaledAmount,
  normalizeUsVolumeFromTeaspoons,
  stripInternalRecipeIds,
  toKitchenFraction,
} from './formatters';
import { recipeKitFreshGroceryLine } from './freshList';
import {
  GRAMS_PER_OZ,
  ML_PER_TSP,
  RETAIL_VOLUME_TO_ML,
  WEIGHT_TO_GRAMS,
} from './units';

export { DINNER_PRESETS, type DinnerDishSelection, type DinnerPreset };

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
  quantityNeedsReview?: boolean;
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
  if (u in RETAIL_VOLUME_TO_ML) {
    return { family: 'volume', baseAmount: scaled * RETAIL_VOLUME_TO_ML[u] };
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
    const totalOz = baseAmount / GRAMS_PER_OZ;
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
    const totalTsp = baseAmount / ML_PER_TSP;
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
    manualKitLine: boolean;
  }

  const buckets = new Map<string, MergeBucket>();

  resolvedDishes.forEach(({ recipe, mode, portions, slotKey, laneIndex }) => {
    if (mode === 'kit' && recipe.kitMode) {
      recipe.kitMode.freshItemsNeeded.forEach((fresh, freshIndex) => {
        const parsed = recipeKitFreshGroceryLine(fresh, recipe.title);
        const positiveDimensions = [parsed.weightGrams, parsed.volumeMl, parsed.countAmount].filter(
          (amount): amount is number => typeof amount === 'number' && Number.isFinite(amount) && amount > 0
        );

        if (!parsed.quantityNeedsReview && positiveDimensions.length === 1) {
          const canon = canonicalizeIngredientName(parsed.name);
          let bucket = buckets.get(canon.key);
          if (!bucket) {
            bucket = {
              displayName: canon.displayName,
              marketSection: parsed.marketSection,
              sourceDishes: new Set<string>(),
              weightGrams: 0,
              volumeMl: 0,
              countsByUnit: new Map<string, number>(),
              freeformAmounts: [],
              rawPerDish: [],
              coveredByKit: false,
              manualKitLine: false,
            };
            buckets.set(canon.key, bucket);
          }

          bucket.sourceDishes.add(recipe.title);
          bucket.rawPerDish.push(`${recipe.title}: ${parsed.displayAmount}`);

          if (parsed.weightGrams && parsed.weightGrams > 0) {
            bucket.weightGrams += parsed.weightGrams;
          } else if (parsed.volumeMl && parsed.volumeMl > 0) {
            bucket.volumeMl += parsed.volumeMl;
          } else if (parsed.countAmount && parsed.countAmount > 0) {
            const rawCountUnit = (parsed.countUnit || 'whole').trim().toLowerCase();
            const cKey = rawCountUnit === 'each' ? 'whole' : (COUNT_UNITS[rawCountUnit] ?? (rawCountUnit || 'whole'));
            bucket.countsByUnit.set(cKey, (bucket.countsByUnit.get(cKey) || 0) + parsed.countAmount);
          }
        } else {
          const rawKey = fresh.trim().toLowerCase().replace(/\s+/g, ' ');
          const dishScope = slotKey ?? `${recipe.id}#${laneIndex}`;
          const key = `manual:${dishScope}:${freshIndex}:${rawKey}`;
          buckets.set(key, {
            displayName: parsed.name,
            marketSection: parsed.marketSection,
            sourceDishes: new Set([recipe.title]),
            weightGrams: 0,
            volumeMl: 0,
            countsByUnit: new Map(),
            freeformAmounts: [parsed.displayAmount],
            rawPerDish: [`${recipe.title}: ${fresh}`],
            coveredByKit: false,
            manualKitLine: true,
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
            manualKitLine: false,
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
      const activeDimensions = (weightGrams ? 1 : 0) + (volumeMl ? 1 : 0) + bucket.countsByUnit.size;
      const quantityNeedsReview = bucket.manualKitLine || activeDimensions !== 1;

      let retailPack: RetailPackConversion;
      if (bucket.manualKitLine) {
        const tapKind = detectTapWaterOrIce(bucket.displayName);
        if (tapKind) {
          retailPack = {
            retailName: tapKind === 'ice' ? 'Ice' : 'Water',
            recipeNeedLabel: amountSummary,
            packCount: 0,
            packUnit: 'each',
            packSizeLabel: 'from home',
            retailSummary: 'From home tap',
            pantryStatus: 'tap_water',
            unitPackPriceUsd: 0,
            idpUnitMultiplier: 1,
            idpUnit: 'each',
          };
        } else {
          retailPack = {
            retailName: bucket.displayName,
            recipeNeedLabel: amountSummary,
            packCount: 0,
            packUnit: 'each',
            packSizeLabel: 'check recipe',
            retailSummary: 'Check recipe',
            pantryStatus: 'buy',
            unitPackPriceUsd: 0,
            idpUnitMultiplier: 1,
            idpUnit: 'each',
          };
        }
      } else {
        retailPack = convertToRetailPack({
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
      }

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
        quantityNeedsReview,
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

export {
  QUICK_PANTRY_TOKENS,
  scoreRecipesByPantry,
  type PantryMatchResult,
  type PantryToken,
} from './pantryMatcher';
