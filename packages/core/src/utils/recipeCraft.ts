import type { IngredientItem, Recipe } from '../types/cookbook';
import { formatScaledAmount, toKitchenFraction } from './formatters';
import { ML_PER_FL_OZ } from './units';

export interface RecipeYieldUnit {
  singular: string;
  plural: string;
  controlVerb: string;
}

export interface BatchMultiplierPreset {
  label: string;
  multiplier: number;
  servings: number;
}

export interface RecipeTimeBreakdown {
  totalMinutes: number;
  activeMinutes: number;
  passiveMinutes: number;
  passiveLabel: string;
}

export interface SpiritPerGlassMeasure {
  index: number;
  name: string;
  perGlassLabel: string;
  totalLabel: string;
}

export interface BatchBarGuide {
  estimatedVolumeMl: number;
  estimatedVolumeLabel: string;
  vesselRecommendation: string;
  zeroProofVolumeMl: number;
  zeroProofVolumeLabel: string;
  zeroProofVesselRecommendation: string;
  hasPreDilution: boolean;
  dilutionGuidance: string;
  supportsSpiritOnSide: boolean;
  spiritIndices: number[];
  baseIndices: number[];
  spiritPerGlass: SpiritPerGlassMeasure[];
  spiritOnSideGuidance: string;
}

const FIERY_CHILI_PANTRY_IDS = new Set(['VD-I007', 'VD-I008']);
const CONCENTRATED_SPICE_PANTRY_IDS = new Set(['VD-I005', 'VD-I006', 'VD-I025']);
const ALKALI_LEAVENER_PANTRY_IDS = new Set(['VD-I028']);

const FIERY_CHILI_RE = /\b(scotch bonnet|habanero|kpakpo shito|cayenne|dried chile|chili flakes)\b/i;
const CONCENTRATED_SPICE_RE =
  /\b(bitters|angostura|whole cloves?|ground cloves?|hwentia|grains of selim|prekese|grains of paradise|famwisa|nutmeg|star anise|allspice)\b/i;
const ALKALI_LEAVENER_RE = /\b(kanwe|kanwa|trona|baking soda|baking powder|instant dry yeast)\b/i;
const GARLIC_CLOVE_RE = /\bgarlic\b/i;

const SPIRIT_INGREDIENT_RE =
  /\b(tequila|mezcal|liqueur|cointreau|triple sec|rum|gin|vodka|whiskey|bourbon|rye|brandy|bitters)\b/i;
const NON_LIQUID_BAR_ITEM_RE = /\b(ice|garnish|garnishes|salt|rim)\b/i;

function isBarRecipe(recipe: Recipe): boolean {
  return (
    recipe.part === 'The Bar' ||
    recipe.hostingRole === 'Cocktail' ||
    recipe.hostingRole === 'Zero-Proof Drink'
  );
}

export function getRecipeYieldUnit(recipe: Recipe): RecipeYieldUnit {
  if (recipe.hostingRole === 'Cocktail') {
    return { singular: 'cocktail', plural: 'cocktails', controlVerb: 'Mixing for:' };
  }
  if (recipe.hostingRole === 'Zero-Proof Drink') {
    if (/\bglass/i.test(recipe.yieldText)) {
      return { singular: 'glass', plural: 'glasses', controlVerb: 'Batching for:' };
    }
    return { singular: 'drink', plural: 'drinks', controlVerb: 'Batching for:' };
  }
  if (recipe.hostingRole === 'Condiment') {
    return { singular: 'serving', plural: 'servings', controlVerb: 'Making for:' };
  }
  if (recipe.hostingRole === 'Foundation') {
    if (/\bdrink/i.test(recipe.yieldText)) {
      return { singular: 'drink', plural: 'drinks', controlVerb: 'Batching for:' };
    }
    return { singular: 'serving', plural: 'servings', controlVerb: 'Batching for:' };
  }
  return { singular: 'person', plural: 'people', controlVerb: 'Cooking for:' };
}

export function formatYieldCount(recipe: Recipe, count: number): string {
  const unit = getRecipeYieldUnit(recipe);
  return `${count} ${count === 1 ? unit.singular : unit.plural}`;
}

