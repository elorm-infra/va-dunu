import type { GhanaRegionId } from '@va-dunu/core';

type Cover = { image: string; alt: string } | { illustration: true };
type GhanaTableIssue = {
  number: string;
  regionLabel: string;
  region: GhanaRegionId;
  coverWord: string;
  kicker: string;
  title: string;
  dek: string;
  greeting: {
    phrase: string;
    translation: string;
  };
  recipeId: string;
  recipeLabel: string;
  cookLabel: string;
  caption: string;
  cover: Cover;
};

export const GHANA_TABLE_ISSUES = [
  {
    number: '01', regionLabel: 'Volta', region: 'volta-ewe',
    coverWord: 'VOLTA', kicker: 'Field notes from the Ghanaian kitchen',
    title: 'Where the lagoon meets the table.',
    dek: 'Okra, smoked fish, a little zomi. In this edition we start with a bowl of fetri detsi and a piece of akple to scoop it up.',
    greeting: { phrase: 'Woezɔ · Va ɖu nu!', translation: 'Welcome · Come and eat!' },
    recipeId: 'VD-026', recipeLabel: 'Fetri detsi', cookLabel: 'Cook fetri detsi',
    caption: 'Fetri detsi and akple', cover: { image: 'dish-fetri-akple.jpg', alt: 'Fetri detsi served with akple' },
  },
  {
    number: '02', regionLabel: 'Greater Accra', region: 'coastal-ga',
    coverWord: 'ACCRA', kicker: 'The grill edition',
    title: 'Smoke, pepper, and the whole fish.',
    dek: 'A blistered tilapia, soft banku to pull apart, and a sharp pepper sauce. This Accra table is built on the contrast between the three.',
    greeting: { phrase: 'Ojekoo · Agoo!', translation: 'Good morning · May I enter?' },
    recipeId: 'VD-032', recipeLabel: 'Whole charcoal-grilled tilapia', cookLabel: 'Grill the tilapia',
    caption: 'Grilled tilapia and banku', cover: { image: 'dish-banku-tilapia.jpg', alt: 'Grilled whole tilapia served with banku' },
  },
  {
    number: '03', regionLabel: 'Ashanti', region: 'forest-akan',
    coverWord: 'ASHANTI', kicker: 'The greens edition',
    title: 'The good green pot.',
    dek: 'Kontomire is the point, not the side. Cocoyam leaves, agushie and red palm oil make a rich stew; plain boiled yam leaves room for every spoonful of it.',
    greeting: { phrase: 'Akwaaba!', translation: 'Welcome to the hearth' },
    recipeId: 'VD-027', recipeLabel: 'Kontomire stew', cookLabel: 'Cook kontomire stew',
    caption: 'Kontomire and ampesi', cover: { image: 'dish-kontomire-ampesi.jpg', alt: 'Kontomire stew served with ampesi' },
  },
  {
    number: '04', regionLabel: 'Northern Region', region: 'northern-savannah',
    coverWord: 'TAMALE', kicker: 'The fire edition',
    title: 'The skewer doesn’t need a plate.',
    dek: 'Ginger, ground peanuts and the perfume of a hot grill. Take chichinga as a snack off the skewer or make it the center of dinner. Our version brings beef and mushrooms to the same table.',
    greeting: { phrase: 'Dasuba · Maraba!', translation: 'Good morning · Welcome!' },
    recipeId: 'VD-031', recipeLabel: 'Beef and mushroom chichinga', cookLabel: 'Cook chichinga',
    caption: 'Chichinga over the fire', cover: { image: 'dish-chichinga-fire.jpg', alt: 'Spiced chichinga skewers with charred edges' },
  },
  {
    number: '05', regionLabel: 'Central Coast', region: 'central-fante',
    coverWord: 'DOKONO', kicker: 'The coastal edition',
    title: 'A table wrapped in leaves.',
    dek: 'Unwrap a portion of dokono, the Fante style of kenkey, and ladle Cape Coast Fante Fante fish stew beside it. The leaf and the gentle palm-oil poach set this coastal table apart.',
    greeting: { phrase: 'Akwaaba, bra bedzi!', translation: 'Welcome, come and eat!' },
    recipeId: 'VD-049', recipeLabel: 'Fante Fante to serve with dokono', cookLabel: 'Cook Fante Fante',
    caption: 'Cape Coast and Elmina · A dokono table', cover: { illustration: true },
  },
] as const satisfies readonly GhanaTableIssue[];

// Reuse the authored checkpoints in recipe reading; do not change the guide or timer.
export const GHANA_TABLE_NOTE_STEPS: Readonly<Partial<Record<string, string>>> = {
  'VD-026': 'Add okra and second wave of fresh ginger base',
  'VD-027': 'Set fluffy agushie curds untouched',
  'VD-031': 'Sear over a two-zone charcoal fire',
  'VD-032': 'Sear until natural skin release',
  'VD-049': 'Lay fish in gently and swirl, never stir',
};

type ChefNote = {
  step: string;
  title: string;
  text: string;
  link?: { label: string; href: string };
};

/** Optional scratch variations, separate from the recipe, audio and timer plan. */
export const GHANA_TABLE_CHEF_NOTES: Readonly<Partial<Record<string, readonly ChefNote[]>>> = {
  'VD-009': [
    {
      step: 'Build and taste the simmering stew base',
      title: 'Roast before you blend',
      text: 'If you’re making the stew base from scratch, roast the tomatoes, red pepper and onion until they soften and pick up browned edges. Blend them for the base, then reduce it as directed. This swaps in roasted vegetables; it doesn’t add another tray of vegetables to the pot.',
      link: { label: 'Read the tomato stew base recipe', href: '#/recipe/VD-003' },
    },
    {
      step: 'Fold in rice once and calibrate liquid',
      title: 'Toast the rice before the stock',
      text: 'For this variation, hold back the stock when you warm the tomato base in the previous step. Stir the well-drained rice into the thick base over medium heat until the grains are glossy and evenly coated. Keep it moving so the sauce doesn’t catch. Then add the hot stock using the recipe’s liquid-level cue and continue with the covered bake.',
    },
  ],
};
