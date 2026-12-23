import { ALL_RECIPES } from '../data/recipes';
import type { Recipe } from '../types/cookbook';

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