export function getBatchMultiplierPresets(
  baseServings: number,
  maxServings = 40
): BatchMultiplierPreset[] {
  const candidates: Array<{ label: string; multiplier: number }> = [
    { label: '½×', multiplier: 0.5 },
    { label: '1×', multiplier: 1 },
    { label: '2×', multiplier: 2 },
    { label: '3×', multiplier: 3 },
  ];

  const byServings = new Map<number, BatchMultiplierPreset>();
  for (const candidate of candidates) {
    const servings = Math.round(baseServings * candidate.multiplier);
    if (servings < 1 || servings > maxServings) continue;
    // If ½× rounds to the same count as 1×, keep 1× so the base preset stays clearly labeled.
    if (!byServings.has(servings) || candidate.multiplier === 1) {
      byServings.set(servings, {
        label: candidate.label,
        multiplier: candidate.multiplier,
        servings,
      });
    }
  }

  return Array.from(byServings.values()).sort((a, b) => a.multiplier - b.multiplier);
}

export function getRecipeTimeBreakdown(recipe: Recipe, isKitMode: boolean): RecipeTimeBreakdown {
  const totalMinutes = isKitMode && recipe.kitMode ? recipe.kitMode.expressMinutes : recipe.totalMinutes;
  const activeMinutes = Math.min(Math.max(0, recipe.activeMinutes), totalMinutes);
  const passiveMinutes = Math.max(0, totalMinutes - activeMinutes);

  let passiveLabel = 'Simmer / rest';
  if (isBarRecipe(recipe) || recipe.id === 'VD-008') {
    passiveLabel = 'Chill / steep';
  } else {
    const cues = `${recipe.makeAhead} ${recipe.method.map((step) => step.title).join(' ')}`;
    if (/soak|ferment|proof|rise|marinat/i.test(cues)) {
      passiveLabel = 'Rest / simmer';
    }
  }

  return {
    totalMinutes,
    activeMinutes,
    passiveMinutes,
    passiveLabel,
  };
}

export function getPotentScalingWarning(ingredient: IngredientItem, scale: number): string | null {
  if (scale <= 1.5 || ingredient.dependencyRecipeId) return null;

  const { name, pantryId } = ingredient;

  if (
    (pantryId && FIERY_CHILI_PANTRY_IDS.has(pantryId)) ||
    FIERY_CHILI_RE.test(name)
  ) {
    return 'Potent heat: start around 75% when scaling up, then taste and build.';
  }

  if (
    (pantryId && CONCENTRATED_SPICE_PANTRY_IDS.has(pantryId)) ||
    (!GARLIC_CLOVE_RE.test(name) && CONCENTRATED_SPICE_RE.test(name))
  ) {
    return 'Concentrated spice: start around 75% when scaling up, then adjust to taste.';
  }

  if (
    (pantryId && ALKALI_LEAVENER_PANTRY_IDS.has(pantryId)) ||
    ALKALI_LEAVENER_RE.test(name)
  ) {
    return 'Active leavener or alkali: measure level and avoid over-scaling.';
  }

  return null;
}

export function isSpiritIngredient(ingredient: IngredientItem): boolean {
  return SPIRIT_INGREDIENT_RE.test(ingredient.name);
}

function estimateLiquidVolumeMl(ingredients: readonly IngredientItem[], scale: number): number {
  let totalMl = 0;
  for (const ing of ingredients) {
    if (ing.metricAmount === null || ing.metricAmount <= 0) continue;
    if (NON_LIQUID_BAR_ITEM_RE.test(ing.name)) continue;
    const unit = ing.metricUnit.trim().toLowerCase();
    if (unit === 'ml') {
      totalMl += ing.metricAmount * scale;
    } else if (unit === 'l') {
      totalMl += ing.metricAmount * 1000 * scale;
    }
  }
  return Math.round(totalMl);
}

