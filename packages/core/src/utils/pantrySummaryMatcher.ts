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

function hasWholePhrase(normalizedText: string, phrase: string): boolean {
  const normalizedPhrase = normalizeIngredientText(phrase);
  if (!normalizedText || !normalizedPhrase) return false;
  return ` ${normalizedText} `.includes(` ${normalizedPhrase} `);
}

export function ingredientMatchesToken(
  ingredient: { name: string; pantryId?: string },
  token: PantryToken
): boolean {
  const rawNormalized = normalizeIngredientText(ingredient.name);
  const strippedNormalized = normalizeIngredientText(stripParentheticals(ingredient.name));

  if (
    token.excludePhrases?.some(
      (phrase) => hasWholePhrase(rawNormalized, phrase) || hasWholePhrase(strippedNormalized, phrase)
    )
  ) {
    return false;
  }

  if (ingredient.pantryId && token.pantryIds?.includes(ingredient.pantryId)) {
    return true;
  }

  return token.keywords.some((kw) => hasWholePhrase(strippedNormalized, kw));
}

export function scoreRecipeItemsByPantry<TRecipe>(
  recipes: readonly TRecipe[],
  selectedTokenIds: string[],
  extractor: PantryRecipeExtractor<TRecipe>
): GenericPantryMatchResult<TRecipe>[] {
  if (selectedTokenIds.length === 0) return [];
  const activeTokens = QUICK_PANTRY_TOKENS.filter((t) => selectedTokenIds.includes(t.id));
  if (activeTokens.length === 0) return [];

  const results: GenericPantryMatchResult<TRecipe>[] = [];
  for (const recipe of recipes) {
    const ingredients = extractor.getIngredients(recipe);
    const matchedTokenIds = new Set<string>();
    let matchedIngredientCount = 0;

    for (const ingredient of ingredients) {
      let ingredientMatched = false;
      for (const token of activeTokens) {
        if (ingredientMatchesToken(ingredient, token)) {
          matchedTokenIds.add(token.id);
          ingredientMatched = true;
        }
      }
      if (ingredientMatched) {
        matchedIngredientCount += 1;
      }
    }

    const matchedLabels = activeTokens
      .filter((token) => matchedTokenIds.has(token.id))
      .map((token) => token.label);

    if (matchedLabels.length === 0) continue;

    const coreIngredientsCount = Math.max(3, Math.min(8, ingredients.length));
    const score = Math.min(
      98,
      Math.round(
        (matchedLabels.length / activeTokens.length) * 55 +
          (Math.min(matchedIngredientCount, coreIngredientsCount) / coreIngredientsCount) * 45
      )
    );

    const missingCount = Math.max(0, ingredients.length - matchedIngredientCount);
    const bridgeProductId = extractor.getBridgeProductId(recipe);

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

export function scoreRecipeSummariesByPantry(
  selectedTokenIds: string[],
  summaries: readonly RecipeSummary[] = RECIPE_SUMMARIES
): RecipeSummaryPantryMatchResult[] {
  return scoreRecipeItemsByPantry(summaries, selectedTokenIds, {
    getIngredients: (summary) =>
      summary.ingredientNames.map((name, index) => ({
        name,
        pantryId: summary.ingredientPantryIds?.[index],
      })),
    getBridgeProductId: (summary) => summary.kitProductId || summary.primaryRecommendedProductId,
  });
}
