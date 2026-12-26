import { ALL_RECIPES } from '../data/recipes';
import type { Recipe } from '../types/cookbook';
import {
  QUICK_PANTRY_TOKENS,
  scoreRecipeCollectionByPantry,
  type PantryToken,
} from './pantrySummaryMatcher';

export { QUICK_PANTRY_TOKENS, type PantryToken };

// ========================================================
// SMART FRIDGE & PANTRY MATCHER ("Cook With What You Have")
// ========================================================

export interface PantryMatchResult {
  recipe: Recipe;
  matchPercent: number;
  matchedLabels: string[];
  missingCount: number;
  bridgeProductId?: string;
}

export function scoreRecipeListByPantry(
  recipes: readonly Recipe[],
  selectedTokenIds: string[]
): PantryMatchResult[] {
  return scoreRecipeCollectionByPantry(
    recipes,
    selectedTokenIds,
    (recipe) => recipe.ingredients.length,
    (recipe, index) => recipe.ingredients[index],
    (recipe) => recipe.kitMode?.kitProductId || recipe.recommendedProductIds?.[0]
  );
}

export function scoreRecipesByPantry(selectedTokenIds: string[]): PantryMatchResult[] {
  return scoreRecipeListByPantry(ALL_RECIPES, selectedTokenIds);
}
