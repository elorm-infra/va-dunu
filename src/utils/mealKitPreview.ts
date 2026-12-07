// A visibility flag, not access control or authorization to sell anything.
// Unset preserves the current preview. Opt out on the recipe-beta build.
export const mealKitPreview = import.meta.env?.VITE_VA_DUNU_MEAL_KITS !== 'off';

export function availablePrepMode(mode: 'scratch' | 'kit') {
  return mealKitPreview ? mode : 'scratch';
}
