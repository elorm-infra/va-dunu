import { RECIPE_SUMMARIES, type RecipeSummary } from '../data/recipeSummaries';

// ========================================================
// SMART FRIDGE & PANTRY MATCHER ("Cook With What You Have")
// ========================================================

export interface PantryToken {
  id: string;
  label: string;
  keywords: string[];
  pantryIds?: string[];
  excludePhrases?: string[];
}

export const QUICK_PANTRY_TOKENS: PantryToken[] = [
  {
    id: 'rice',
    label: 'Rice',
    pantryIds: ['VD-I021'],
    keywords: ['rice', 'basmati', 'jasmine'],
  },
  {
    id: 'tomatoes',
    label: 'Tomatoes / Paste',
    pantryIds: ['VD-I020'],
    keywords: ['tomato', 'tomatoes', 'tomato paste'],
  },
  {
    id: 'plantain',
    label: 'Ripe Plantains',
    pantryIds: ['VD-I010'],
    keywords: ['plantain', 'plantains'],
    excludePhrases: [
      'green plantain',
      'green plantains',
      'unripe plantain',
      'unripe plantains',
      'green unripe plantain',
      'green unripe plantains',
      'plantain leaf',
      'plantain leaves',
    ],
  },
  {
    id: 'chicken',
    label: 'Chicken',
    keywords: ['chicken'],
    excludePhrases: ['chicken stock', 'chicken broth', 'chicken bouillon'],
  },
  {
    id: 'beef',
    label: 'Beef / Goat',
    keywords: ['beef', 'goat', 'sirloin', 'steak', 'steaks'],
    excludePhrases: [
      'fish steak',
      'fish steaks',
      'tilapia steak',
      'tilapia steaks',
      'snapper steak',
      'snapper steaks',
      'salmon steak',
      'salmon steaks',
      'tuna steak',
      'tuna steaks',
      'beef stock',
      'beef broth',
    ],
  },
  {
    id: 'fish',
    label: 'Tilapia / Fish',
    pantryIds: ['VD-I003', 'VD-I026', 'VD-I027', 'VD-I041'],
    keywords: ['tilapia', 'snapper', 'snappers', 'fish', 'mackerel', 'herring', 'catfish', 'anchovy', 'anchovies'],
    excludePhrases: [
      'adjusted after fish',
      'adjusted after tasting fish',
      'after tasting fish',
      'after fish',
      'fish sauce',
    ],
  },
  {
    id: 'beans',
    label: 'Black-Eyed Peas',
    pantryIds: ['VD-I014'],
    keywords: ['black-eyed pea', 'black-eyed peas', 'bean', 'beans', 'cowpea', 'cowpeas'],
    excludePhrases: [
      'locust bean',
      'locust beans',
      'vanilla bean',
      'vanilla beans',
      'green bean',
      'green beans',
    ],
  },
  {
    id: 'peanuts',
    label: 'Peanut Butter / Nuts',
    pantryIds: ['VD-I015'],
    keywords: ['peanut', 'peanuts', 'groundnut', 'groundnuts'],
  },
  {
    id: 'spinach',
    label: 'Spinach / Greens',
    pantryIds: ['VD-I019', 'VD-I032', 'VD-I033'],
    keywords: ['spinach', 'kontomire', 'taro', 'collard', 'collards', 'okra', 'gboma', 'ayoyo'],
  },
  {
    id: 'ginger',
    label: 'Ginger & Onions',
    pantryIds: ['VD-I009', 'VD-I038'],
    keywords: ['ginger', 'onion', 'onions', 'shallot', 'shallots'],
  },
  {
    id: 'cornmeal',
    label: 'Corn / Cassava Dough',
    pantryIds: ['VD-I011', 'VD-I016', 'VD-I017', 'VD-I040'],
    keywords: ['corn', 'cornmeal', 'maize', 'cassava', 'banku', 'gari', 'fufu'],
    excludePhrases: ['corned beef', 'peppercorn', 'peppercorns', 'corn husk', 'corn husks'],
  },
  {
    id: 'eggs',
    label: 'Eggs',
    keywords: ['egg', 'eggs'],
    excludePhrases: ['garden egg', 'garden eggs', 'eggplant', 'eggplants'],
  },
];

export interface PantryMatchableIngredient {
  name: string;
  pantryId?: string;
}

export interface GenericPantryMatchResult<TRecipe> {
  recipe: TRecipe;
  matchPercent: number;
  matchedLabels: string[];
  missingCount: number;
  bridgeProductId?: string;
}

export interface PantryRecipeExtractor<TRecipe> {
  getIngredients: (recipe: TRecipe) => readonly PantryMatchableIngredient[];
  getBridgeProductId: (recipe: TRecipe) => string | undefined;
}

export type RecipeSummaryPantryMatchResult = GenericPantryMatchResult<RecipeSummary>;

interface CompiledPantryToken {
  token: PantryToken;
  bit: number;
  paddedKeywords: string[];
  paddedExcludePhrases: string[];
  pantryIdSet: Set<string> | null;
}

