import type { Recipe } from '../types/cookbook';
import { MANUSCRIPT_RECIPES } from './recipesManuscript';
import { STAPLES_RECIPES } from './recipesStaples';
import { SOUPS_STEWS_RECIPES } from './recipesSoupsStews';
import { FIRE_STREET_DRINKS_RECIPES } from './recipesFireStreetDrinks';

export const ALL_RECIPES: Recipe[] = [
  ...MANUSCRIPT_RECIPES,
  ...STAPLES_RECIPES,
  ...SOUPS_STEWS_RECIPES,
  ...FIRE_STREET_DRINKS_RECIPES,
];

export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(
  ALL_RECIPES.map((recipe) => [recipe.id, recipe])
);

// Curated visual showcase using strictly unique photography per dish on the homepage
export const FEATURED_SPREAD_IDS = {
  lead: 'VD-009', // Party Jollof (dish-party-jollof.jpg)
  sideStack: ['VD-010', 'VD-032', 'VD-026'], // Waakye, Grilled Tilapia, Fetri Detsi
  galleryRow: ['VD-012', 'VD-025', 'VD-031', 'VD-029', 'VD-027', 'VD-035'], // Red Red, Palm-Nut Soup, Chichinga, Kelewele, Kontomire, Sobolo
};
