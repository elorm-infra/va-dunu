import { ALL_RECIPES } from '../data/recipes';
import type { IngredientItem, Recipe } from '../types/cookbook';
import { QUICK_PANTRY_TOKENS, type PantryToken } from './pantrySummaryMatcher';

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

function ingredientMatchesToken(ingredient: IngredientItem, token: PantryToken): boolean {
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

export function scoreRecipeListByPantry(
  recipes: readonly Recipe[],
  selectedTokenIds: string[]
): PantryMatchResult[] {
  if (selectedTokenIds.length === 0) return [];
  const activeTokens = QUICK_PANTRY_TOKENS.filter((t) => selectedTokenIds.includes(t.id));
  if (activeTokens.length === 0) return [];

  const results: PantryMatchResult[] = [];
  for (const recipe of recipes) {
    const matchedTokenIds = new Set<string>();
    let matchedIngredientCount = 0;

    for (const ingredient of recipe.ingredients) {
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

    const coreIngredientsCount = Math.max(3, Math.min(8, recipe.ingredients.length));
    const score = Math.min(
      98,
      Math.round(
        (matchedLabels.length / activeTokens.length) * 55 +
          (Math.min(matchedIngredientCount, coreIngredientsCount) / coreIngredientsCount) * 45
      )
    );

    const missingCount = Math.max(0, recipe.ingredients.length - matchedIngredientCount);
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

export function scoreRecipesByPantry(selectedTokenIds: string[]): PantryMatchResult[] {
  return scoreRecipeListByPantry(ALL_RECIPES, selectedTokenIds);
}
