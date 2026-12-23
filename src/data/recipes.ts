import { ALL_RECIPES as catalog } from '../../packages/core/src/data/recipes';
import type { Recipe } from '@va-dunu/core';
import { isMealKitProductId } from './routeRegistry';
import { mealKitPreview } from '../utils/mealKitPreview';

export * from '../../packages/core/src/data/recipes';

export const ALL_RECIPES = mealKitPreview ? catalog : catalog.map(recipe => ({
  ...recipe,
  kitMode: undefined,
  recommendedProductIds: recipe.recommendedProductIds?.filter(id => !isMealKitProductId(id)),
}));
export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(ALL_RECIPES.map(recipe => [recipe.id, recipe]));
