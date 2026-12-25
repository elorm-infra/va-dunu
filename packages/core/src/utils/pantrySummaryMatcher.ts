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

export interface RecipeSummaryPantryMatchResult {
  recipe: RecipeSummary;
  matchPercent: number;
  matchedLabels: string[];
  missingCount: number;
  bridgeProductId?: string;
}

export function scoreRecipeSummariesByPantry(
  selectedTokenIds: string[],
  summaries: readonly RecipeSummary[] = RECIPE_SUMMARIES
): RecipeSummaryPantryMatchResult[] {
  if (selectedTokenIds.length === 0) return [];
  const activeTokens = QUICK_PANTRY_TOKENS.filter((t) => selectedTokenIds.includes(t.id));

  const results: RecipeSummaryPantryMatchResult[] = [];
  for (const summary of summaries) {
    const ingText = summary.ingredientNames.map((name) => name.toLowerCase()).join(' | ');
    const matchedLabels: string[] = [];

    for (const token of activeTokens) {
      if (token.keywords.some((kw) => ingText.includes(kw))) {
        matchedLabels.push(token.label);
      }
    }

    if (matchedLabels.length === 0) continue;

    const coreIngredientsCount = Math.max(3, Math.min(8, summary.ingredientNames.length));
    const matchedIngredientCount = summary.ingredientNames.filter((name) => {
      const lower = name.toLowerCase();
      return activeTokens.some((tok) => tok.keywords.some((kw) => lower.includes(kw)));
    }).length;

    const score = Math.min(
      98,
      Math.round(
        (matchedLabels.length / activeTokens.length) * 55 +
          (Math.min(matchedIngredientCount, coreIngredientsCount) / coreIngredientsCount) * 45
      )
    );

    const missingCount = Math.max(1, summary.ingredientNames.length - matchedIngredientCount);
    const bridgeProductId = summary.kitProductId || summary.primaryRecommendedProductId;

    results.push({
      recipe: summary,
      matchPercent: score,
      matchedLabels,
      missingCount,
      bridgeProductId,
    });
  }

  return results.sort((a, b) => b.matchPercent - a.matchPercent || a.missingCount - b.missingCount);
}
