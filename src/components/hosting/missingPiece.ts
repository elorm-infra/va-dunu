import { RECIPE_BY_ID } from '../../data/recipes';
import { formatScaledAmount } from '../../utils/formatters';
import { hostingMenu, type HostingBrief } from '../../../packages/core/src/hosting/preview';

export const MISSING_PIECE_BASE_ID = 'VD-003';
export const MISSING_PIECE_BASE_NAME = 'Ghana Tomato Stew Base';

export function canMarkMissingPiece(plan: Pick<HostingBrief, 'service' | 'menuId'>) {
  return plan.service === 'cook' && plan.menuId === 'HP-01';
}

export function estimateMissingPiece(plan: HostingBrief, units: 'us' | 'metric'): string | null {
  const jollof = RECIPE_BY_ID['VD-009'];
  const ingredient = jollof?.ingredients.find(row => row.dependencyRecipeId === MISSING_PIECE_BASE_ID);
  const range = hostingMenu(plan.menuId)?.guestRange;
  if (!canMarkMissingPiece(plan) || !range || !Number.isInteger(plan.guests) ||
      plan.guests < range[0] || plan.guests > range[1] || !ingredient) return null;
  const amount = units === 'us' ? ingredient.usAmount : ingredient.metricAmount;
  const unit = units === 'us' ? ingredient.usUnit : ingredient.metricUnit;
  if (amount === null || !Number.isFinite(amount) || amount <= 0 || !unit) return null;
  return formatScaledAmount(amount, unit, plan.guests / jollof.baseServings);
}
