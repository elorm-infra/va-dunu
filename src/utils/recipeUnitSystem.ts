export type RecipeUnitSystem = 'us' | 'metric';

export interface RecipeUnitSystemOverride {
  recipeId: string;
  unit: RecipeUnitSystem;
}

export function resolveRecipeUnitSystem(
  override: RecipeUnitSystemOverride | null,
  recipeId: string,
  hubDefaultUnit: RecipeUnitSystem
): RecipeUnitSystem {
  return override?.recipeId === recipeId ? override.unit : hubDefaultUnit;
}
