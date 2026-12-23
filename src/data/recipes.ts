import { ALL_RECIPES as catalog } from '../../packages/core/src/data/recipes';
import { PRODUCT_BY_ID } from '@va-dunu/core';
import type { Recipe } from '@va-dunu/core';
import { mealKitPreview } from '../utils/mealKitPreview';

export * from '../../packages/core/src/data/recipes';

export const ALL_RECIPES = mealKitPreview ? catalog : catalog.map(recipe => ({
  ...recipe,
  kitMode: undefined,
  recommendedProductIds: recipe.recommendedProductIds?.filter(id => PRODUCT_BY_ID[id]?.category !== 'Meal Kits'),
}));
export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(ALL_RECIPES.map(recipe => [recipe.id, recipe]));
