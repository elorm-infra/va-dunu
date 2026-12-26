import { RECIPE_SUMMARIES as catalog, type RecipeSummary } from '../../packages/core/src/data/recipeSummaries';
import { isMealKitProductId } from '@va-dunu/core';
import { mealKitPreview } from '../utils/mealKitPreview';

export type { RecipeSummary };

export const RECIPE_SUMMARIES: readonly RecipeSummary[] = mealKitPreview
  ? catalog
  : catalog.map((summary) => ({
      ...summary,
      hasKitMode: false,
      kitProductId: undefined,
      kitExpressMinutes: undefined,
      kitStepCount: undefined,
      kitIngredientCount: undefined,
      primaryRecommendedProductId:
        summary.primaryRecommendedProductId && !isMealKitProductId(summary.primaryRecommendedProductId)
          ? summary.primaryRecommendedProductId
          : undefined,
    }));

export const RECIPE_SUMMARY_BY_ID: Readonly<Record<string, RecipeSummary>> = Object.fromEntries(
  RECIPE_SUMMARIES.map((summary) => [summary.id, summary])
);