function formatBatchVolume(ml: number, unitSystem: 'us' | 'metric'): string {
  if (ml <= 0) return unitSystem === 'metric' ? 'About 0 ml' : 'About 0 fl oz';
  if (unitSystem === 'metric') {
    if (ml >= 1000) {
      return `About ${(ml / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
    }
    const rounded = Math.max(10, Math.round(ml / 10) * 10);
    return `About ${rounded} ml`;
  }
  const flOz = Math.max(1, Math.round(ml / ML_PER_FL_OZ));
  if (flOz >= 64) {
    const quarts = (flOz / 32).toFixed(1).replace(/\.0$/, '');
    return `About ${flOz} fl oz (${quarts} qt)`;
  }
  return `About ${flOz} fl oz`;
}

function recommendBatchVessel(ml: number): string {
  if (ml <= 700) {
    return 'One 750 ml glass bottle or 1 qt pitcher (leave headroom to swirl)';
  }
  if (ml <= 1400) {
    return 'Two 750 ml glass bottles or one 2 qt pitcher';
  }
  if (ml <= 2100) {
    return 'Three 750 ml glass bottles or one 2 qt pitcher with headroom';
  }
  if (ml <= 3800) {
    return 'One 1-gallon beverage dispenser or two 2 qt pitchers';
  }
  const twoQt = Math.ceil(ml / 1900);
  const gallon = Math.ceil(ml / 3785);
  return `${twoQt} x 2 qt pitchers or ${gallon} x 1-gallon dispensers`;
}

function formatPerGlassMeasure(
  ingredient: IngredientItem,
  baseServings: number,
  unitSystem: 'us' | 'metric'
): string {
  const safeBase = Math.max(1, baseServings);
  if (unitSystem === 'metric') {
    const unit = ingredient.metricUnit.trim().toLowerCase();
    if (ingredient.metricAmount !== null && ingredient.metricAmount > 0 && unit === 'ml') {
      const mlPerGlass = Math.max(1, Math.round(ingredient.metricAmount / safeBase));
      return `${mlPerGlass} ml per glass`;
    }
    return `${formatScaledAmount(ingredient.metricAmount, ingredient.metricUnit, 1 / safeBase)} per glass`;
  }

  const usUnit = ingredient.usUnit.trim().toLowerCase();
  if (ingredient.usAmount !== null && ingredient.usAmount > 0 && /^cups?$/.test(usUnit)) {
    const flOzPerGlass = (ingredient.usAmount * 8) / safeBase;
    return `${toKitchenFraction(flOzPerGlass)} fl oz per glass`;
  }
  return `${formatScaledAmount(ingredient.usAmount, ingredient.usUnit, 1 / safeBase)} per glass`;
}

export function getBatchBarGuide(
  recipe: Recipe,
  servings: number,
  unitSystem: 'us' | 'metric'
): BatchBarGuide | null {
  if (!isBarRecipe(recipe)) return null;

  const safeServings = Math.max(1, servings);
  const scale = safeServings / Math.max(1, recipe.baseServings);

  const spiritIndices: number[] = [];
  const baseIndices: number[] = [];
  recipe.ingredients.forEach((ing, index) => {
    if (isSpiritIngredient(ing)) spiritIndices.push(index);
    else baseIndices.push(index);
  });

  const baseIngredients = baseIndices.map((index) => recipe.ingredients[index]);
  const estimatedVolumeMl = estimateLiquidVolumeMl(recipe.ingredients, scale);
  const zeroProofVolumeMl = estimateLiquidVolumeMl(baseIngredients, scale);

  const hasPreDilution = recipe.ingredients.some((ing) => /pre-dilution/i.test(ing.name));
  const dilutionGuidance = hasPreDilution
    ? 'Cold water is already measured into this batch to replace shaker melt. Chill thoroughly and pour over fresh ice in each glass instead of adding ice to the pitcher.'
    : 'Chill the base thoroughly before pouring and keep service ice in a separate bucket so the last glass stays vivid.';

  const supportsSpiritOnSide = recipe.hostingRole === 'Cocktail' && spiritIndices.length > 0;
  const spiritPerGlass: SpiritPerGlassMeasure[] = supportsSpiritOnSide
    ? spiritIndices.map((index) => {
        const ing = recipe.ingredients[index];
        return {
          index,
          name: ing.name,
          perGlassLabel: formatPerGlassMeasure(ing, recipe.baseServings, unitSystem),
          totalLabel:
            unitSystem === 'us'
              ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
              : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale),
        };
      })
    : [];

  return {
    estimatedVolumeMl,
    estimatedVolumeLabel: formatBatchVolume(estimatedVolumeMl, unitSystem),
    vesselRecommendation: recommendBatchVessel(estimatedVolumeMl),
    zeroProofVolumeMl,
    zeroProofVolumeLabel: formatBatchVolume(zeroProofVolumeMl, unitSystem),
    zeroProofVesselRecommendation: recommendBatchVessel(zeroProofVolumeMl),
    hasPreDilution,
    dilutionGuidance,
    supportsSpiritOnSide,
    spiritIndices,
    baseIndices,
    spiritPerGlass,
    spiritOnSideGuidance:
      'Keep the chilled pitcher strictly zero-proof for mixed-age tables. Pour spirit measures to order with a jigger, and use distinct glassware or garnish markers for alcoholic pours.',
  };
}
