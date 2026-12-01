import { PRODUCT_BY_ID } from '../data/commerce';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import type { MarketSection, MethodStep, Recipe } from '../types/cookbook';
import { formatScaledAmount } from './formatters';

export interface DinnerDishSelection {
  recipeId: string;
  mode: 'kit' | 'scratch';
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
  coveredByKit: boolean;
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
  recommendedKitProductIds: string[];
  consolidatedIngredients: ConsolidatedIngredient[];
}

export const DINNER_PRESETS: DinnerPreset[] = [
  {
    id: 'friday-jollof-fire',
    name: 'Friday Party Jollof & Fire Table',
    tagline: 'Party Jollof, charred Chichinga skewers, crisp Kelewele, and chilled Ruby Sobolo hitting the table together.',
    defaultGuests: 8,
    dishes: [
      { recipeId: 'VD-009', mode: 'kit' },
      { recipeId: 'VD-031', mode: 'kit' },
      { recipeId: 'VD-029', mode: 'scratch' },
      { recipeId: 'VD-035', mode: 'kit' },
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

function computeStepDurations(steps: MethodStep[], targetTotalMinutes: number): number[] {
  const safeTotal = Math.max(15, targetTotalMinutes);
  const rawWeights = steps.map((s) =>
    typeof s.timerMinutes === 'number' && s.timerMinutes > 0
      ? Math.max(4, Math.min(s.timerMinutes, safeTotal * 0.65))
      : 7
  );
  const rawSum = rawWeights.reduce((acc, w) => acc + w, 0) || 1;
  const scaled = rawWeights.map((w) => Math.max(4, Math.round((w / rawSum) * safeTotal)));
  // Adjust last step slightly so sum equals safeTotal cleanly
  const currentSum = scaled.reduce((acc, v) => acc + v, 0);
  const diff = safeTotal - currentSum;
  if (scaled.length > 0 && scaled[scaled.length - 1] + diff >= 4) {
    scaled[scaled.length - 1] += diff;
  }
  return scaled;
}

export function buildOrchestratedDinnerPlan(
  selections: DinnerDishSelection[],
  guests: number,
  unitSystem: 'us' | 'metric'
): OrchestratedDinnerPlan {
  const resolvedDishes = selections
    .map((sel, laneIndex) => {
      const recipe = RECIPE_BY_ID[sel.recipeId];
      if (!recipe) return null;
      const effectiveMode: 'kit' | 'scratch' = sel.mode === 'kit' && recipe.kitMode ? 'kit' : 'scratch';
      const effectiveMinutes =
        effectiveMode === 'kit' && recipe.kitMode ? recipe.kitMode.expressMinutes : recipe.totalMinutes;
      return {
        recipe,
        mode: effectiveMode,
        effectiveMinutes,
        laneIndex,
        kitProductId: effectiveMode === 'kit' ? recipe.kitMode?.kitProductId : undefined,
      };
    })
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  const phases: ScheduledPhase[] = [];

  resolvedDishes.forEach((entry) => {
    const { recipe, mode, effectiveMinutes, laneIndex } = entry;
    const steps = mode === 'kit' && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
    const durations = computeStepDurations(steps, effectiveMinutes);
    const totalDishDuration = durations.reduce((a, b) => a + b, 0);

    // Drinks and cold condiments finish 15 min before serve so they chill; hot dishes land at T-0
    const finishOffset = recipe.part === 'The Bar' || recipe.part === 'Foundations' ? 12 : 0;
    let cursorBeforeServe = totalDishDuration + finishOffset;

    steps.forEach((step, idx) => {
      const dur = durations[idx] || 6;
      const startBeforeServe = cursorBeforeServe;
      const endBeforeServe = Math.max(0, cursorBeforeServe - dur);
      cursorBeforeServe = endBeforeServe;

      phases.push({
        id: `${recipe.id}-step-${idx}`,
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        stepIndex: idx,
        stepTitle: step.title,
        instruction: step.instruction,
        checkpoint: step.checkpoint,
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

  const totalLeadMinutes = phases.reduce((max, p) => Math.max(max, p.startBeforeServe), 30);
  const scratchLeadMinutes = resolvedDishes.reduce(
    (max, d) => Math.max(max, d.recipe.totalMinutes + (d.recipe.part === 'The Bar' ? 12 : 0)),
    30
  );
  const minutesSavedByKits = Math.max(0, scratchLeadMinutes - totalLeadMinutes);

  // Detect kitchen operational collisions
  const collisions: string[] = [];
  const liveFireDishes = resolvedDishes.filter((d) => d.recipe.liveFire);
  if (liveFireDishes.length > 1) {
    collisions.push(
      `Two live-fire dishes detected (${liveFireDishes.map((d) => d.recipe.title).join(' and ')}). Hold one on indirect grill heat or switch one to a make-ahead braise.`
    );
  }
  const activeFinishPhases = phases.filter((p) => p.endBeforeServe <= 10 && p.startBeforeServe > 0);
  if (activeFinishPhases.length >= 4) {
    collisions.push(
      `High stove density in the final 10 minutes (${activeFinishPhases.length} simultaneous finishes). Hold drinks chilled and condiments plated at T-20.`
    );
  }

  // Deduplicate kit products needed
  const kitIdSet = new Set<string>();
  resolvedDishes.forEach((d) => {
    if (d.kitProductId && PRODUCT_BY_ID[d.kitProductId]) {
      kitIdSet.add(d.kitProductId);
    }
  });

  // Consolidate ingredients across all dishes
  const ingredientMap = new Map<
    string,
    {
      name: string;
      marketSection: MarketSection;
      sourceDishes: Set<string>;
      amounts: string[];
      coveredByKit: boolean;
    }
  >();

  resolvedDishes.forEach(({ recipe, mode }) => {
    if (mode === 'kit' && recipe.kitMode) {
      recipe.kitMode.freshItemsNeeded.forEach((fresh) => {
        const key = `fresh:${fresh.toLowerCase()}`;
        const existing = ingredientMap.get(key);
        if (existing) {
          existing.sourceDishes.add(recipe.title);
        } else {
          ingredientMap.set(key, {
            name: fresh,
            marketSection: 'Produce',
            sourceDishes: new Set([recipe.title]),
            amounts: [`Scaled for ${guests}`],
            coveredByKit: false,
          });
        }
      });
    } else {
      const scale = guests / recipe.baseServings;
      recipe.ingredients.forEach((ing) => {
        const key = ing.name.toLowerCase();
        const qty =
          unitSystem === 'us'
            ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
            : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale);
        const existing = ingredientMap.get(key);
        if (existing) {
          existing.sourceDishes.add(recipe.title);
          existing.amounts.push(qty);
        } else {
          ingredientMap.set(key, {
            name: ing.name,
            marketSection: ing.marketSection,
            sourceDishes: new Set([recipe.title]),
            amounts: [qty],
            coveredByKit: false,
          });
        }
      });
    }
  });

  const consolidatedIngredients: ConsolidatedIngredient[] = Array.from(ingredientMap.values())
    .map((entry) => ({
      name: entry.name,
      marketSection: entry.marketSection,
      sourceDishes: Array.from(entry.sourceDishes),
      amountSummary: entry.amounts.join(' + '),
      coveredByKit: entry.coveredByKit,
    }))
    .sort((a, b) => a.marketSection.localeCompare(b.marketSection) || a.name.localeCompare(b.name));

  return {
    totalLeadMinutes,
    scratchLeadMinutes,
    minutesSavedByKits,
    phases,
    dishes: resolvedDishes,
    collisions,
    recommendedKitProductIds: Array.from(kitIdSet),
    consolidatedIngredients,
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

    // Score weighs both fraction of user's chosen items used and coverage of core recipe ingredients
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
