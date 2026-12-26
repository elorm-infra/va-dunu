import { ALL_RECIPES } from '../data/recipes';
import type { Recipe } from '../types/cookbook';
import {
  QUICK_PANTRY_TOKENS,
  scoreRecipeItemsByPantry,
  type GenericPantryMatchResult,
  type PantryToken,
} from './pantrySummaryMatcher';

export { QUICK_PANTRY_TOKENS, type PantryToken };

// ========================================================
// SMART FRIDGE & PANTRY MATCHER ("Cook With What You Have")
// ========================================================

export type PantryMatchResult = GenericPantryMatchResult<Recipe>;

export function scoreRecipeListByPantry(
  recipes: readonly Recipe[],
  selectedTokenIds: string[]
): PantryMatchResult[] {
  return scoreRecipeItemsByPantry(recipes, selectedTokenIds, {
    getIngredients: (recipe) => recipe.ingredients,
    getBridgeProductId: (recipe) => recipe.kitMode?.kitProductId || recipe.recommendedProductIds?.[0],
  });
}

export function scoreRecipesByPantry(selectedTokenIds: string[]): PantryMatchResult[] {
  return scoreRecipeListByPantry(ALL_RECIPES, selectedTokenIds);
}
