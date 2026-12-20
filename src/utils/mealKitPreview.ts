// A visibility flag, not access control or authorization to sell anything.
// Unset preserves the current preview. Opt out on the recipe-beta build.
export const mealKitPreview = import.meta.env?.VITE_VA_DUNU_MEAL_KITS !== 'off';

// Explicit opt-in flag for closed lid-verification scanner entry points (staging/QA only).
export const lidVerificationEnabled = import.meta.env?.VITE_VA_DUNU_LID_VERIFICATION === 'true';

export function availablePrepMode(mode: 'scratch' | 'kit') {
  return mealKitPreview ? mode : 'scratch';
}
