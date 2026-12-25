import type { Recipe } from '@va-dunu/core';

export interface IndexedRecipeEntry {
  recipe: Recipe;
  titleLower: string;
  localNameLower: string;
  partLower: string;
  ingredientNamesLower: string[];
}

export function buildRecipeSearchIndex(recipes: readonly Recipe[]): IndexedRecipeEntry[] {
  return recipes.map((recipe) => ({
    recipe,
    titleLower: recipe.title.toLowerCase(),
    localNameLower: recipe.localName ? recipe.localName.toLowerCase() : '',
    partLower: recipe.part.toLowerCase(),
    ingredientNamesLower: recipe.ingredients.map((ingredient) => ingredient.name.toLowerCase()),
  }));
}

export function filterIndexedRecipes(
  index: readonly IndexedRecipeEntry[],
  query: string,
  allRecipes: readonly Recipe[]
): Recipe[] {
  const q = query.trim().toLowerCase();
  if (!q) return allRecipes as Recipe[];

  const matches: Recipe[] = [];
  for (let i = 0; i < index.length; i += 1) {
    const entry = index[i];
    if (
      entry.titleLower.includes(q) ||
      (entry.localNameLower.length > 0 && entry.localNameLower.includes(q)) ||
      entry.partLower.includes(q) ||
      entry.ingredientNamesLower.some((name) => name.includes(q))
    ) {
      matches.push(entry.recipe);
    }
  }
  return matches;
}