function stripParentheticals(text: string): string {
  let result = text;
  let previous = '';
  while (result !== previous) {
    previous = result;
    result = result.replace(/\([^()]*\)/g, ' ');
  }
  return result;
}

function normalizeIngredientText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function compilePaddedPhrases(phrases?: readonly string[]): string[] {
  if (!phrases || phrases.length === 0) return [];
  const compiled: string[] = [];
  for (let i = 0; i < phrases.length; i += 1) {
    const normalized = normalizeIngredientText(phrases[i]);
    if (normalized) {
      compiled.push(` ${normalized} `);
    }
  }
  return compiled;
}

function compilePantryToken(token: PantryToken, bit: number): CompiledPantryToken {
  return {
    token,
    bit,
    paddedKeywords: compilePaddedPhrases(token.keywords),
    paddedExcludePhrases: compilePaddedPhrases(token.excludePhrases),
    pantryIdSet: token.pantryIds && token.pantryIds.length > 0 ? new Set(token.pantryIds) : null,
  };
}

const compiledTokenCache = new WeakMap<PantryToken, CompiledPantryToken>();
const COMPILED_QUICK_PANTRY_TOKENS: CompiledPantryToken[] = QUICK_PANTRY_TOKENS.map((token, index) => {
  const compiled = compilePantryToken(token, index < 32 ? 1 << index : 0);
  compiledTokenCache.set(token, compiled);
  return compiled;
});
const CAN_USE_BITMASK = COMPILED_QUICK_PANTRY_TOKENS.length <= 32;

function getCompiledToken(token: PantryToken): CompiledPantryToken {
  let compiled = compiledTokenCache.get(token);
  if (!compiled) {
    compiled = compilePantryToken(token, 0);
    compiledTokenCache.set(token, compiled);
  }
  return compiled;
}

function normalizeIngredientPair(name: string): { rawPadded: string; strippedPadded: string } {
  const rawNormalized = normalizeIngredientText(name);
  const rawPadded = rawNormalized ? ` ${rawNormalized} ` : '';
  if (!name.includes('(')) {
    return { rawPadded, strippedPadded: rawPadded };
  }
  const strippedNormalized = normalizeIngredientText(stripParentheticals(name));
  const strippedPadded = strippedNormalized ? ` ${strippedNormalized} ` : '';
  return { rawPadded, strippedPadded };
}

function matchesCompiledToken(
  rawPadded: string,
  strippedPadded: string,
  pantryId: string | undefined,
  compiled: CompiledPantryToken
): boolean {
  const excludes = compiled.paddedExcludePhrases;
  for (let i = 0; i < excludes.length; i += 1) {
    const phrase = excludes[i];
    if (rawPadded.includes(phrase) || strippedPadded.includes(phrase)) {
      return false;
    }
  }

  if (pantryId && compiled.pantryIdSet?.has(pantryId)) {
    return true;
  }

  const keywords = compiled.paddedKeywords;
  for (let i = 0; i < keywords.length; i += 1) {
    if (strippedPadded.includes(keywords[i])) {
      return true;
    }
  }

  return false;
}

function computeIngredientMask(name: string, pantryId?: string): number {
  const { rawPadded, strippedPadded } = normalizeIngredientPair(name);
  let mask = 0;
  for (let i = 0; i < COMPILED_QUICK_PANTRY_TOKENS.length; i += 1) {
    const compiled = COMPILED_QUICK_PANTRY_TOKENS[i];
    if (matchesCompiledToken(rawPadded, strippedPadded, pantryId, compiled)) {
      mask |= compiled.bit;
    }
  }
  return mask >>> 0;
}

const recipeBitmaskCache = new WeakMap<object, Uint32Array>();

function getOrComputeRecipeBitmasks<TRecipe extends object>(
  recipe: TRecipe,
  ingredientCount: number,
  getIngredientAt: (recipe: TRecipe, index: number) => PantryMatchableIngredient
): Uint32Array {
  let bitmasks = recipeBitmaskCache.get(recipe);
  if (!bitmasks || bitmasks.length !== ingredientCount) {
    bitmasks = new Uint32Array(ingredientCount);
    for (let i = 0; i < ingredientCount; i += 1) {
      const ingredient = getIngredientAt(recipe, i);
      bitmasks[i] = computeIngredientMask(ingredient.name, ingredient.pantryId);
    }
    recipeBitmaskCache.set(recipe, bitmasks);
  }
  return bitmasks;
}

export function ingredientMatchesToken(
  ingredient: PantryMatchableIngredient,
  token: PantryToken
): boolean {
  const { rawPadded, strippedPadded } = normalizeIngredientPair(ingredient.name);
  return matchesCompiledToken(rawPadded, strippedPadded, ingredient.pantryId, getCompiledToken(token));
}

