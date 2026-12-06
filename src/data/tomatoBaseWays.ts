export const TOMATO_BASE_WAYS = {
  'VD-009': {
    label: 'Party Jollof',
    step: 'Build and taste the simmering stew base',
    prep: 'Make the long-fried tomato base ahead.',
    fresh: 'Bring stock, thyme and bay to the pot.',
    character: 'The rice cooks in the seasoned base. Keep this step and the covered steam rather than stirring sauce into cooked rice.',
  },
  'VD-010': {
    label: 'Waakye',
    step: 'Rest, fluff, and set the Waakye table',
    prep: 'Have the tomato stew ready to serve.',
    fresh: 'Cook the rice and beans with sorghum leaves; add the sides you like.',
    character: 'Spoon the stew alongside. It isn’t the cooking liquid for the rice and beans.',
  },
  'VD-043': {
    label: 'Corned Beef & Egg Stew',
    step: 'Warm tomato stew base with crisp vegetables',
    prep: 'Start with the cooked tomato base.',
    fresh: 'Add red onion, green bell pepper, eggs and corned beef.',
    character: 'Fold gently so the beef stays in pieces and the eggs set in soft curds.',
  },
} as const;

export type TomatoBaseRecipeId = keyof typeof TOMATO_BASE_WAYS;
export const TOMATO_BASE_JUMP = 'tomato-base';
export function tomatoBaseWay(id: string) {
  return Object.hasOwn(TOMATO_BASE_WAYS, id) ? TOMATO_BASE_WAYS[id as TomatoBaseRecipeId] : undefined;
}
