import { formatScaledAmount, stripInternalRecipeIds } from '../utils/formatters';
import type { KitExpressMode, Recipe } from '../types/cookbook';
import { CORE_RECIPES } from './recipesCore';
import { STAPLES_RECIPES } from './recipesStaples';
import { SOUPS_STEWS_RECIPES } from './recipesSoupsStews';
import { FIRE_STREET_DRINKS_RECIPES } from './recipesFireStreetDrinks';
import { REGIONAL_DISCOVERY_RECIPES } from './recipesRegional';

export const COOK_TIME_ESTIMATE_NOTE =
  'Cook times are estimates and may vary with equipment, batch size, and ingredient prep. Follow the recipe’s doneness checks.';

const KIT_EXPRESS_OVERRIDES: Record<
  string,
  { kitMode?: KitExpressMode; recommendedProductIds: string[] }
> = {
  'VD-009': {
    recommendedProductIds: ['KIT-JOLLOF', 'PANTRY-STEW', 'GEAR-DUTCHOVEN'],
    kitMode: {
      kitProductId: 'KIT-JOLLOF',
      kitName: 'Party Jollof Box Kit',
      portionServings: 8,
      expressMinutes: 60,
      includedInBox: [
        'Va Dunu Slow-Reduced Tomato Stew Base (2 x 16 oz pouches)',
        'Pre-measured 1 kg Golden Sella basmati rice',
        'Va Dunu Jollof Bay, Thyme & White Pepper Spice Tin',
        'Small-Batch Black Shito finishing jar',
      ],
      freshItemsNeeded: [
        '{{stock}} water or low-sodium stock',
        'Optional: sliced red onion garnish & fresh salad',
      ],
      expressSteps: [
        {
          title: 'Rinse kit rice and preheat oven to 350 F (177 C)',
          instruction:
            'Measure {{rice}} from the kit. Use the same proportion of the stew pouches and spice blend as you use of the rice pack. Rinse the rice and drain for 10 minutes while the oven heats.',
          timerMinutes: 10,
          timerLabel: 'Drain washed rice',
        },
        {
          title: 'Simmer Va Dunu Stew Base pouch with stock and spice tin',
          sensoryGuide: 'tomato',
          instruction:
            'Bring your portion of the stew base, spice blend and {{stock:0.8}} hot stock to a simmer. Reserve {{stock:0.2}} to adjust the liquid after adding the rice.',
          checkpoint: 'Deep brick-red, aromatic bubbling base right out of the pouch.',
        },
        {
          title: 'Fold in rice once, seal tight, and bake 35 minutes',
          instruction:
            'Stir in the drained rice. Add only enough of the reserved stock to bring the liquid level with the rice. Seal tightly with parchment/foil under lid and bake 35 minutes undisturbed.',
          checkpoint: 'Separate, deeply glazed grains cooked tender through the core.',
          timerMinutes: 35,
          timerLabel: 'Oven-steam box jollof',
        },
        {
          title: 'Rest 10 minutes, fluff, and finish with Black Shito',
          instruction:
            'Rest covered off heat 10 minutes and fluff gently. If serving the included Black Shito, note that it contains fish and shrimp; check the label. Check labels on any packaged stock and seasonings.',
          timerMinutes: 10,
          timerLabel: 'Rest jollof',
        },
      ],
    },
  },
  'VD-010': {
    recommendedProductIds: ['KIT-WAAKYE', 'PANTRY-SHITO', 'PANTRY-STEW'],
    kitMode: {
      kitProductId: 'KIT-WAAKYE',
      kitName: 'Complete Waakye Feast Kit',
      expressMinutes: 50,
      includedInBox: [
        'Quick-simmer black-eyed peas & jasmine rice pair',
        'Sun-dried Ghanaian Sorghum Waakye leaves + measured alkaline sachet',
        '16 oz Va Dunu Tomato Stew Base pouch',
        'Small-Batch Black Shito jar & toasted golden Gari pack',
      ],
      freshItemsNeeded: ['6 cups filtered water', 'Optional: avocado, boiled eggs, fried ripe plantain'],
      expressSteps: [
        {
          title: 'Infuse sorghum leaves and tenderize quick-cook peas',
          instruction:
            'Boil kit black-eyed peas, tied sorghum leaves, and measured alkaline sachet in 4 cups water for 25 minutes until deep burgundy and tender.',
          timerMinutes: 25,
          timerLabel: 'Simmer kit waakye beans',
        },
        {
          title: 'Add kit jasmine rice and steam 20 minutes',
          instruction:
            'Stir in rinsed kit rice, salt, and 2 cups hot water. Cover tightly over lowest heat and steam 20 minutes until fluffy maroon grains emerge.',
          checkpoint: 'Rich burgundy grains with intact creamy beans.',
          timerMinutes: 20,
          timerLabel: 'Steam kit waakye',
        },
        {
          title: 'Warm kit stew pouch and build the full Waakye table',
          instruction:
            'Warm the Va Dunu Tomato Stew pouch 5 minutes on stovetop to 165 F (74 C). Plate steaming Waakye alongside stew, toasted Gari, fresh avocado, and kit Black Shito. Note: included Black Shito contains fish and crustacean shellfish (shrimp); check all kit labels before serving.',
        },
      ],
    },
  },
  'VD-012': {
    recommendedProductIds: ['KIT-REDRED', 'PANTRY-ZOMI', 'GEAR-BANKUTA'],
    kitMode: {
      kitProductId: 'KIT-REDRED',
      kitName: 'Red Red (Gob3) & Plantain Night Kit',
      expressMinutes: 35,
      includedInBox: [
        '16 oz Va Dunu Zomi Red Palm & Tomato Stew Base',
        'Quick-cook black-eyed peas pack',
        '150 ml Single-Origin Volta Zomi finishing oil',
        '250 g toasted golden Gari',
      ],
      freshItemsNeeded: ['3 to 4 ripe yellow speckled plantains', '1 ripe avocado'],
      expressSteps: [
        {
          title: 'Simmer quick-cook beans 20 minutes',
          instruction:
            'Simmer kit black-eyed peas in 4 cups water (or pressure cook 8 min) until creamy-tender; reserve 1/2 cup broth.',
          timerMinutes: 20,
          timerLabel: 'Simmer black-eyed peas',
        },
        {
          title: 'Marry with Va Dunu Zomi Stew Base',
          instruction:
            'Fold the Zomi Tomato Stew Base pouch and 1/2 cup bean broth into the pot; simmer 10 minutes, mashing a few spoonfuls for silky body.',
          timerMinutes: 10,
          timerLabel: 'Marry Red Red stew',
        },
        {
          title: 'Crisp sweet plantains and finish with Zomi & Gari',
          instruction:
            'Pan-fry diagonal ripe plantain slices until caramelized amber. Serve Red Red drizzled with kit Volta Zomi oil, crunchy Gari, and fresh avocado.',
        },
      ],
    },
  },
  'VD-015': {
    recommendedProductIds: ['KIT-BANKU', 'GEAR-BANKUTA', 'PANTRY-SHITO'],
    kitMode: {
      kitProductId: 'KIT-BANKU',
      kitName: 'Banku & Coastal Grill Kit',
      expressMinutes: 35,
      includedInBox: [
        'House-Blended 2:1 Fermented Corn & Cassava Banku Mix',
        'Coastal Ginger, Aniseed & Kpakpo Fish Marinade Paste',
        'Small-Batch Black Shito & Sobolo Concentrate',
      ],
      freshItemsNeeded: ['4 cups filtered water', 'Whole gutted tilapia or snapper'],
      expressSteps: [
        {
          title: 'Score and marinate the fish before starting Banku',
          instruction:
            'Pat whole tilapia or snapper bone-dry, cut 3 deep diagonal scores per side, and press the included Coastal Marinade Paste into every cut and cavity. Keep chilled until the grill or 475 F (246 C) broiler is hot.',
        },
        {
          title: 'Whisk Banku Mix smoothly in cold water',
          instruction:
            'Whisk 3 cups Va Dunu Banku Mix with 4 cups cold salted water off the heat until completely lump-free. Do not taste the uncooked slurry.',
        },
        {
          title: 'Drive smooth with the Banku Ta paddle',
          sensoryGuide: 'dough',
          instruction:
            'Cook over medium heat stirring nonstop 8 minutes until glossy, then press and fold against pot wall 6 minutes.',
          timerMinutes: 14,
          timerLabel: 'Drive silky kit banku',
        },
        {
          title: 'Steam Banku 5 minutes and grill the marinated fish to 145 F',
          instruction:
            'Add 1/3 cup hot water around rim, cover 5 minutes on low, beat smooth 2 minutes, and mold in a damp bowl (hold at 140 F / 60 C or above). Grill or broil the marinated fish 6 to 8 minutes per side until blistered skin releases cleanly and thickest flesh beside the backbone reads 145 F (63 C). Serve hot alongside kit Black Shito (contains fish and crustacean shellfish; check all kit labels).',
          timerMinutes: 14,
          timerLabel: 'Steam banku and grill fish',
        },
      ],
    },
  },
  'VD-031': {
    recommendedProductIds: ['KIT-CHICHINGA', 'GEAR-FIREKIT', 'PANTRY-SHITO'],
    kitMode: {
      kitProductId: 'KIT-CHICHINGA',
      kitName: 'Chichinga Live-Fire & Kelewele Kit',
      expressMinutes: 30,
      includedInBox: [
        'Va Dunu Roasted Peanut-Ginger Chichinga Crust Tin',
        '24 heavy bamboo skewers + two-zone fire chart',
        'Small-Batch Black Shito & Sobolo Concentrate',
      ],
      freshItemsNeeded: ['3 lb cubed beef sirloin or mushrooms', 'Red onion & bell peppers', 'Neutral oil'],
      expressSteps: [
        {
          title: 'Coat beef or mushrooms with oil and Chichinga Crust Tin',
          instruction:
            'Toss cubed beef (or mushrooms) with 2 tbsp neutral oil and 1/3 cup Va Dunu Chichinga Crust. Mix 1/3 cup crust with 3/4 cup oil for clean basting.',
        },
        {
          title: 'Thread with airflow spacing',
          instruction:
            'Thread beef or mushrooms, onion petals, and peppers onto soaked kit skewers, leaving small gaps. If cooking both, keep mushroom skewers and their tools separate from raw beef.',
        },
        {
          title: 'Grill over mature two-zone coals and check doneness',
          sensoryGuide: 'fire',
          instruction:
            'Grill over direct heat, turning every 2 minutes. Brush with clean basting oil near the end. Take the beef off the heat only after the center of the thickest piece reaches at least 145 F (63 C) on a food thermometer; rest at least 3 minutes. Cook separate mushroom skewers until browned and tender. If serving the included Black Shito, note that it contains fish and crustacean shellfish (shrimp); check all kit labels.',
          timerMinutes: 8,
          timerLabel: 'Sear chichinga wave',
        },
      ],
    },
  },
  'VD-032': {
    recommendedProductIds: ['KIT-BANKU', 'GEAR-FIREKIT', 'GEAR-ASANKA'],
    kitMode: {
      kitProductId: 'KIT-BANKU',
      kitName: 'Banku & Coastal Grill Kit',
      expressMinutes: 35,
      includedInBox: [
        'Coastal Ginger, Aniseed & Kpakpo Fish Marinade Paste',
        'House-Blended Banku Mix & Black Shito',
      ],
      freshItemsNeeded: ['4 whole gutted tilapia', 'Fresh lime, tomato, red onion'],
      expressSteps: [
        {
          title: 'Score fish and pack Va Dunu Coastal Marinade',
          instruction:
            'Pat whole tilapia bone-dry, cut 3 deep diagonal scores per side, and press Va Dunu Coastal Marinade Paste cleanly into every slash.',
        },
        {
          title: 'Lock in oiled fish baskets and grill 14 minutes',
          instruction:
            'Sear over glowing mature coals 7 minutes per side until blistered skin releases cleanly and thickest flesh near the backbone hits 145 F (63 C). If serving the included Black Shito, note that it contains fish and crustacean shellfish (shrimp); check the label.',
          timerMinutes: 14,
          timerLabel: 'Char whole tilapia',
        },
      ],
    },
  },
  'VD-029': {
    recommendedProductIds: ['KIT-CHICHINGA', 'GEAR-BANKUTA'],
    kitMode: {
      kitProductId: 'KIT-CHICHINGA',
      kitName: 'Chichinga Live-Fire & Kelewele Kit',
      expressMinutes: 18,
      includedInBox: ['Va Dunu Fresh Ginger & Hwentia Kelewele Spice Pouch'],
      freshItemsNeeded: ['4 firm yellow speckled plantains', 'Frying oil', 'Roasted peanuts'],
      expressSteps: [
        {
          title: 'Cube speckled plantains and toss with Spice Pouch',
          sensoryGuide: 'plantain',
          instruction:
            'Cut peeled ripe plantains into 3/4-inch chunks and coat evenly with the Va Dunu Kelewele Spice Pouch while oil heats to 350 F (177 C).',
        },
        {
          title: 'Fry 4 minutes and drain crisp on wire rack',
          instruction:
            'Fry in uncrowded single-layer batches 4 minutes to deep mahogany edges; drain uncovered on a wire rack and serve hot with peanuts.',
          timerMinutes: 4,
          timerLabel: 'Fry kelewele batch',
        },
      ],
    },
  },
  'VD-025': {
    recommendedProductIds: ['KIT-SOUPS', 'PANTRY-SPICEVAULT', 'GEAR-ASANKA'],
    kitMode: {
      kitProductId: 'KIT-SOUPS',
      kitName: 'Palm-Nut & Groundnut Sunday Soup Kit',
      expressMinutes: 65,
      includedInBox: [
        'Strained Ghanaian Palm Fruit Cream Concentrate (800 g)',
        'Whole Prekese pods + Dried Shrimp Sachet',
        'Quick Fufu Flour & Jasmine Omo Tuo pack',
      ],
      freshItemsNeeded: ['2 lb goat or chicken', 'Smoked fish', '3 tomatoes, 1 onion'],
      expressSteps: [
        {
          title: 'Steam meat with aromatics and kit Prekese pod',
          instruction:
            'Steam seasoned goat or chicken with bruised kit Prekese pod 20 minutes until fragrant.',
          timerMinutes: 20,
          timerLabel: 'Steam protein with prekese',
        },
        {
          title: 'Emulsify kit Palm Cream and simmer 35 minutes',
          instruction:
            'Whisk Va Dunu strained Palm Fruit Cream with 4 cups hot water, add blended tomatoes and kit dried shrimp sachet (contains crustacean shellfish; check kit labels), and simmer uncovered until ruby oil beads along the rim. Tuck smoked fish in for final 15 minutes. Before serving, verify the thickest piece reaches at least 165 F (74 C) for chicken or at least 145 F (63 C) plus 3 minutes rest for goat (braising rises higher for tenderness).',
          timerMinutes: 35,
          timerLabel: 'Simmer palm-nut soup',
        },
      ],
    },
  },
  'VD-024': {
    recommendedProductIds: ['KIT-SOUPS', 'GEAR-ASANKA'],
    kitMode: {
      kitProductId: 'KIT-SOUPS',
      kitName: 'Palm-Nut & Groundnut Sunday Soup Kit',
      expressMinutes: 55,
      includedInBox: [
        '350 g 100% Roasted Unsweetened Groundnut Paste',
        'Jasmine Omo Tuo pack',
      ],
      freshItemsNeeded: ['2.5 lb bone-in chicken', '4 tomatoes, 1 onion, ginger'],
      expressSteps: [
        {
          title: 'Pre-simmer Va Dunu Groundnut Paste 12 minutes',
          instruction:
            'Whisk roasted groundnut paste with 1.5 cups hot water and simmer until glossy peanut oil rises.',
          timerMinutes: 12,
          timerLabel: 'Break groundnut oil',
        },
        {
          title: 'Combine with steamed chicken broth and simmer 35 minutes',
          instruction:
            'Unite with steamed spiced chicken and strained tomato puree; simmer uncovered until rich amber oil crowns the pot. Before serving, check that the thickest piece of chicken reaches at least 165 F (74 C) on a food thermometer, away from the bone.',
          timerMinutes: 35,
          timerLabel: 'Finish groundnut soup',
        },
      ],
    },
  },
  'VD-035': {
    recommendedProductIds: ['PANTRY-SOBOLO', 'KIT-CHICHINGA'],
    kitMode: {
      kitProductId: 'PANTRY-SOBOLO',
      kitName: 'Ruby Sobolo Botanical Concentrate',
      expressMinutes: 3,
      includedInBox: ['750 ml Ruby Sobolo Botanical Concentrate (off-heat steeped with ginger, pineapple & hwentia)'],
      freshItemsNeeded: ['750 ml cold still or sparkling water', 'Fresh lime & ice'],
      expressSteps: [
        {
          title: 'Pour 1:1 cold dilution over separate ice',
          sensoryGuide: 'sobolo',
          instruction:
            'Combine equal parts chilled Va Dunu Ruby Sobolo Concentrate and cold filtered or sparkling water. Brighten with fresh lime juice and pour over clear ice.',
        },
      ],
    },
  },
  'VD-036': {
    recommendedProductIds: ['PANTRY-SOBOLO'],
    kitMode: {
      kitProductId: 'PANTRY-SOBOLO',
      kitName: 'Ruby Sobolo Botanical Concentrate',
      expressMinutes: 5,
      includedInBox: ['750 ml Ruby Sobolo Botanical Concentrate'],
      freshItemsNeeded: ['Blanco tequila, fresh lime juice, orange liqueur, lime salt'],
      expressSteps: [
        {
          title: 'Batch tequila, Sobolo Concentrate, lime, and cold water',
          instruction:
            'Stir 3 cups blanco tequila, 1.5 cups Va Dunu Sobolo Concentrate, 1.5 cups lime juice, 3/4 cup orange liqueur, and 1 cup cold water. Chill and pour 4 oz over fresh ice with a half-rim of lime salt.',
        },
      ],
    },
  },
  'VD-001': { recommendedProductIds: ['PANTRY-SHITO', 'GEAR-DUTCHOVEN'] },
  'VD-003': { recommendedProductIds: ['PANTRY-STEW', 'GEAR-DUTCHOVEN'] },
  'VD-004': { recommendedProductIds: ['GEAR-ASANKA', 'KIT-BANKU'] },
  'VD-016': { recommendedProductIds: ['GEAR-BANKUTA', 'PANTRY-ZOMI'] },
  'VD-026': { recommendedProductIds: ['PANTRY-ZOMI', 'GEAR-BANKUTA'] },
  'VD-027': { recommendedProductIds: ['PANTRY-ZOMI', 'PANTRY-SPICEVAULT'] },
  'VD-033': { recommendedProductIds: ['GEAR-FIREKIT', 'PANTRY-SPICEVAULT'] },
  'VD-044': { recommendedProductIds: ['PANTRY-STEW', 'GEAR-DUTCHOVEN', 'PANTRY-SPICEVAULT'] },
  'VD-049': { recommendedProductIds: ['PANTRY-ZOMI', 'GEAR-ASANKA'] },
  'VD-050': { recommendedProductIds: ['KIT-SOUPS', 'GEAR-BANKUTA'] },
  'VD-055': { recommendedProductIds: ['KIT-SOUPS', 'PANTRY-ZOMI'] },
};