export function scoreRecipeCollectionByPantry<TRecipe extends object>(
  recipes: readonly TRecipe[],
  selectedTokenIds: string[],
  getIngredientCount: (recipe: TRecipe) => number,
  getIngredientAt: (recipe: TRecipe, index: number) => PantryMatchableIngredient,
  getBridgeProductId: (recipe: TRecipe) => string | undefined
): GenericPantryMatchResult<TRecipe>[] {
  if (selectedTokenIds.length === 0) return [];
  const selectedSet = new Set(selectedTokenIds);
  const activeTokens: CompiledPantryToken[] = [];
  let activeMask = 0;
  for (let i = 0; i < COMPILED_QUICK_PANTRY_TOKENS.length; i += 1) {
    const compiled = COMPILED_QUICK_PANTRY_TOKENS[i];
    if (selectedSet.has(compiled.token.id)) {
      activeTokens.push(compiled);
      activeMask |= compiled.bit;
    }
  }
  if (activeTokens.length === 0) return [];

  const results: GenericPantryMatchResult<TRecipe>[] = [];

  if (CAN_USE_BITMASK) {
    for (let r = 0; r < recipes.length; r += 1) {
      const recipe = recipes[r];
      const ingredientCount = getIngredientCount(recipe);
      const bitmasks = getOrComputeRecipeBitmasks(recipe, ingredientCount, getIngredientAt);

      let matchedTokensMask = 0;
      let matchedIngredientCount = 0;
      for (let i = 0; i < bitmasks.length; i += 1) {
        const overlap = bitmasks[i] & activeMask;
        if (overlap !== 0) {
          matchedTokensMask |= overlap;
          matchedIngredientCount += 1;
        }
      }

      if (matchedTokensMask === 0) continue;

      const matchedLabels: string[] = [];
      for (let i = 0; i < activeTokens.length; i += 1) {
        if ((matchedTokensMask & activeTokens[i].bit) !== 0) {
          matchedLabels.push(activeTokens[i].token.label);
        }
      }

      const coreIngredientsCount = Math.max(3, Math.min(8, ingredientCount));
      const score = Math.min(
        98,
        Math.round(
          (matchedLabels.length / activeTokens.length) * 55 +
            (Math.min(matchedIngredientCount, coreIngredientsCount) / coreIngredientsCount) * 45
        )
      );

      results.push({
        recipe,
        matchPercent: score,
        matchedLabels,
        missingCount: Math.max(0, ingredientCount - matchedIngredientCount),
        bridgeProductId: getBridgeProductId(recipe),
      });
    }
  } else {
    for (let r = 0; r < recipes.length; r += 1) {
      const recipe = recipes[r];
      const ingredientCount = getIngredientCount(recipe);
      const matchedTokenIds = new Set<string>();
      let matchedIngredientCount = 0;

      for (let i = 0; i < ingredientCount; i += 1) {
        const ingredient = getIngredientAt(recipe, i);
        const { rawPadded, strippedPadded } = normalizeIngredientPair(ingredient.name);
        let ingredientMatched = false;
        for (let t = 0; t < activeTokens.length; t += 1) {
          const compiled = activeTokens[t];
          if (matchesCompiledToken(rawPadded, strippedPadded, ingredient.pantryId, compiled)) {
            matchedTokenIds.add(compiled.token.id);
            ingredientMatched = true;
          }
        }
        if (ingredientMatched) {
          matchedIngredientCount += 1;
        }
      }

      const matchedLabels: string[] = [];
      for (let i = 0; i < activeTokens.length; i += 1) {
        if (matchedTokenIds.has(activeTokens[i].token.id)) {
          matchedLabels.push(activeTokens[i].token.label);
        }
      }

      if (matchedLabels.length === 0) continue;

      const coreIngredientsCount = Math.max(3, Math.min(8, ingredientCount));
      const score = Math.min(
        98,
        Math.round(
          (matchedLabels.length / activeTokens.length) * 55 +
            (Math.min(matchedIngredientCount, coreIngredientsCount) / coreIngredientsCount) * 45
        )
      );

      results.push({
        recipe,
        matchPercent: score,
        matchedLabels,
        missingCount: Math.max(0, ingredientCount - matchedIngredientCount),
        bridgeProductId: getBridgeProductId(recipe),
      });
    }
  }

  return results.sort((a, b) => b.matchPercent - a.matchPercent || a.missingCount - b.missingCount);
}

export function scoreRecipeItemsByPantry<TRecipe extends object>(
  recipes: readonly TRecipe[],
  selectedTokenIds: string[],
  extractor: PantryRecipeExtractor<TRecipe>
): GenericPantryMatchResult<TRecipe>[] {
  return scoreRecipeCollectionByPantry(
    recipes,
    selectedTokenIds,
    (recipe) => extractor.getIngredients(recipe).length,
    (recipe, index) => extractor.getIngredients(recipe)[index],
    extractor.getBridgeProductId
  );
}

export function scoreRecipeSummariesByPantry(
  selectedTokenIds: string[],
  summaries: readonly RecipeSummary[] = RECIPE_SUMMARIES
): RecipeSummaryPantryMatchResult[] {
  return scoreRecipeCollectionByPantry(
    summaries,
    selectedTokenIds,
    (summary) => summary.ingredientNames.length,
    (summary, index) => ({
      name: summary.ingredientNames[index],
      pantryId: summary.ingredientPantryIds?.[index],
    }),
    (summary) => summary.kitProductId || summary.primaryRecommendedProductId
  );
}
