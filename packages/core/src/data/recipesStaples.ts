import type { Recipe } from '../types/cookbook';

const COOKED_RICE_STORAGE =
  'Serve fresh, or hold hot at 140 F (60 C) or above until serving. Divide leftovers into shallow containers and refrigerate promptly, ideally within 1 hour. Use within 24 hours or freeze once chilled. Reheat only once to 165 F (74 C) throughout.';

export const STAPLES_RECIPES: Recipe[] = [
  {
    id: 'VD-010',
    slug: 'waakye',
    title: 'Waakye',
    localName: 'Waakye',
    pronunciation: 'WAH-cheh',
    language: 'Hausa / Northern',
    descriptor: 'Deep burgundy sorghum-leaf rice and black-eyed peas with Ghana’s complete modular serving table.',
    family: 'Ghana Canon',
    part: 'Rice & Beans',
    region: 'northern-savannah',
    regionLabel: 'Northern Roots & National Icon',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-waakye.jpg',
    baseServings: 8,
    yieldText: '8 generous plates',
    activeMinutes: 25,
    totalMinutes: 85,
    heat: 'None',
    makeAhead: 'Best fresh. If making ahead, chill promptly and use within 24 hours',
    allergens: 'None in base (check accompaniments)',
    promise:
      'Fluffy, nutty, deeply maroon-tinted grains of rice interlaced with tender intact black-eyed peas, carrying an earthy dried-leaf perfume built to anchor shito, stew, gari, plantain, and salad.',
    identityNote:
      'Born from Northern Hausa rice-and-bean traditions (shinkafa da wake) and adopted across every Ghanaian city morning and afternoon. True waakye is an entire serving architecture: shito, tomato stew, talia (spaghetti), gari, fried plantain, boiled egg, and avocado.',
    ingredients: [
      {
        name: 'Dried black-eyed peas',
        usAmount: 1.5,
        usUnit: 'cups',
        metricAmount: 270,
        metricUnit: 'g',
        prep: 'sorted, rinsed, soaked 2 hours (or refrigerated overnight)',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I014',
      },
      {
        name: 'Jasmine or parboiled long-grain rice',
        usAmount: 3,
        usUnit: 'cups',
        metricAmount: 600,
        metricUnit: 'g',
        prep: 'rinsed until clear',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I021',
      },
      {
        name: 'Dried waakye leaves (crimson Sorghum bicolor leaf sheaths)',
        usAmount: 8,
        usUnit: 'leaves',
        metricAmount: 20,
        metricUnit: 'g',
        prep: 'rinsed and tied in a loose bundle',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I029',
        substitution: {
          preferred: 'Dried Ghanaian waakye (crimson Sorghum bicolor) leaf sheaths',
          acceptable: 'Cook black-eyed peas with 1/4 tsp baking soda for tenderness only, then tint water lightly with red kidney-bean cooking liquid (do not combine hibiscus with baking soda, which turns slate-blue)',
          emergency: 'Omit leaves and use 1/4 tsp baking soda to soften beans (classic flavor without burgundy tint)',
          impact: 'Sorghum leaf sheaths contain pH-stable 3-deoxyanthocyanidin pigments that stay burgundy in alkaline water; hibiscus anthocyanins shift blue-gray with baking soda.',
        },
      },
      {
        name: 'Baking soda (or tiny pinch of settled kanwe / trona water)',
        usAmount: 0.75,
        usUnit: 'tsp',
        metricAmount: 4,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I028',
      },
      {
        portionKey: 'water',
        name: 'Filtered water',
        usAmount: 7,
        usUnit: 'cups',
        metricAmount: 1650,
        metricUnit: 'ml',
        prep: 'divided for boiling beans and steaming rice',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 12,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Neutral or coconut oil',
        usAmount: 1,
        usUnit: 'tbsp',
        metricAmount: 15,
        metricUnit: 'ml',
        prep: 'optional finish to keep grains gleaming and loose',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Infuse the sorghum leaves and simmer beans',
        instruction:
          'Place soaked black-eyed peas, tied waakye leaves, baking soda, and {{water:0.5714}} water in a heavy pot. Bring to a boil, then simmer gently covered 30 to 40 minutes.',
        checkpoint:
          'Liquid turns deep ruby-mahogany and beans press easily between thumb and finger while holding their skins intact.',
        timerMinutes: 35,
        timerLabel: 'Simmer black-eyed peas with leaves',
      },
      {
        title: 'Add washed rice and salt',
        instruction:
          'Keep leaves tucked at the side or remove half if color is already deep maroon. Add rinsed rice, salt, and enough hot water (about {{water:0.4286}}) so liquid sits 1/2 inch above the rice-and-bean level.',
      },
      {
        title: 'Steam low and slow until fluffy',
        instruction:
          'Bring to a gentle boil uncovered until surface liquid drops to grain level. Reduce heat to the lowest setting, lay parchment under the tight lid, and steam 20 to 25 minutes.',
        checkpoint: 'Grains are separate, deeply tinted maroon, and tender with zero wet pooling.',
        timerMinutes: 22,
        timerLabel: 'Steam waakye covered',
      },
      {
        title: 'Rest, fluff, and set the Waakye table',
        instruction:
          'Discard leaves, drizzle optional oil, and rest 10 minutes before fluffing with a fork. Serve over clean banana leaves alongside Black Shito (VD-001), Tomato Stew (VD-003), toasted gari, boiled eggs, fried ripe plantains, and sliced avocado.',
        timerMinutes: 10,
        timerLabel: 'Rest waakye',
      },
    ],
    checkpoints: [
      'Deep burgundy-brown color distributed cleanly across rice and beans.',
      'Beans are creamy and whole rather than split into mush.',
      'No bitter soapy baking-soda aftertaste.',
    ],
    holdingAndStorage: COOKED_RICE_STORAGE,
    failureModes: [
      {
        failure: 'Pale gray color',
        cause: 'Too few waakye leaves or skipped alkaline pinch',
        countermeasure: 'Steep 6 to 8 leaves with 1/2 to 3/4 tsp baking soda; alkaline pH unlocks deep burgundy pigment.',
      },
      {
        failure: 'Soapy alkaline taste',
        cause: 'Excess baking soda or kanwe',
        countermeasure: 'Never exceed 1 tsp per 4.5 cups combined rice and beans.',
      },
    ],
    pairings: ['VD-001', 'VD-003', 'VD-029', 'VD-035'],
    research: {
      agreement:
        'Boiling black-eyed peas with sorghum leaf sheaths and a light alkaline tenderizer before steaming rice directly in the burgundy infusion defines Ghanaian waakye.',
      variations:
        'Home ratios span 1:1 (bean-forward) to 2:1 (rice-forward); some cooks finish with coconut oil or serve with braised cowhide (wele) and talia.',
      vaDunuChoice:
        '2:1 rice-to-bean ratio for structured hosting plates that pair gracefully with stew, shito, and protein without overpowering them.',
      sources: ['Ginger & Sea Salt', 'Eat Well Abi', 'Dash of Jazz', 'Discover Food (2025): Sorghum bicolor 3-Deoxyanthocyanidins'],
    },
  },
  {
    id: 'VD-011',
    slug: 'angwa-mo',
    title: 'Angwa Mo (Ghanaian Oil Rice)',
    localName: 'Angwa Mo',
    pronunciation: 'ahng-GWAH moh',
    language: 'Twi (Akan)',
    descriptor: 'Fragrant onion-infused oil rice served with fried egg, sardines or corned beef, and fresh pepper.',
    family: 'Va Dunu Standard',
    part: 'Rice & Beans',
    region: 'forest-akan',
    regionLabel: 'Ashanti & Everyday Ghana',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-party-jollof.jpg',
    baseServings: 4,
    yieldText: '4 hearty weeknight bowls',
    activeMinutes: 15,
    totalMinutes: 40,
    heat: 'Mild',
    makeAhead: 'Best fresh off the stove',
    allergens: 'Eggs; fish (optional cured tilapia/sardines); fish and crustacean shellfish if served with Black Shito.',
    promise:
      'Silky, gleaming jasmine rice perfumed by caramelized fried onions and a whisper of salted cured fish, delivering maximum weeknight comfort with almost zero friction.',
    identityNote:
      'Known affectionately as braised rice or bachelor’s comfort feast across Ghana. The secret is frying sliced onions deep golden in the cooking oil before water ever hits the pot.',
    ingredients: [
      {
        name: 'Jasmine long-grain rice',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 400,
        metricUnit: 'g',
        prep: 'rinsed twice and drained',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Neutral oil or coconut oil',
        usAmount: 0.33,
        usUnit: 'cup',
        metricAmount: 80,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Yellow or red onion',
        usAmount: 1,
        usUnit: 'large',
        metricAmount: 200,
        metricUnit: 'g',
        prep: 'thinly sliced',
        marketSection: 'Produce',
      },
      {
        name: 'Salted cured tilapia (koobi) or momoni',
        usAmount: 1,
        usUnit: 'small piece',
        metricAmount: 25,
        metricUnit: 'g',
        prep: 'rinsed, optional umami depth',
        optional: true,
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I027',
      },
      {
        name: 'Hot water',
        usAmount: 3.25,
        usUnit: 'cups',
        metricAmount: 770,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 1.25,
        usUnit: 'tsp',
        metricAmount: 7,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Large eggs (for frying to order)',
        usAmount: 4,
        usUnit: 'eggs',
        metricAmount: 200,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Ripe avocado, sliced (for serving)',
        usAmount: 1,
        usUnit: 'medium',
        metricAmount: 170,
        metricUnit: 'g',
        optional: true,
        marketSection: 'Produce',
      },
      {
        name: 'Black Shito (VD-001) or Green Kpakpo Shito (VD-004)',
        usAmount: 0.25,
        usUnit: 'cup',
        metricAmount: 60,
        metricUnit: 'ml',
        optional: true,
        marketSection: 'African & International Grocer',
        dependencyRecipeId: 'VD-001',
      },
    ],
    method: [
      {
        title: 'Fry onions to deep golden sweetness',
        instruction:
          'Warm oil in a heavy saucepan over medium heat. Add sliced onions (and optional rinsed koobi piece) and fry 8 to 10 minutes until edges turn deeply amber and fragrant. Scoop half the crisp onions out for garnish.',
        timerMinutes: 9,
        timerLabel: 'Caramelize angwa mo onions',
      },
      {
        title: 'Toast rice lightly in onion oil',
        instruction:
          'Add drained jasmine rice to the fragrant pot and stir gently 2 minutes until grains glisten translucent.',
      },
      {
        title: 'Simmer and steam',
        instruction:
          'Pour in hot water and salt; bring to a boil, reduce immediately to low, cover tightly, and cook 18 minutes until water absorbs completely. Rest 5 minutes off heat.',
        checkpoint: 'Glossy, distinct fragrant grains with toasted onion sweetness throughout.',
        timerMinutes: 18,
        timerLabel: 'Steam oil rice',
      },
      {
        title: 'Crown with fried eggs and shito',
        instruction:
          'Fry crisp-edged eggs in a skillet until whites and yolks are cooked firm (160 F / 71 C; cook fully firm for young children, pregnant guests, older adults, or immunocompromised diners). Mound warm angwa mo into bowls topped with reserved fried onions, fried eggs, optional sardines or corned beef, sliced avocado, and Black Shito (VD-001) or Green Kpakpo Shito (VD-004).',
      },
    ],
    checkpoints: [
      'Onions smell sweet and deeply toasted, never raw or acrid.',
      'Rice is glossy rather than oil-logged.',
    ],
    holdingAndStorage: COOKED_RICE_STORAGE,
    failureModes: [
      {
        failure: 'Bland white rice taste',
        cause: 'Onions only sweated pale instead of fried amber',
        countermeasure: 'Give onions a full 8 to 10 minutes until golden edges perfume the entire oil.',
      },
    ],
    pairings: ['VD-001', 'VD-004', 'VD-043'],
    research: {
      agreement:
        'Caramelizing onions in generous oil before cooking jasmine rice creates Angwa Mo’s beloved aroma.',
      variations:
        'Coastal cooks fry cured salted fish (momoni/koobi) into the oil; weeknight plates pair with corned beef, sardines, fried egg, and ground fresh pepper.',
      vaDunuChoice:
        'Crisps half the onions for textural garnish while keeping oil balanced so grains gleam without greasiness.',
      sources: ['Va Dunu Culinary Standards', 'Ghanaian Home Cooking Canon'],
    },
  },
  {
    id: 'VD-012',
    slug: 'red-red',
    title: 'Red Red (Gob3)',
    localName: 'Yoo Ke Gari / Gob3',
    pronunciation: 'YAW keh GAH-ree / GOH-beh',
    language: 'Ga',
    descriptor: 'Creamy black-eyed pea stew rich with zomi red palm oil, served beside caramelized ripe plantains and toasted gari.',
    family: 'Ghana Canon',
    part: 'Rice & Beans',
    region: 'coastal-ga',
    regionLabel: 'Coastal Ga & National Beloved Staple',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-red-red.jpg',
    baseServings: 6,
    yieldText: '6 generous plates',
    activeMinutes: 30,
    totalMinutes: 90,
    heat: 'Medium',
    makeAhead: 'Bean stew improves overnight; fry plantains near service',
    allergens: 'Fish if using smoked mackerel; crustacean shellfish if using dried shrimp. Check packaged seasoning labels.',
    promise:
      'Velvety, deeply savory black-eyed peas glazed in sunset-red zomi palm oil against crisp caramelized sweet fried plantains and nutty toasted gari.',
    identityNote:
      'Named for the double red of unrefined palm oil in the stew and deep amber fried ripe plantain beside it. Known across Accra street spots as Gob3 (gari and beans) and Yoo Ke Gari in Ga. For a plant-based version, leave out both the smoked fish and dried shrimp; check any packaged seasoning.',
    ingredients: [
      {
        name: 'Dried black-eyed peas',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 360,
        metricUnit: 'g',
        prep: 'sorted, rinsed, soaked 4 hours (or refrigerated overnight)',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I014',
      },
      {
        name: 'Unrefined red palm oil (preferably spiced zomi)',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 120,
        metricUnit: 'ml',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I001',
        substitution: {
          preferred: 'Ghanaian spiced zomi red palm oil',
          acceptable: 'Unrefined plain West African red palm oil',
          emergency: 'Neutral oil tinted with 1 tsp annatto + 1/2 tsp smoked paprika (loses defining palm flavor)',
          impact: 'Red palm oil is defining here; keep it whenever possible.',
        },
      },
      {
        name: 'Yellow onions',
        usAmount: 2,
        usUnit: 'medium',
        metricAmount: 340,
        metricUnit: 'g',
        prep: 'dice half for frying and blend half with the tomatoes',
        marketSection: 'Produce',
      },
      {
        name: 'Plum tomatoes (or 1 can 14.5 oz whole tomatoes)',
        usAmount: 4,
        usUnit: 'medium',
        metricAmount: 420,
        metricUnit: 'g',
        prep: 'blended smooth with 1 onion, ginger, garlic, and pepper',
        marketSection: 'Produce',
      },
      {
        name: 'Fresh ginger',
        usAmount: 1.5,
        usUnit: 'inch piece',
        metricAmount: 35,
        metricUnit: 'g',
        marketSection: 'Produce',
        pantryId: 'VD-I009',
      },
      {
        name: 'Garlic cloves',
        usAmount: 4,
        usUnit: 'cloves',
        metricAmount: 18,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Scotch bonnet pepper',
        usAmount: 1,
        usUnit: 'pepper',
        metricAmount: 14,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Flaked smoked mackerel',
        usAmount: 0.75,
        usUnit: 'cup',
        metricAmount: 110,
        metricUnit: 'g',
        prep: 'or 3 tbsp (25 g) ground dried shrimp; omit both for plant-based Red Red',
        optional: true,
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I003',
      },
      {
        name: 'Ripe sweet plantains (for frying alongside)',
        usAmount: 4,
        usUnit: 'large',
        metricAmount: 950,
        metricUnit: 'g',
        prep: 'sliced diagonally 1/2-inch thick',
        marketSection: 'Produce',
        pantryId: 'VD-I010',
      },
      {
        name: 'Gari (roasted cassava granules) for serving',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 150,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I017',
      },
      {
        name: 'Fine salt',
        usAmount: 1.75,
        usUnit: 'tsp',
        metricAmount: 10,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Simmer black-eyed peas until creamy-tender',
        instruction:
          'Cover soaked black-eyed peas with fresh water by 2 inches. Simmer 40 to 50 minutes (or pressure cook 12 minutes with natural release) until tender and creamy; save the cooking broth for adjusting the stew.',
        checkpoint: 'Beans crush effortlessly between fingers with thick starchy broth.',
        timerMinutes: 45,
        timerLabel: 'Simmer black-eyed peas',
      },
      {
        title: 'Warm palm oil gently and fry onions',
        instruction:
          'Heat red palm oil over medium-low heat until fragrant and fluid without smoking. Fry diced onion 8 minutes until sweet and translucent.',
        timerMinutes: 8,
        timerLabel: 'Sweat onions in zomi',
      },
      {
        title: 'Reduce tomato-ginger base',
        sensoryGuide: 'tomato',
        instruction:
          'Pour in tomatoes blended with the remaining onion, ginger, garlic, and Scotch bonnet. Simmer uncovered 20 to 25 minutes until thickened and sunset-orange oil rises to the edges.',
        timerMinutes: 22,
        timerLabel: 'Reduce palm-tomato stew',
      },
      {
        title: 'Fold in beans and smoked fish',
        instruction:
          'Fold in cooked black-eyed peas, enough reserved bean broth to loosen the stew, salt, and optional flaked smoked mackerel. Simmer 12 minutes, mashing a few spoonfuls against the pot wall for lush body.',
        timerMinutes: 12,
        timerLabel: 'Marry beans and stew',
      },
      {
        title: 'Fry ripe plantains and plate with gari',
        sensoryGuide: 'plantain',
        instruction:
          'Fry salted diagonal ripe plantain slices in neutral oil at 350 F until golden-mahogany; drain on a wire rack. Serve Red Red hot with fried plantain, a spoon of gari, sliced avocado, and extra zomi drizzle.',
      },
    ],
    checkpoints: [
      'Stew is spoon-coating and velvety rather than watery.',
      'Earthy floral zomi aroma leads cleanly without burnt oil bitterness.',
    ],
    holdingAndStorage:
      'Cool the bean stew in shallow containers and refrigerate within 2 hours (1 hour above 90 F / 32 C). Use within 3 days or freeze promptly. If reheating, loosen with water as needed and heat to 165 F (74 C) throughout.',
    failureModes: [
      {
        failure: 'Bitter, smoky palm oil',
        cause: 'Oil heated past its smoke point (bleached)',
        countermeasure: 'Keep heat strictly medium-low; never let zomi smoke before adding onions.',
      },
    ],
    pairings: ['VD-029', 'VD-001', 'VD-035'],
    research: {
      agreement:
        'Creamy black-eyed peas simmered in red palm oil tomato stew paired with fried ripe plantain and gari.',
      variations:
        'Some cooks omit tomatoes entirely for pure Gob3 (beans + zomi + fried onions + gari); coastal versions enrich with smoked fish or momoni.',
      vaDunuChoice:
        'Balanced tomato-zomi stew keeping optional seafood cleanly separated so vegan guests share the same pot.',
      sources: ['Ginger & Sea Salt', 'Jewish Food Society', 'Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-013',
    slug: 'mpotompoto',
    title: 'Mpotompoto (Yam Pottage)',
    localName: 'Mpotompoto',
    pronunciation: 'mm-paw-tawm-PAW-taw',
    language: 'Twi (Akan)',
    descriptor: 'Velvety Ghanaian white yam pottage enriched with red palm oil, smoked mackerel, and sweet aromatics.',
    family: 'Ghana Canon',
    part: 'Rice & Beans',
    region: 'forest-akan',
    regionLabel: 'Ashanti & Eastern Forest Belt',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-kontomire-ampesi.jpg',
    baseServings: 6,
    yieldText: '6 comforting bowls',
    activeMinutes: 20,
    totalMinutes: 50,
    heat: 'Medium',
    makeAhead: 'Keeps 3 days chilled; loosen with splash of water to reheat',
    allergens: 'Fish, shellfish',
    promise:
      'Tender cubes of Pona white yam suspended in a thick, golden-red starchy porridge brimming with smoked fish, ground shrimp, and bright Scotch bonnet warmth.',
    identityNote:
      'Ghana’s one-pot rainy-day hug, related to Nigerian asaro yet distinct in its clean boiled-vegetable aromatic base and tender partially mashed yam body.',
    ingredients: [
      {
        name: 'African white yam (Pona)',
        usAmount: 2.5,
        usUnit: 'lb',
        metricAmount: 1130,
        metricUnit: 'g',
        prep: 'peeled, cut into 1-inch cubes, rinsed',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I012',
      },
      {
        name: 'Unrefined red palm oil',
        usAmount: 0.33,
        usUnit: 'cup',
        metricAmount: 80,
        metricUnit: 'ml',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I001',
      },
      {
        name: 'Plum tomatoes',
        usAmount: 3,
        usUnit: 'medium',
        metricAmount: 300,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Yellow onion',
        usAmount: 1,
        usUnit: 'large',
        metricAmount: 200,
        metricUnit: 'g',
        prep: 'half whole for boiling, half diced',
        marketSection: 'Produce',
      },
      {
        name: 'Scotch bonnet pepper',
        usAmount: 1,
        usUnit: 'pepper',
        metricAmount: 14,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Smoked mackerel, boned and flaked',
        usAmount: 8,
        usUnit: 'oz',
        metricAmount: 225,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I003',
      },
      {
        name: 'Ground dried shrimp',
        usAmount: 2,
        usUnit: 'tbsp',
        metricAmount: 15,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I002',
      },
      {
        name: 'Fine salt',
        usAmount: 1.5,
        usUnit: 'tsp',
        metricAmount: 9,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        portionKey: 'water',
        name: 'Filtered water (to cover)',
        usAmount: 4,
        usUnit: 'cups',
        metricAmount: 950,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Boil yam with whole tomatoes, onion, and chile',
        instruction:
          'Place yam cubes, whole tomatoes, half onion, Scotch bonnet, and salt in a heavy pot. Add water just to cover (about {{water}}). Simmer 18 minutes until tomatoes soften and yams are half-tender.',
        timerMinutes: 18,
        timerLabel: 'Simmer yam and whole aromatics',
      },
      {
        title: 'Blend and return the aromatics',
        instruction:
          'Lift out softened tomatoes, onion, and chile; blend smooth with a ladle of starchy yam water and pour back into the pot.',
      },
      {
        title: 'Enrich with palm oil, seafood, and partial mash',
        instruction:
          'Stir in red palm oil, diced onion, dried shrimp, and smoked mackerel. Simmer 12 minutes until yams yield cleanly. Mash roughly one-third of the cubes against the pot side so the broth turns lush and creamy while whole yam chunks remain.',
        checkpoint: 'Thick, glossy amber-orange porridge holding distinct tender yam pieces.',
        timerMinutes: 12,
        timerLabel: 'Finish yam pottage',
      },
    ],
    checkpoints: [
      'Balanced contrast of creamy thickened yam starch and intact tender cubes.',
      'Gentle smoky mackerel and palm oil sweetness without greasiness.',
    ],
    holdingAndStorage: 'Refrigerate up to 3 days. Thickens chilled; add 1/4 cup hot water when reheating.',
    failureModes: [
      {
        failure: 'Watery soup instead of pottage',
        cause: 'Excess boiling water or skipping partial mash',
        countermeasure: 'Mash 6 to 8 yam cubes vigorously into the broth and simmer 5 minutes uncovered.',
      },
    ],
    pairings: ['VD-001', 'VD-035'],
    research: {
      agreement:
        'Boiling tomatoes and pepper directly atop white yam cubes before blending back into the starchy pot yields Ghana’s signature mpotompoto.',
      variations:
        'Some households use cocoyam (mankani) or finish with chopped kontomire greens.',
      vaDunuChoice:
        'Pona white yam with smoked mackerel and controlled palm oil for velvety comfort.',
      sources: ['Ghanaian Culinary Canon', 'Peace Corps Ghana Nutritional Handbook'],
    },
  },
  {
    id: 'VD-014',
    slug: 'gari-foto',
    title: 'Gari Foto',
    localName: 'Gari Foto',
    pronunciation: 'GAH-ree FAW-taw',
    language: 'Ga',
    descriptor: 'Fluffy, moistened roasted cassava gari tossed through rich Ghanaian tomato stew with scrambled egg and sardines.',
    family: 'Ghana Canon',
    part: 'Rice & Beans',
    region: 'coastal-ga',
    regionLabel: 'Coastal Ga & Volta Everyday Classic',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-red-red.jpg',
    baseServings: 4,
    yieldText: '4 quick bowls',
    activeMinutes: 15,
    totalMinutes: 20,
    heat: 'Medium',
    makeAhead: 'Best mixed fresh right before serving so gari stays fluffy',
    allergens: 'Eggs; optional fish (sardines/tuna); fish and crustacean shellfish if served with Black Shito.',
    promise:
      'Light, savory, couscous-like grains of tangy roasted cassava glazed in concentrated tomato stew with crisp raw onion and tender eggs in under twenty minutes.',
    identityNote:
      'A beloved Ghanaian household and boarding-school classic proving how fast Va Dunu’s modular VD-003 Tomato Stew Base puts a memorable meal on the table.',
    ingredients: [
      {
        name: 'Fine or medium white/yellow gari',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 300,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I017',
      },
      {
        portionKey: 'water',
        name: 'Cold water (for hydrating gari)',
        usAmount: 0.75,
        usUnit: 'cup',
        metricAmount: 180,
        metricUnit: 'ml',
        prep: 'sprinkled gradually, not poured all at once',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'VD-003 Ghana Tomato Stew Base',
        usAmount: 1.5,
        usUnit: 'cups',
        metricAmount: 360,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-003',
      },
      {
        name: 'Eggs, lightly beaten',
        usAmount: 3,
        usUnit: 'large',
        metricAmount: 150,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Canned sardines in oil or flaked tuna',
        usAmount: 1,
        usUnit: 'tin (4.4 oz)',
        metricAmount: 125,
        metricUnit: 'g',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Red onion and ripe tomato, finely diced',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 85,
        metricUnit: 'g',
        prep: 'fresh garnish',
        marketSection: 'Produce',
      },
      {
        name: 'Fine salt',
        usAmount: 0.5,
        usUnit: 'tsp',
        metricAmount: 3,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Moisten gari lightly without soaking',
        instruction:
          'Place gari in a wide bowl with salt. Sprinkle cold water {{water:0.1667}} at a time (up to {{water}} total) while fluffing with fingertips until every granule swells softly like damp sand. Rest 5 minutes.',
        checkpoint: 'Fluffy, separate damp grains that never clump into heavy dough.',
        timerMinutes: 5,
        timerLabel: 'Hydrate gari grains',
      },
      {
        title: 'Warm stew and fold in eggs',
        instruction:
          'Heat VD-003 Tomato Stew Base in a wide skillet over medium heat. Pour in beaten eggs, let set 30 seconds, and fold gently until cooked to 160 F (71 C) with soft curds along with optional sardines.',
      },
      {
        title: 'Toss off heat for maximum fluff',
        instruction:
          'Remove skillet from heat and fold hydrated gari into the warm stew until every grain turns warm coral-red. Crown with fresh diced onion, tomato, and Black Shito.',
      },
    ],
    checkpoints: [
      'Light, airy texture with distinct granules.',
      'Tangy cassava balances rich tomato stew.',
    ],
    holdingAndStorage: 'Best eaten immediately; cool leftovers in shallow containers within 2 hours, refrigerate up to 2 days, and reheat to 165 F (74 C).',
    failureModes: [
      {
        failure: 'Soggy gummy mass',
        cause: 'Water poured in excess or gari boiled directly in stew',
        countermeasure: 'Always sprinkle water sparingly and fold gari off direct burner heat.',
      },
    ],
    dependencies: ['VD-003'],
    pairings: ['VD-001', 'VD-029'],
    research: {
      agreement:
        'Lightly hydrating roasted cassava gari before tossing into rich fried tomato stew with eggs or fish.',
      variations:
        'Also beloved alongside fried plantain, corned beef, or crispy fried mackerel.',
      vaDunuChoice:
        'Built directly on modular VD-003 Tomato Stew Base for a 15-minute weeknight meal.',
      sources: ['Peace Corps Ghana Nutritional Handbook', 'Ghanaian Culinary Canon'],
    },
  },
  {
    id: 'VD-015',
    slug: 'banku',
    title: 'Banku',
    localName: 'Banku',
    pronunciation: 'BAHN-koo',
    language: 'Ga',
    descriptor: 'Smooth, springy, gently sour cooked fermented corn and cassava dough built for grilled tilapia and pepper sauces.',
    family: 'Ghana Canon',
    part: 'Starches & Sides',
    region: 'coastal-ga',
    regionLabel: 'Ga-Dangme & Southern Coastal Ghana',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-banku-tilapia.jpg',
    baseServings: 4,
    yieldText: '4 medium molded balls',
    activeMinutes: 25,
    totalMinutes: 30,
    heat: 'None',
    makeAhead: 'Serve hot; hold only at 140 F (60 C) or above, or cool within 2 hours and re-steam to 165 F (74 C)',
    allergens: 'None in scratch Banku (kit mode includes Black Shito with fish and crustacean shellfish, plus whole fish).',
    promise:
      'Glossy, completely lump-free, softly elastic balls with bright lactic corn tang that tear cleanly by hand to scoop green kpakpo shito and smoky grilled fish.',
    identityNote:
      'Rooted in Ga-Dangme and southern coastal cooking, banku’s character comes from commercially fermented 2- to 4-day corn dough softened by fermented cassava dough (agbelima). Driving it steadily against the pot wall with a broad wooden paddle (banku ta) develops its signature silky stretch.',
    ingredients: [
      {
        name: 'Fermented corn dough (refrigerated Ghanaian market tub)',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 450,
        metricUnit: 'g',
        prep: 'commercially fermented; inspect before use and discard on pink/black/fuzzy mold or putrid odor',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I016',
        substitution: {
          preferred: 'Commercially milled 2- to 3-day fermented white corn dough (kept chilled or frozen)',
          acceptable: 'Commercial dehydrated Ghanaian banku mix flour (follow 2:1 water hydration)',
          emergency: '1.5 cups fine white corn flour + 1/2 cup cassava starch + 1 tbsp cider vinegar cooked immediately (never ferment raw flour with dairy warm at home)',
          impact: 'Immediate vinegar-sharpened corn flour mimics tang safely without unmonitored warm fermentation.',
        },
      },
      {
        name: 'Fermented cassava dough (agbelima)',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 225,
        metricUnit: 'g',
        prep: 'commercially processed and refrigerated; discard if moldy or off-smelling',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I011',
      },
      {
        portionKey: 'water',
        name: 'Filtered water',
        usAmount: 3.5,
        usUnit: 'cups',
        metricAmount: 830,
        metricUnit: 'ml',
        prep: '{{water:0.8571}} initial + {{water:0.1429}} hot water for steaming phase',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 6,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Dissolve doughs cold until silky',
        instruction:
          'In a heavy flat-bottomed pot off the heat, work fermented corn dough, cassava dough, salt, and {{water:0.8571}} cold water with a whisk or clean hand until completely smooth with zero lumps. Do not taste the uncooked slurry.',
        checkpoint: 'Pourable pancake-batter slurry free of any grainy pockets.',
      },
      {
        title: 'Stir continuously as starch gelatinizes',
        instruction:
          'Set pot over medium-high heat. Stir steadily with a wide wooden spatula (banku ta), sweeping the bottom nonstop. Within 6 to 8 minutes the slurry thickens rapidly and turns glossy.',
        timerMinutes: 8,
        timerLabel: 'Gelatinize banku slurry',
      },
      {
        title: 'Drive and knead against the pot wall',
        sensoryGuide: 'dough',
        instruction:
          'Reduce heat to medium-low. Press and smear the thickened dough forcefully against the warm pot wall with the flat of the spatula, folding it back toward the center repeatedly for 8 minutes until completely smooth.',
        timerMinutes: 8,
        timerLabel: 'Drive banku smooth',
      },
      {
        title: 'Steam-cook and final fold',
        instruction:
          'Make small wells around the edge, pour in {{water:0.1429}} hot water, cover tightly, and steam 5 minutes on low so raw starch cooks through. Uncover and drive vigorously 3 more minutes until silky, translucent, and pulling cleanly off the pot.',
        checkpoint: 'Tastes fully cooked with zero chalky raw cornmeal flavor; springs gently when pressed.',
        timerMinutes: 5,
        timerLabel: 'Steam banku covered',
      },
      {
        title: 'Mold into smooth rounds',
        instruction:
          'Wet a small ceramic bowl lightly with cool water. Scoop one portion of hot banku in and swirl briskly to form a glossy, tight dome. Serve hot or hold verified at 140 F (60 C) or above.',
      },
    ],
    checkpoints: [
      'Zero white chalky lumps when pinched open.',
      'Softly elastic rather than stiff like cold polenta.',
      'Clean, bright fermented corn aroma.',
    ],
    holdingAndStorage:
      'Serve hot, or keep wrapped banku at 140 F (60 C) or above verified with a thermometer (do not rely on unmonitored passive wrapping past 2 hours). Cool leftovers within 2 hours, refrigerate up to 3 days, and re-steam covered until steaming hot (165 F / 74 C) throughout.',
    failureModes: [
      {
        failure: 'Lumpy texture',
        cause: 'Heat turned too high before slurry dissolved or stirring paused',
        countermeasure: 'Always dissolve completely in cold water first; press lumps flat against the pot wall while steaming.',
      },
      {
        failure: 'Too stiff and heavy',
        cause: 'Cassava dough ratio too low or insufficient steam water',
        countermeasure: 'Add 1/4 cup boiling water, cover 3 minutes, and drive thoroughly until soft and glossy.',
      },
    ],
    pairings: ['VD-032', 'VD-004', 'VD-001', 'VD-026'],
    research: {
      agreement:
        'A 2:1 fermented corn-to-cassava dough ratio dissolved cold, driven continuously, and steam-finished produces silky authentic Ghanaian banku.',
      variations:
        'Ga tables prefer slightly softer banku with more cassava dough; some households use pre-milled dry banku flour for fast diaspora prep.',
      vaDunuChoice:
        'Exact 2:1 dough-to-water checkpoint with mid-cook covered steam phase and safe commercial-dough guidance tailored for flat electric and gas cooktops.',
      sources: ['African Food Network', 'Va Dunu Culinary Standards', 'BCCDC Fermented Foods Guideline'],
    },
  },
  {
    id: 'VD-016',
    slug: 'akple',
    title: 'Akple',
    localName: 'Akple',
    pronunciation: 'ah-KPLEH',
    language: 'Ewe',
    descriptor: 'Smooth, mildly sweet Ewe cornflour and cassava dough staple built to pair with Fetri Detsi okra soup.',
    family: 'Va Dunu Standard',
    part: 'Starches & Sides',
    region: 'volta-ewe',
    regionLabel: 'Volta Region & Ewe Heritage',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-fetri-akple.jpg',
    baseServings: 4,
    yieldText: '4 smooth molded balls',
    activeMinutes: 20,
    totalMinutes: 25,
    heat: 'None',
    makeAhead: 'Serve hot; hold only at 140 F (60 C) or above, or cool within 2 hours and re-steam to 165 F (74 C)',
    allergens: 'None',
    promise:
      'Satin-smooth, clean-tasting ivory corn mounds, milder and more delicate than banku, with just the right cohesive bounce to glide through viscous Ewe Fetri Detsi.',
    identityNote:
      'A cornerstone of the Volta/Ewe family table. Unlike sour Ga banku made purely from fermented dough, classic Ewe akple blends fine unfermented corn flour with a touch of commercially fermented cassava dough (agbelima) stirred directly into simmering water.',
    ingredients: [
      {
        portionKey: 'cornFlour',
        name: 'Fine white corn flour (Ghanaian abolo/akple flour or superfine white cornmeal)',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 260,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
      },
      {
        name: 'Fermented cassava dough (agbelima)',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 100,
        metricUnit: 'g',
        prep: 'commercially processed and refrigerated (or substitute 1/2 cup / 65 g dry cassava/tapioca flour)',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I011',
      },
      {
        portionKey: 'water',
        name: 'Filtered water',
        usAmount: 4.75,
        usUnit: 'cups',
        metricAmount: 1120,
        metricUnit: 'ml',
        prep: '{{water:0.2105}} cold for slurry, {{water:0.7368}} boiling in pot, plus {{water:0.05263}} hot water for steaming',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 0.75,
        usUnit: 'tsp',
        metricAmount: 4,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Bring salted water to a gentle boil and start slurry',
        instruction:
          'Bring {{water:0.7368}} salted water to a boil in a heavy saucepan. Meanwhile whisk cassava dough and {{cornFlour:0.25}} of the corn flour with {{water:0.2105}} cold water into a smooth thin slurry.',
      },
      {
        title: 'Cook the base porridge',
        instruction:
          'Pour slurry into boiling water while whisking continuously. Simmer 5 minutes until glossy and bubbling softly.',
        timerMinutes: 5,
        timerLabel: 'Simmer akple base porridge',
      },
      {
        title: 'Rain in remaining corn flour and drive smooth',
        sensoryGuide: 'dough',
        instruction:
          'Reduce heat to medium-low. Sprinkle remaining {{cornFlour:0.75}} corn flour gradually while folding vigorously with a wooden paddle (akple ta), pressing smoothly against the pot wall so zero dry pockets form.',
      },
      {
        title: 'Steam 6 minutes and finish smooth',
        instruction:
          'Add the remaining {{water:0.05263}} hot water around the rim, cover tightly, and cook on low 6 minutes. Drive firmly 2 to 3 more minutes until satin-smooth, shiny, and cohesive. Mold warm in a damp bowl.',
        checkpoint: 'Mild sweet-corn fragrance, silky surface, zero grittiness.',
        timerMinutes: 6,
        timerLabel: 'Steam akple covered',
      },
    ],
    checkpoints: [
      'Delicate, clean corn sweetness contrasting banku’s sharper sour tang.',
      'Smooth enough to mold tightly without cracking.',
    ],
    holdingAndStorage:
      'Serve hot, or hold wrapped at 140 F (60 C) or above verified with a thermometer. Cool leftovers within 2 hours, refrigerate up to 3 days, and re-steam covered to 165 F (74 C) throughout.',
    failureModes: [
      {
        failure: 'Dry flour pockets inside dough',
        cause: 'Remaining corn flour dumped in all at once',
        countermeasure: 'Rain flour in 1/4-cup increments while sweeping and pressing constantly.',
      },
    ],
    pairings: ['VD-026', 'VD-004', 'VD-032'],
    research: {
      agreement:
        'Ewe akple is distinguished from Ga banku by its use of fine corn flour (often unfermented or lightly soured) and smoother, subtler profile tailored for okra soup.',
      variations:
        'Volta cooks also prepare amokple (using fermented dough) and yakayake (steamed cassava).',
      vaDunuChoice:
        'Two-stage boiling-porridge method ensuring lump-free satin texture even for first-time cooks.',
      sources: ['Ndudu by Fafa', 'African Food Network', 'Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-017',
    slug: 'ampesi',
    title: 'Ampesi (Boiled Yam and Plantain Plate)',
    localName: 'Ampesi',
    pronunciation: 'ahm-PEH-see',
    language: 'Twi (Akan)',
    descriptor: 'Clean, steaming modular platter of tender boiled Pona white yam, sweet ripe plantain, and cocoyam.',
    family: 'Ghana Canon',
    part: 'Starches & Sides',
    region: 'forest-akan',
    regionLabel: 'Forest Belt & National Everyday Table',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-kontomire-ampesi.jpg',
    baseServings: 6,
    yieldText: '6 generous plates',
    activeMinutes: 15,
    totalMinutes: 35,
    heat: 'None',
    makeAhead: 'Best boiled right before serving; holds warm 30 min covered',
    allergens: 'None',
    promise:
      'Fluffy, snow-white wedges of sweet Pona yam alongside buttery golden boiled plantains that act as the purest canvas for kontomire or garden-egg stew.',
    identityNote:
      'Ampesi simply means boiled starchy root or fruit in Twi. Its mastery lies in choosing dense Pona yam, cutting evenly, and pulling each starch at exact fork-tenderness before it turns waterlogged.',
    ingredients: [
      {
        name: 'African white yam (Pona)',
        usAmount: 2,
        usUnit: 'lb',
        metricAmount: 900,
        metricUnit: 'g',
        prep: 'peeled thickly, sliced into 1.5-inch half-moons, soaked in cool water until boiling (refrigerate if soaking over 1 hour)',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I012',
      },
      {
        name: 'Half-ripe yellow plantains (firm)',
        usAmount: 3,
        usUnit: 'medium',
        metricAmount: 680,
        metricUnit: 'g',
        prep: 'peeled and cut into 2-inch logs',
        marketSection: 'Produce',
        pantryId: 'VD-I010',
      },
      {
        name: 'Cocoyam (mankani / Xanthosoma tannia), optional',
        usAmount: 1,
        usUnit: 'lb',
        metricAmount: 450,
        metricUnit: 'g',
        prep: 'peeled and halved',
        optional: true,
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I013',
      },
      {
        name: 'Fine salt',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 12,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Start denser tubers first',
        instruction:
          'Place peeled white yam (and optional cocoyam) in a wide pot with cold water just covering and salt. Bring to a boil, then maintain a gentle rolling simmer 10 minutes. If adding fresh cassava, use only labeled sweet cassava (never bitter cassava or unknown roots), peel thickly, remove the woody core, boil thoroughly until completely soft, and always discard the cooking water.',
        timerMinutes: 10,
        timerLabel: 'Boil yam first',
      },
      {
        title: 'Layer plantains on top',
        instruction:
          'Nestle peeled plantain logs directly atop the simmering yam. Cover and cook 10 to 12 minutes more until a paring knife glides smoothly into both yam and plantain.',
        checkpoint: 'Yam breaks cleanly with a fluffy floury crumb; plantain stays golden and intact.',
        timerMinutes: 11,
        timerLabel: 'Finish yam and plantain together',
      },
      {
        title: 'Drain immediately and steam dry',
        instruction:
          'Drain and discard all boiling water promptly and let sit uncovered in the warm pot 2 minutes so surface moisture flashes off. Serve hot beside Kontomire Stew (VD-027) or Garden-Egg Stew (VD-028).',
      },
    ],
    checkpoints: [
      'Dry, fluffy exterior rather than soggy wet slices.',
      'Sweet plantains intact without splitting apart.',
    ],
    holdingAndStorage: 'Serve hot; cool leftovers within 2 hours, refrigerate up to 3 days, and reheat to 165 F (74 C). Leftover boiled yam crisps wonderfully when pan-fried next morning.',
    failureModes: [
      {
        failure: 'Waterlogged mushy yam',
        cause: 'Left sitting in hot cooking water after tender',
        countermeasure: 'Drain the moment a knife pierces easily and air-steam dry 2 minutes.',
      },
    ],
    pairings: ['VD-027', 'VD-028', 'VD-043'],
    research: {
      agreement:
        'Layered boiling of dense yam followed by ripe or green plantain creates Ghana’s foundational midday plate.',
      variations:
        'Sweet potatoes or known sweet cassava (peeled, cored, boiled completely soft with cooking water discarded) can join the pot depending on harvest season.',
      vaDunuChoice:
        'Staged 10-minute head start for yam so both starches finish perfectly tender at the exact same minute.',
      sources: ['Va Dunu Culinary Standards', 'Ghanaian Culinary Canon', 'FAO Cassava Safety Guidance'],
    },
  },
  {
    id: 'VD-018',
    slug: 'fufu',
    title: 'Fufu (Cassava and Plantain)',
    localName: 'Fufuo',
    pronunciation: 'FOO-foo-oh',
    language: 'Twi (Akan)',
    descriptor: 'Silky, bouncy, cloud-smooth cassava and green plantain swallow built for Light, Groundnut, or Palm-Nut Soup.',
    family: 'Ghana Canon',
    part: 'Starches & Sides',
    region: 'forest-akan',
    regionLabel: 'Ashanti & Southern Forest Belt',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-soups-fufu.jpg',
    baseServings: 4,
    yieldText: '4 generous soup domes',
    activeMinutes: 25,
    totalMinutes: 45,
    heat: 'None',
    makeAhead: 'Best shaped and served immediately in hot soup',
    allergens: 'None',
    promise:
      'Elastic, satiny, subtly sweet-savory pounded cassava and plantain that yields effortlessly under fingertips and carries piping hot Ghanaian soup.',
    identityNote:
      'Traditionally pounded rhythmically in a carved wooden mortar (waduro) with a long pestle (woma). This Va Dunu diaspora method honors the exact 60/40 cassava-to-plantain balance using a heavy food processor/blender + stovetop drive so any home cook can make real fresh-root fufu without a mortar.',
    ingredients: [
      {
        name: 'Sweet cassava root (yuca, sold for direct cooking)',
        usAmount: 1.5,
        usUnit: 'lb',
        metricAmount: 680,
        metricUnit: 'g',
        prep: 'peeled thickly, woody center core removed, cut into 2-inch chunks',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I011',
        substitution: {
          preferred: 'Fresh peeled sweet cassava + green plantain (60/40 ratio)',
          acceptable: 'Commercial Ghanaian plantain/cocoyam fufu flour (for rapid weeknights)',
          emergency: 'Food-grade frozen sweet yuca labeled for boiling, plus fresh green plantain. Follow the package directions.',
          impact: 'Fresh roots deliver unmatched bounce and sweet aroma compared to powdered instant mixes.',
        },
      },
      {
        name: 'Green (unripe) plantains',
        usAmount: 2,
        usUnit: 'large',
        metricAmount: 450,
        metricUnit: 'g',
        prep: 'peeled and cut into 2-inch chunks (use 1 half-ripe for subtle Ashanti sweetness)',
        marketSection: 'Produce',
        pantryId: 'VD-I010',
      },
      {
        portionKey: 'water',
        name: 'Fresh warm drinking water (not cassava cooking water)',
        usAmount: 0.75,
        usUnit: 'cup',
        metricAmount: 180,
        metricUnit: 'ml',
        prep: 'added a splash at a time while pounding/blending',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Boil roots completely tender (unsalted)',
        instruction:
          'Use only peeled sweet cassava sold for direct cooking. Do not use bitter cassava or roots of unknown variety. Boil the sweet cassava and green plantain in plain unsalted water until completely soft, about 20 to 25 minutes, or follow the package directions. Drain and discard the cooking water.',
        timerMinutes: 22,
        timerLabel: 'Boil cassava and plantain',
      },
      {
        title: 'Puree hot in batches with minimal water',
        instruction:
          'While hot, pound the drained cassava and plantain in a mortar or blend in small batches in an appliance rated for hot food. Use only fresh warm drinking water (a splash at a time, up to {{water}} total) to make a thick, stretchy paste. Never use the cassava cooking water.',
      },
      {
        title: 'Drive briefly over low heat for elasticity',
        instruction:
          'Transfer paste into a heavy nonstick saucepan over medium-low heat. Drive and fold continuously with a sturdy wooden spatula 5 to 7 minutes until glossy, cohesive, and elastic enough to pull away cleanly from the pot.',
        checkpoint: 'Smooth, glossy, cloud-soft dough with elastic stretch and zero lumps.',
        timerMinutes: 6,
        timerLabel: 'Drive fufu elastic',
      },
      {
        title: 'Shape in a damp bowl and ladle hot soup around',
        instruction:
          'Wet a small bowl lightly, swirl hot fufu into neat domes, place into deep earthenware bowls, and ladle steaming Light Soup (VD-023), Groundnut Soup (VD-024), or Palm-Nut Soup (VD-025) generously around it.',
      },
    ],
    checkpoints: [
      'Stretches smoothly rather than crumbling.',
      'Completely unsalted and silky.',
    ],
    holdingAndStorage: 'Serve immediately hot; cools firm if left uncovered.',
    failureModes: [
      {
        failure: 'Sticky and too wet',
        cause: 'Excess water added in blender',
        countermeasure: 'Cook 3 to 4 extra minutes uncovered over medium-low heat while folding steadily to evaporate excess water.',
      },
    ],
    pairings: ['VD-023', 'VD-024', 'VD-025', 'VD-042'],
    research: {
      agreement:
        'Cassava supplies elastic stretch while green or slightly turning plantain supplies body and subtle floral sweetness; salt is omitted.',
      variations:
        'Eastern and Ashanti households also pound fufu with boiled white yam or cocoyam depending on season.',
      vaDunuChoice:
        'Fresh-root blender-plus-stovetop-drive method replicating mortar-pounded bounce in modern apartments.',
      sources: ['Ghanaian Culinary Canon', 'Peace Corps Ghana Nutritional Handbook'],
    },
  },
  {
    id: 'VD-019',
    slug: 'omo-tuo',
    title: 'Omo Tuo (Ghanaian Rice Balls)',
    localName: 'Omo Tuo',
    pronunciation: 'OH-moh TOO-oh',
    language: 'Twi (Akan)',
    descriptor: 'Tender, creamy mashed jasmine rice spheres traditionally served on Sundays swimming in Groundnut or Palm-Nut Soup.',
    family: 'Ghana Canon',
    part: 'Starches & Sides',
    region: 'national',
    regionLabel: 'Sunday Ghana Classic',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-soups-fufu.jpg',
    baseServings: 4,
    yieldText: '8 smooth rice spheres (4 servings)',
    activeMinutes: 15,
    totalMinutes: 40,
    heat: 'None',
    makeAhead: 'Shape while hot and serve immediately',
    allergens: 'None',
    promise:
      'Soft, pillowy, lightly salted rice spheres that hold their round shape cleanly in hot soup yet melt effortlessly with every bite.',
    identityNote:
      'Omo Tuo Sunday is a beloved Ghanaian tradition across Accra, Kumasi, and the diaspora, simpler to execute than fufu while pairing memorably with Nkatenkwan (Groundnut Soup) and Abenkwan (Palm-Nut Soup).',
    ingredients: [
      {
        name: 'Jasmine or short-grain white rice',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 400,
        metricUnit: 'g',
        prep: 'rinsed once (keep surface starch intact!)',
        marketSection: 'Supermarket Pantry',
      },
      {
        portionKey: 'water',
        name: 'Filtered water',
        usAmount: 5,
        usUnit: 'cups',
        metricAmount: 1180,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 6,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Cook soft with extra water',
        instruction:
          'Combine lightly rinsed jasmine rice, {{water}} water, and salt in a heavy pot. Bring to a boil, reduce to medium-low, cover, and cook 25 to 30 minutes until grains are very soft and all excess water absorbs.',
        timerMinutes: 28,
        timerLabel: 'Simmer rice until ultra-soft',
      },
      {
        title: 'Mash vigorously while piping hot',
        instruction:
          'Using a sturdy wooden spatula, mash and smear the hot rice forcefully against the pot wall 5 minutes until mostly smooth and cohesive like thick risotto dough.',
        checkpoint: 'Starchy, pliable mash with faint soft rice texture still discernible.',
        timerMinutes: 5,
        timerLabel: 'Mash rice smooth',
      },
      {
        title: 'Swirl into glossy spheres',
        instruction:
          'Moisten a small round bowl lightly with water. Scoop 1 cup hot mashed rice in and swirl quickly to form a tight, smooth orb. Repeat and serve immediately in hot Groundnut Soup (VD-024).',
      },
    ],
    checkpoints: [
      'Holds a clean spherical shape in piping hot soup without crumbling.',
      'Velvety interior rather than dry or gummy.',
    ],
    holdingAndStorage: COOKED_RICE_STORAGE,
    failureModes: [
      {
        failure: 'Balls fall apart in soup',
        cause: 'Parboiled rice used or rice mashed after cooling',
        countermeasure: 'Use jasmine or short-grain starchy rice (never parboiled) and mash while steaming hot.',
      },
    ],
    pairings: ['VD-024', 'VD-025', 'VD-023'],
    research: {
      agreement:
        'Cooking starchy jasmine rice at a 2.5:1 water-to-rice ratio and mashing hot produces Ghana’s classic Sunday Omo Tuo.',
      variations:
        'Some households mash completely silky; others leave delicate tender grain flecks.',
      vaDunuChoice:
        'Single light rinse preserving natural amylopectin starch so balls hold together cleanly without gluey heaviness.',
      sources: ['Soulfood.nl', 'The Kitchn', 'Ghanaian Culinary Canon'],
    },
  },
  {
    id: 'VD-020',
    slug: 'ga-kenkey',
    title: 'Ga Kenkey (Komi) and Fante Variant',
    localName: 'Komi (Ga) / Dokono (Fante)',
    pronunciation: 'KAW-mee / daw-KOH-noh',
    language: 'Ga & Fante',
    descriptor: 'Tangy fermented corn dough partially cooked into aflata, wrapped tightly in corn husks, and steamed until fragrant.',
    family: 'Ghana Canon',
    part: 'Starches & Sides',
    region: 'coastal-ga',
    regionLabel: 'Greater Accra & Central Fante Coast',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-banku-tilapia.jpg',
    baseServings: 6,
    yieldText: '6 steamed kenkey wraps',
    activeMinutes: 35,
    totalMinutes: 105,
    heat: 'None',
    makeAhead: 'Keeps wrapped up to 4 days chilled; re-steam 15 minutes until steaming hot (165 F / 74 C)',
    allergens: 'None',
    promise:
      'Hearty, pleasantly sour, aromatic steamed sourdough corn loaves carrying the earthy scent of steamed husks, ready to pair with crispy fried fish, black shito, and fresh ground pepper.',
    identityNote:
      'Kenkey’s magic is aflata: cooking one-third to one-half of commercially fermented corn dough into thick paste, then kneading it back into the remaining raw dough so steaming creates a cohesive, tender crumb. Use salted dough and corn husks for Ga Kenkey (Komi); omit salt and wrap in dried plantain leaves for Fante Kenkey (Dokono).',
    ingredients: [
      {
        portionKey: 'cornDough',
        name: 'Commercially fermented white corn dough',
        usAmount: 6,
        usUnit: 'cups',
        metricAmount: 1350,
        metricUnit: 'g',
        prep: 'chilled, clean sour aroma with zero mold; divided: {{cornDough:0.3333}} for aflata, {{cornDough:0.6667}} raw',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I016',
      },
      {
        portionKey: 'water',
        name: 'Water (for cooking aflata)',
        usAmount: 3,
        usUnit: 'cups',
        metricAmount: 710,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt (omit for Fante Kenkey)',
        usAmount: 1.5,
        usUnit: 'tbsp',
        metricAmount: 24,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Dried corn husks (or dried plantain leaves for Fante style)',
        usAmount: 18,
        usUnit: 'large husks',
        metricAmount: 18,
        metricUnit: 'husks',
        prep: 'soaked 30 min in warm water until pliable',
        marketSection: 'African & International Grocer',
      },
    ],
    method: [
      {
        title: 'Inspect dough and soften the husks',
        instruction:
          'Inspect refrigerated commercially fermented corn dough first: it should smell cleanly tangy like sourdough; discard immediately if you see pink/black mold or smell rancid off-odors. Submerge dried corn husks in warm water 30 minutes until completely flexible so they fold tightly without tearing.',
        timerMinutes: 30,
        timerLabel: 'Soak dried corn husks',
      },
      {
        title: 'Cook the aflata base',
        instruction:
          'Whisk {{cornDough:0.3333}} fermented corn dough, {{water}} water, and salt smoothly in a heavy pot. Cook over medium heat 10 to 12 minutes, stirring constantly with a heavy paddle until thick, glossy, and translucent.',
        checkpoint: 'Thick, smooth cooked paste pulling from pot edges.',
        timerMinutes: 12,
        timerLabel: 'Cook kenkey aflata',
      },
      {
        title: 'Knead hot aflata into raw dough',
        instruction:
          'Let aflata cool 5 minutes until safe to handle, then knead vigorously into the remaining {{cornDough:0.6667}} raw fermented corn dough until completely unified and pliable.',
      },
      {
        title: 'Wrap snugly and steam 60 to 75 minutes',
        instruction:
          'Shape into 6 firm rounds with wet hands. Wrap each snugly in overlapping soaked corn husks (folding tips tightly like a parcel). Line a large steamer pot with spare husks, stack wrapped kenkey above simmering water, cover tightly, and steam 60 to 75 minutes until cooked thoroughly to the center.',
        checkpoint: 'Firm, springy, aromatic loaf that releases cleanly from husks when unwrapped.',
        timerMinutes: 65,
        timerLabel: 'Steam wrapped kenkey',
      },
    ],
    checkpoints: [
      'Aroma: clean sourdough maize and warm corn husk.',
      'Texture: sliceable yet tender, never crumbly or raw-centered.',
    ],
    holdingAndStorage:
      'Cool cooked kenkey within 2 hours and refrigerate wrapped at or below 40 F (4 C) for up to 4 days, or freeze up to 2 months. Re-steam wrapped 15 minutes until the center reaches 165 F (74 C).',
    failureModes: [
      {
        failure: 'Crumbly dry kenkey',
        cause: 'Insufficient aflata ratio or under-steamed',
        countermeasure: 'Maintain a 1:2 cooked aflata to raw dough ratio and keep pot water simmering continuously during steaming.',
      },
    ],
    pairings: ['VD-001', 'VD-004', 'VD-032', 'VD-049'],
    research: {
      agreement:
        'Combining cooked aflata with raw fermented corn dough and steaming in natural husks or plantain leaves is the defining technique of Ghanaian kenkey.',
      variations:
        'Ga Kenkey (Komi, Greater Accra) is salted and wrapped in corn husks; Fante Kenkey (Dokono, Central/Western coast) is unsalted, wrapped in dried plantain leaves, and travels well.',
      vaDunuChoice:
        'Clear 1:2 aflata-to-raw ratio using inspected commercial corn dough for safe, repeatable home results.',
      sources: ['International Journal of Food Science and Biotechnology (Ghanaian Kenkey Processing)', 'Sweet Adjeley', 'African Food Network'],
    },
  },
  {
    id: 'VD-021',
    slug: 'tuo-zaafi',
    title: 'Tuo Zaafi (TZ)',
    localName: 'Tuo Zaafi / Saɣim / Saɣabo',
    pronunciation: 'TOO-oh ZAH-fee / SAH-ghim / SAH-ghah-boh',
    language: 'Hausa / Dagbani / Gurune (Frafra)',
    descriptor: 'Northern Ghana’s soft, comforting corn-and-cassava swallow built to cradle vibrant green Ayoyo soup and rich beef stew.',
    family: 'Ghana Canon',
    part: 'Starches & Sides',
    region: 'northern-savannah',
    regionLabel: 'Northern & Savannah Regions',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-fetri-akple.jpg',
    baseServings: 4,
    yieldText: '4 generous warm bowls',
    activeMinutes: 20,
    totalMinutes: 25,
    heat: 'None',
    makeAhead: 'Best molded fresh and served hot; hold hot at 140 F (60 C) or above',
    allergens: 'None',
    promise:
      'Delicate, pillow-soft, unfermented corn-and-cassava dough lighter than banku, purposefully designed to be layered under both emerald Ayoyo jute-leaf soup and crimson spiced meat stew.',
    identityNote:
      'Hausa for "hot stirred paste" (known in Dagbani as Saɣim and in Frafra/Gurune and Dagaare as Saɣabo), Tuo Zaafi is the beloved daily anchor of Tamale and Ghana’s Northern, Upper East, and Upper West regions, always served as a three-part symphony: soft TZ, green Ayoyo soup, and deep red stew.',
    ingredients: [
      {
        portionKey: 'cornFlour',
        name: 'Fine white corn flour (or millet/sorghum flour)',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 260,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
      },
      {
        name: 'Commercially processed cassava flour (kokonte or fine white cassava flour)',
        usAmount: 0.75,
        usUnit: 'cup',
        metricAmount: 95,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I040',
      },
      {
        portionKey: 'water',
        name: 'Filtered water',
        usAmount: 5,
        usUnit: 'cups',
        metricAmount: 1180,
        metricUnit: 'ml',
        prep: '{{water:0.3}} cold for slurry, {{water:0.7}} boiling',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Boil water and whisk thin corn porridge',
        instruction:
          'Bring {{water:0.7}} water to a brisk boil in a heavy pot. Whisk {{cornFlour:0.375}} of the corn flour with {{water:0.3}} cold water until lump-free, then stream into boiling water while stirring steadily. Simmer 6 minutes; reserve {{water:0.2}} of this thin hot porridge in a bowl.',
        timerMinutes: 6,
        timerLabel: 'Simmer TZ base porridge',
      },
      {
        title: 'Fold in cassava flour and remaining corn flour',
        instruction:
          'Lower heat to medium-low. Mix commercial cassava flour with remaining corn flour, then dust gradually over the bubbling porridge while sweeping and pressing vigorously against the pot wall so the paste stays silky and soft.',
      },
      {
        title: 'Steam with reserved porridge and plate',
        instruction:
          'Pour reserved hot porridge around the edges, cover 4 minutes to steam through, then beat smooth 2 minutes more. Scoop soft pillowy mounds with a damp calabash or ladle and serve with Ayoyo Soup (VD-041) and spiced tomato meat stew.',
        checkpoint: 'Noticeably softer and more tender than banku; smooth satin gloss.',
        timerMinutes: 4,
        timerLabel: 'Steam TZ smooth',
      },
    ],
    checkpoints: [
      'Pillowy soft rather than stiff.',
      'Zero dry flour specks.',
    ],
    holdingAndStorage:
      'Serve freshly scooped or hold hot at 140 F (60 C) or above. Cool any leftovers within 2 hours, refrigerate at or below 40 F (4 C) for up to 2 days, and re-steam thoroughly to 165 F (74 C).',
    failureModes: [
      {
        failure: 'Stiff, rubbery dough',
        cause: 'Too much cassava flour or skipping reserved porridge steam',
        countermeasure: 'Beat in hot water 2 tbsp at a time over low heat until pillowy.',
      },
    ],
    pairings: ['VD-041', 'VD-003', 'VD-044'],
    research: {
      agreement:
        'Combining corn, millet, or sorghum flour with cassava flour in a two-step porridge fold produces Northern Ghana’s soft Tuo Zaafi.',
      variations:
        'Upper East and Northern households traditionally blend millet or guinea corn (sorghum) flour in place of white maize.',
      vaDunuChoice:
        'Accessible white corn + commercially processed cassava flour ratio with reserved-porridge moisture rescue.',
      sources: ['JenniesAfroBites', 'Ghana MOE Food & Nutrition Curriculum', 'Northern Ghana Culinary Canon'],
    },
  },
  {
    id: 'VD-022',
    slug: 'etor',
    title: 'Etor (Ceremonial Mashed Plantain)',
    localName: 'Ɔtɔ / Etɔ',
    pronunciation: 'aw-TAW / eh-TAW',
    language: 'Twi (Akan) & Ga',
    descriptor: 'Celebratory mashed ripe plantain tinted golden-crimson with palm oil, groundnut paste, boiled eggs, and avocado.',
    family: 'Ghana Canon',
    part: 'Starches & Sides',
    region: 'forest-akan',
    regionLabel: 'Akan & Ga Ceremonial Table',
    hostingRole: 'Balance',
    featuredImage: './images/dish-kelewele-street.jpg',
    baseServings: 6,
    yieldText: '6 ceremonial servings',
    activeMinutes: 20,
    totalMinutes: 40,
    heat: 'Mild',
    makeAhead: 'Serve warm; garnish eggs and avocado just before plating',
    allergens: 'Peanuts, eggs',
    promise:
      'Lush, warmly spiced golden-orange mashed plantain rich with nutty roasted peanuts and floral palm oil, crowned with whole hard-boiled eggs symbolizing renewal and blessing.',
    identityNote:
      'One of Ghana’s most cherished ceremonial foods, prepared in Akan and Ga homes for birthdays, twin blessings, naming ceremonies (Kpodziemo), marriages, Akan Bragoro and Adae Kese rites, and also shared during Krobo/Shai Dipo puberty celebrations. Traditionally pounded inside an asanka clay bowl with a wooden tapoli.',
    ingredients: [
      {
        name: 'Ripe yellow plantains with light speckles',
        usAmount: 4,
        usUnit: 'large',
        metricAmount: 950,
        metricUnit: 'g',
        prep: 'cut into 3 chunks each (or substitute 900 g white yam for Yam Etor)',
        marketSection: 'Produce',
        pantryId: 'VD-I010',
      },
      {
        name: 'Unrefined red palm oil (zomi preferred)',
        usAmount: 0.25,
        usUnit: 'cup',
        metricAmount: 60,
        metricUnit: 'ml',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I001',
      },
      {
        name: 'Red onion or shallots',
        usAmount: 1,
        usUnit: 'medium',
        metricAmount: 140,
        metricUnit: 'g',
        prep: 'half ground raw, half finely sliced for warming in oil',
        marketSection: 'Produce',
      },
      {
        name: 'Scotch bonnet pepper',
        usAmount: 0.5,
        usUnit: 'pepper',
        metricAmount: 7,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Unsweetened roasted groundnut paste (smooth)',
        usAmount: 0.25,
        usUnit: 'cup',
        metricAmount: 65,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I015',
      },
      {
        name: 'Hard-boiled eggs, peeled',
        usAmount: 6,
        usUnit: 'eggs',
        metricAmount: 300,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Dry-roasted peanuts, coarsely crushed',
        usAmount: 0.33,
        usUnit: 'cup',
        metricAmount: 45,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Ripe avocado, sliced',
        usAmount: 1,
        usUnit: 'large',
        metricAmount: 200,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Fine salt',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 6,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Boil plantains until fork-soft',
        instruction:
          'Boil peeled plantain chunks in lightly salted water 18 to 20 minutes until completely soft. Drain thoroughly and keep warm.',
        timerMinutes: 18,
        timerLabel: 'Boil plantains for etor',
      },
      {
        title: 'Grind aromatics and warm the palm oil',
        instruction:
          'In an asanka (or mortar/bowl), grind half the onion, Scotch bonnet, and salt into a juicy aromatic paste. Gently warm red palm oil in a small pan with the sliced onion 4 minutes until fragrant and golden.',
      },
      {
        title: 'Mash hot plantain with groundnut paste and oil',
        instruction:
          'Add hot plantains into the aromatic paste and mash until rustic-smooth while steaming hot. Fold in roasted groundnut paste, then pour in warm onion-infused palm oil until uniformly glowing golden-orange.',
        checkpoint: 'Warm sunset-orange mash holding slight rustic texture rather than baby-food puree.',
      },
      {
        title: 'Crown with eggs, peanuts, and avocado',
        instruction:
          'Mound etor cleanly onto a serving platter. Press halved or whole hard-boiled eggs gently into the surface, scatter roasted peanuts, and fan fresh avocado slices alongside.',
      },
    ],
    checkpoints: [
      'Uniform sunset-amber color with rich aromatic sweet-savory balance.',
      'Mashed immediately while piping hot so texture stays plush.',
    ],
    holdingAndStorage:
      'Serve warm. Because hard-boiled eggs are perishable, do not leave plated etor at room temperature for more than 2 hours (1 hour above 90 F / 32 C). Refrigerate leftovers without avocado at or below 40 F (4 C) for up to 2 days.',
    failureModes: [
      {
        failure: 'Gummy, lumpy mash',
        cause: 'Plantains allowed to cool before mashing',
        countermeasure: 'Drain and mash within 2 minutes of coming off the burner.',
      },
    ],
    pairings: ['VD-035', 'VD-038'],
    research: {
      agreement:
        'Hot mashed ripe plantain or yam enriched with palm oil, onions, pepper, and groundnuts, always served with hard-boiled eggs for blessings and milestones.',
      variations:
        'White yam etor (made with white oil or red palm oil) is traditional for Akan Adae Kese, Ga twin blessings, and Kpodziemo naming rites (while Ga Homowo centers on Kpokpoi). Some versions fry tiny salted fish into the oil.',
      vaDunuChoice:
        'Ripe plantain version incorporating smooth groundnut paste plus crunchy toasted peanut garnish.',
      sources: ['Fran Osseo-Asare (Gastronomica)', 'Ghana MOE Food & Nutrition Curriculum', 'Ghanaian Ceremonial Foodways'],
    },
  },
];