const RAW_RECIPES: Recipe[] = [
  ...CORE_RECIPES,
  ...STAPLES_RECIPES,
  ...SOUPS_STEWS_RECIPES,
  ...FIRE_STREET_DRINKS_RECIPES,
  ...REGIONAL_DISCOVERY_RECIPES,
];

function sanitizeRecipeCopy(recipe: Recipe): Recipe {
  const clean = stripInternalRecipeIds;
  return {
    ...recipe,
    descriptor: clean(recipe.descriptor),
    promise: clean(recipe.promise),
    identityNote: clean(recipe.identityNote),
    holdingAndStorage: clean(recipe.holdingAndStorage),
    checkpoints: (recipe.checkpoints || []).map(clean),
    ingredients: recipe.ingredients.map((ing) => ({
      ...ing,
      name: clean(ing.name),
      prep: ing.prep ? clean(ing.prep) : ing.prep,
    })),
    method: recipe.method.map((step) => ({
      ...step,
      title: clean(step.title),
      instruction: clean(step.instruction),
      checkpoint: step.checkpoint ? clean(step.checkpoint) : step.checkpoint,
    })),
    failureModes: (recipe.failureModes || []).map((fm) => ({
      ...fm,
      failure: clean(fm.failure),
      cause: clean(fm.cause),
      countermeasure: clean(fm.countermeasure),
    })),
    research: {
      ...recipe.research,
      agreement: clean(recipe.research.agreement),
      variations: clean(recipe.research.variations),
      vaDunuChoice: clean(recipe.research.vaDunuChoice),
    },
    kitMode: recipe.kitMode
      ? {
          ...recipe.kitMode,
          includedInBox: recipe.kitMode.includedInBox.map(clean),
          freshItemsNeeded: recipe.kitMode.freshItemsNeeded.map(clean),
          expressSteps: recipe.kitMode.expressSteps.map((step) => ({
            ...step,
            title: clean(step.title),
            instruction: clean(step.instruction),
            checkpoint: step.checkpoint ? clean(step.checkpoint) : step.checkpoint,
          })),
        }
      : undefined,
  };
}

const recipeDefinitions = RAW_RECIPES.map((recipe) => {
  const enrichment = KIT_EXPRESS_OVERRIDES[recipe.id];
  const merged = enrichment
    ? {
        ...recipe,
        kitMode: enrichment.kitMode,
        recommendedProductIds: enrichment.recommendedProductIds,
      }
    : recipe;
  return sanitizeRecipeCopy(merged);
});

const portionedDefinitions = new Map(
  recipeDefinitions
    .filter((recipe) => recipe.ingredients.some((item) => item.portionKey))
    .map((recipe) => [recipe.id, recipe])
);

/** Resolve only authored ingredient references. Times, temperatures and cut sizes stay literal. */
export function recipeForTable(base: Recipe, guests: number, units: 'us' | 'metric'): Recipe {
  const recipe = portionedDefinitions.get(base.id);
  if (!recipe) return base;
  const ingredients = new Map(recipe.ingredients.map((item) => [item.portionKey, item]));
  function format(text: string, servings = base.baseServings) {
    return stripInternalRecipeIds(
      text.replace(/\{\{(\w+)(?::([\d.]+))?\}\}/g, (_, key: string, share: string | undefined) => {
        const item = ingredients.get(key);
        if (!item) throw new Error(`Unknown ingredient portion ${key} in ${base.id}`);
        const amount = units === 'us' ? item.usAmount : item.metricAmount;
        const unit = units === 'us' ? item.usUnit : item.metricUnit;
        return formatScaledAmount(amount, unit, (guests / servings) * Number(share ?? 1));
      })
    );
  }
  const kit = recipe.kitMode;
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((item) => (item.prep ? { ...item, prep: format(item.prep) } : item)),
    method: recipe.method.map((step) => ({ ...step, instruction: format(step.instruction) })),
    kitMode: kit && {
      ...kit,
      freshItemsNeeded: kit.freshItemsNeeded.map((text) => format(text, kit.portionServings)),
      expressSteps: kit.expressSteps.map((step) => ({
        ...step,
        instruction: format(step.instruction, kit.portionServings),
      })),
    },
  };
}

// Keep the authored record for review, but do not expose its unvalidated home method
// through catalog, launchers, search, timers, grocery lists or direct recipe/cook links.
const RECIPES_HELD_FOR_REVIEW = new Set(['VD-039']);

export const ALL_RECIPES = recipeDefinitions
  .filter((recipe) => !RECIPES_HELD_FOR_REVIEW.has(recipe.id))
  .map((recipe) => {
    const published = recipeForTable(recipe, recipe.baseServings, 'us');
    return { ...published, pairings: published.pairings?.filter((id) => !RECIPES_HELD_FOR_REVIEW.has(id)) };
  });

export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(
  ALL_RECIPES.map((recipe) => [recipe.id, recipe])
);

export const FEATURED_SPREAD_IDS = {
  lead: 'VD-009',
  sideStack: ['VD-010', 'VD-032', 'VD-026'],
  galleryRow: ['VD-012', 'VD-025', 'VD-031', 'VD-029', 'VD-027', 'VD-035'],
};
