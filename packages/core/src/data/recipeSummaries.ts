/**
 * Lightweight recipe catalog summaries for home browsing, routing, pantry matching,
 * and cook-session validation without pulling full recipe bodies into the entry chunk.
 * Synchronized with packages/core/src/data/recipes.ts (verified by scripts/web-routes.test.mjs).
 */
import type { BookPart, GhanaRegionId, HeatLevel, RecipeFamily } from '../types/cookbook';

export interface RecipeSummary {
  readonly id: string;
  readonly title: string;
  readonly localName?: string;
  readonly descriptor: string;
  readonly part: BookPart;
  readonly family: RecipeFamily;
  readonly region: GhanaRegionId;
  readonly heat: HeatLevel;
  readonly totalMinutes: number;
  readonly featuredImage?: string;
  readonly liveFire?: boolean;
  readonly hasKitMode: boolean;
  readonly kitProductId?: string;
  readonly kitExpressMinutes?: number;
  readonly primaryRecommendedProductId?: string;
  readonly ingredientNames: readonly string[];
  readonly ingredientPantryIds?: Readonly<Record<number, string>>;
  readonly methodStepCount: number;
  readonly ingredientCount: number;
  readonly kitStepCount?: number;
  readonly kitIngredientCount?: number;
}

export const RECIPE_SUMMARIES: readonly RecipeSummary[] = [
  {
    "id": "VD-001",
    "title": "Black Shito",
    "localName": "Shito",
    "descriptor": "Ghanaian dark pepper condiment with fried onion, chile, dried seafood, ginger, and garlic.",
    "part": "Foundations",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "Medium-Hot",
    "totalMinutes": 140,
    "featuredImage": "./images/dish-shito-foundations.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "PANTRY-SHITO",
    "ingredientNames": [
      "Neutral oil, plus more only if needed",
      "Yellow or red onions",
      "Fresh ginger",
      "Garlic cloves",
      "Scotch bonnet peppers",
      "Tomato paste",
      "Ground dried shrimp or prawn",
      "Ground smoked fish or herring",
      "Ground dried chile",
      "Black pepper",
      "Fine salt, then adjust",
      "Dried thyme or rosemary"
    ],
    "methodStepCount": 8,
    "ingredientCount": 12,
    "ingredientPantryIds": {
      "0": "VD-I024",
      "2": "VD-I009",
      "4": "VD-I007",
      "5": "VD-I020",
      "6": "VD-I002",
      "7": "VD-I003"
    }
  },
  {
    "id": "VD-002",
    "title": "Va Dunu House Seasoning Base",
    "descriptor": "Unsalted onion, ginger, garlic, and Scotch bonnet blend for soups, stews, rice, marinades, and grilling.",
    "part": "Foundations",
    "family": "Va Dunu Standard",
    "region": "global-hub",
    "heat": "Medium",
    "totalMinutes": 25,
    "featuredImage": "./images/dish-shito-foundations.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Yellow onions",
      "Fresh ginger",
      "Garlic cloves",
      "Scotch bonnet peppers",
      "Cold water"
    ],
    "methodStepCount": 4,
    "ingredientCount": 5,
    "ingredientPantryIds": {
      "1": "VD-I009",
      "3": "VD-I007"
    }
  },
  {
    "id": "VD-003",
    "title": "Ghana Tomato Stew Base",
    "localName": "Ghana Tomato Stew",
    "descriptor": "Long-fried tomato, pepper, onion, and aromatic base for party jollof, stews, eggs, fish, and hosting.",
    "part": "Foundations",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "Medium",
    "totalMinutes": 140,
    "featuredImage": "./images/dish-shito-foundations.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "PANTRY-STEW",
    "ingredientNames": [
      "Whole peeled tomatoes with their juice",
      "Red bell peppers",
      "Yellow onions",
      "Garlic cloves (for optional Roasted Jollof Base)",
      "Scotch bonnet peppers",
      "Neutral oil",
      "Va Dunu House Seasoning Base",
      "Tomato paste",
      "Bay leaves",
      "Fine salt, starting amount"
    ],
    "methodStepCount": 7,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "4": "VD-I007",
      "5": "VD-I024",
      "7": "VD-I020"
    }
  },
  {
    "id": "VD-004",
    "title": "Green Kpakpo Shito",
    "localName": "Kpakpo Shito",
    "descriptor": "Fresh, sharp emerald green pepper sauce for grilled tilapia, chichinga, banku, and cookout tables.",
    "part": "Foundations",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "Medium-Hot",
    "totalMinutes": 50,
    "featuredImage": "./images/dish-shito-foundations.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "GEAR-ASANKA",
    "ingredientNames": [
      "Green bell pepper",
      "Kpakpo shito peppers (or 2 to 3 green Scotch bonnets)",
      "Yellow onion",
      "Fresh ginger",
      "Garlic cloves",
      "Cilantro (fresh coriander) leaves and tender stems",
      "Fresh lime juice, plus more to finish",
      "Neutral oil",
      "Fine salt, plus more to taste",
      "Cold water, only as needed"
    ],
    "methodStepCount": 3,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "1": "VD-I008",
      "3": "VD-I009"
    }
  },
  {
    "id": "VD-006",
    "title": "Kelewele Spice Paste",
    "descriptor": "A vibrant fresh ginger, hwentia, clove, and Scotch bonnet paste that seasons ripe plantain before frying.",
    "part": "Foundations",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "Medium-Hot",
    "totalMinutes": 10,
    "featuredImage": "./images/dish-kelewele-street.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Fresh ginger",
      "Yellow onion",
      "Scotch bonnet pepper",
      "Ground grains of Selim (hwentia), seeds discarded before grinding",
      "Ground cloves",
      "Ground nutmeg",
      "Fine salt",
      "Water",
      "Neutral oil"
    ],
    "methodStepCount": 3,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I009",
      "2": "VD-I007",
      "3": "VD-I025"
    }
  },
  {
    "id": "VD-007",
    "title": "Chichinga Dry Seasoning and Basting Oil",
    "localName": "Suya / Kyinkyinga Spice",
    "descriptor": "A toasted peanut-forward, ginger-rich dry spice blend and clean basting oil for Ghana-style skewers.",
    "part": "Foundations",
    "family": "Va Dunu Signature",
    "region": "northern-savannah",
    "heat": "Medium-Hot",
    "totalMinutes": 25,
    "featuredImage": "./images/dish-chichinga-fire.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Dry-roasted unsalted peanuts",
      "Ground ginger",
      "Sweet paprika",
      "Cayenne pepper, adjustable",
      "Garlic powder",
      "Fine salt",
      "Ground black pepper",
      "Ground cloves",
      "Neutral oil (for basting oil)"
    ],
    "methodStepCount": 3,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I015"
    }
  },
  {
    "id": "VD-008",
    "title": "Sobolo Concentrate",
    "localName": "Sobolo",
    "descriptor": "Intense ruby hibiscus, fresh ginger, pineapple, and warming-spice concentrate for drinks and cocktails.",
    "part": "Foundations",
    "family": "Va Dunu Standard",
    "region": "national",
    "heat": "Mild",
    "totalMinutes": 150,
    "featuredImage": "./images/dish-sobolo-bar.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Dried hibiscus flowers (food-grade calyces)",
      "Filtered water",
      "Fresh ginger",
      "Pineapple peel and core, well scrubbed",
      "Whole cloves",
      "Grains of Selim (hwentia)",
      "Whole black peppercorns",
      "Whole Scotch bonnet pepper",
      "Granulated sugar, starting amount",
      "Fresh lime juice, added after cooling"
    ],
    "methodStepCount": 5,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "0": "VD-I022",
      "2": "VD-I009",
      "5": "VD-I025"
    }
  },
  {
    "id": "VD-009",
    "title": "Party Jollof",
    "localName": "Ghana Jollof",
    "descriptor": "Deep brick-orange savory rice baked in concentrated tomato stew so every grain stays separate and vibrant for crowds.",
    "part": "Rice & Beans",
    "family": "Va Dunu Standard",
    "region": "national",
    "heat": "Medium",
    "totalMinutes": 105,
    "featuredImage": "./images/dish-party-jollof.jpg",
    "hasKitMode": true,
    "kitProductId": "KIT-JOLLOF",
    "kitExpressMinutes": 60,
    "primaryRecommendedProductId": "KIT-JOLLOF",
    "ingredientNames": [
      "Golden Sella basmati or parboiled long-grain rice",
      "Ghana Tomato Stew Base",
      "Low-sodium chicken stock or water, warmed",
      "Neutral oil",
      "Dried thyme",
      "Bay leaves",
      "Ground white or black pepper",
      "Fine salt to start, adjusted for stock and base",
      "Red or yellow onion, thinly sliced"
    ],
    "methodStepCount": 5,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I021"
    },
    "kitStepCount": 4,
    "kitIngredientCount": 6
  },
  {
    "id": "VD-029",
    "title": "Kelewele",
    "localName": "Kelewele",
    "descriptor": "Sweet, fiery, ginger-spiced fried ripe plantain cubes with crisp mahogany edges, served warm with roasted peanuts.",
    "part": "Street Food & Sweets",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "Medium-Hot",
    "totalMinutes": 45,
    "featuredImage": "./images/dish-kelewele-street.jpg",
    "hasKitMode": true,
    "kitProductId": "KIT-CHICHINGA",
    "kitExpressMinutes": 18,
    "primaryRecommendedProductId": "KIT-CHICHINGA",
    "ingredientNames": [
      "Ripe yellow plantains with black speckles, still firm",
      "Kelewele Spice Paste",
      "Neutral frying oil (for 2 inches depth)",
      "Fine salt",
      "Dry-roasted peanuts"
    ],
    "methodStepCount": 4,
    "ingredientCount": 5,
    "ingredientPantryIds": {
      "0": "VD-I010",
      "4": "VD-I015"
    },
    "kitStepCount": 2,
    "kitIngredientCount": 4
  },
  {
    "id": "VD-031",
    "title": "Beef and Mushroom Chichinga",
    "localName": "Kyinkyinga / Chichinga",
    "descriptor": "Charred Ghana-style peanut-spiced beef and mushroom skewers threaded with sweet onion and bell pepper.",
    "part": "Fire Table",
    "family": "Va Dunu Standard",
    "region": "northern-savannah",
    "heat": "Medium-Hot",
    "totalMinutes": 120,
    "featuredImage": "./images/dish-chichinga-fire.jpg",
    "liveFire": true,
    "hasKitMode": true,
    "kitProductId": "KIT-CHICHINGA",
    "kitExpressMinutes": 30,
    "primaryRecommendedProductId": "KIT-CHICHINGA",
    "ingredientNames": [
      "Beef sirloin or tri-tip",
      "Cremini or king oyster mushrooms (for plant-forward skewers)",
      "Red onion",
      "Bell peppers (red and green)",
      "Chichinga Dry Seasoning, divided",
      "Clean Chichinga Basting Oil",
      "Neutral oil for initial coating",
      "10- to 12-inch skewers (soak wooden skewers 30 min)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 8,
    "kitStepCount": 3,
    "kitIngredientCount": 6
  },
  {
    "id": "VD-035",
    "title": "Classic Sobolo",
    "localName": "Sobolo",
    "descriptor": "Chilled ruby hibiscus, ginger, pineapple, and lime refresher calibrated straight from concentrate.",
    "part": "The Bar",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "Mild",
    "totalMinutes": 40,
    "featuredImage": "./images/dish-sobolo-bar.jpg",
    "hasKitMode": true,
    "kitProductId": "PANTRY-SOBOLO",
    "kitExpressMinutes": 3,
    "primaryRecommendedProductId": "PANTRY-SOBOLO",
    "ingredientNames": [
      "Sobolo Concentrate, fully chilled",
      "Cold filtered water",
      "Fresh lime juice, to taste",
      "Simple syrup or sugar",
      "Fresh ice for service (kept separate from pitcher)",
      "Lime wheels and pineapple spears"
    ],
    "methodStepCount": 3,
    "ingredientCount": 6,
    "kitStepCount": 1,
    "kitIngredientCount": 3
  },
  {
    "id": "VD-036",
    "title": "Va Dunu Sobolo Margarita",
    "descriptor": "A tart ruby hibiscus-ginger margarita engineered for calm, pre-batched cookout service.",
    "part": "The Bar",
    "family": "Va Dunu Signature",
    "region": "global-hub",
    "heat": "Mild",
    "totalMinutes": 135,
    "featuredImage": "./images/dish-sobolo-bar.jpg",
    "hasKitMode": true,
    "kitProductId": "PANTRY-SOBOLO",
    "kitExpressMinutes": 5,
    "primaryRecommendedProductId": "PANTRY-SOBOLO",
    "ingredientNames": [
      "Blanco tequila (100% agave)",
      "Sobolo Concentrate",
      "Fresh lime juice",
      "Orange liqueur (Cointreau or triple sec)",
      "Cold filtered water (pre-dilution)",
      "Agave syrup",
      "Fresh ice for serving (kept separate from carafe)",
      "Flaky lime salt for glass half-rims"
    ],
    "methodStepCount": 3,
    "ingredientCount": 8,
    "kitStepCount": 1,
    "kitIngredientCount": 5
  },
  {
    "id": "VD-010",
    "title": "Waakye",
    "localName": "Waakye",
    "descriptor": "Deep burgundy sorghum-leaf rice and black-eyed peas with Ghana’s complete modular serving table.",
    "part": "Rice & Beans",
    "family": "Ghana Canon",
    "region": "northern-savannah",
    "heat": "None",
    "totalMinutes": 85,
    "featuredImage": "./images/dish-waakye.jpg",
    "hasKitMode": true,
    "kitProductId": "KIT-WAAKYE",
    "kitExpressMinutes": 50,
    "primaryRecommendedProductId": "KIT-WAAKYE",
    "ingredientNames": [
      "Dried black-eyed peas",
      "Jasmine or parboiled long-grain rice",
      "Dried waakye leaves (crimson Sorghum bicolor leaf sheaths)",
      "Baking soda (or tiny pinch of settled kanwe / trona water)",
      "Filtered water",
      "Fine salt",
      "Neutral or coconut oil"
    ],
    "methodStepCount": 4,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "0": "VD-I014",
      "1": "VD-I021",
      "2": "VD-I029",
      "3": "VD-I028"
    },
    "kitStepCount": 3,
    "kitIngredientCount": 6
  },
  {
    "id": "VD-011",
    "title": "Angwa Mo (Ghanaian Oil Rice)",
    "localName": "Angwa Mo",
    "descriptor": "Fragrant onion-infused oil rice served with fried egg, sardines or corned beef, and fresh pepper.",
    "part": "Rice & Beans",
    "family": "Va Dunu Standard",
    "region": "forest-akan",
    "heat": "Mild",
    "totalMinutes": 40,
    "featuredImage": "./images/dish-party-jollof.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Jasmine long-grain rice",
      "Neutral oil or coconut oil",
      "Yellow or red onion",
      "Salted cured tilapia (koobi) or momoni",
      "Hot water",
      "Fine salt",
      "Large eggs (for frying to order)",
      "Ripe avocado, sliced (for serving)",
      "Black Shito or Green Kpakpo Shito"
    ],
    "methodStepCount": 4,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "3": "VD-I027"
    }
  },
  {
    "id": "VD-012",
    "title": "Red Red (Gob3)",
    "localName": "Yoo Ke Gari / Gob3",
    "descriptor": "Creamy black-eyed pea stew rich with zomi red palm oil, served beside caramelized ripe plantains and toasted gari.",
    "part": "Rice & Beans",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "Medium",
    "totalMinutes": 90,
    "featuredImage": "./images/dish-red-red.jpg",
    "hasKitMode": true,
    "kitProductId": "KIT-REDRED",
    "kitExpressMinutes": 35,
    "primaryRecommendedProductId": "KIT-REDRED",
    "ingredientNames": [
      "Dried black-eyed peas",
      "Unrefined red palm oil (preferably spiced zomi)",
      "Yellow onions",
      "Plum tomatoes (or 1 can 14.5 oz whole tomatoes)",
      "Fresh ginger",
      "Garlic cloves",
      "Scotch bonnet pepper",
      "Flaked smoked mackerel",
      "Ripe sweet plantains (for frying alongside)",
      "Gari (roasted cassava granules) for serving",
      "Fine salt"
    ],
    "methodStepCount": 5,
    "ingredientCount": 11,
    "ingredientPantryIds": {
      "0": "VD-I014",
      "1": "VD-I001",
      "4": "VD-I009",
      "7": "VD-I003",
      "8": "VD-I010",
      "9": "VD-I017"
    },
    "kitStepCount": 3,
    "kitIngredientCount": 6
  },
  {
    "id": "VD-013",
    "title": "Mpotompoto (Yam Pottage)",
    "localName": "Mpotompoto",
    "descriptor": "Velvety Ghanaian white yam pottage enriched with red palm oil, smoked mackerel, and sweet aromatics.",
    "part": "Rice & Beans",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "Medium",
    "totalMinutes": 50,
    "featuredImage": "./images/dish-kontomire-ampesi.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "African white yam (Pona)",
      "Unrefined red palm oil",
      "Plum tomatoes",
      "Yellow onion",
      "Scotch bonnet pepper",
      "Smoked mackerel, boned and flaked",
      "Ground dried shrimp",
      "Fine salt",
      "Filtered water (to cover)"
    ],
    "methodStepCount": 3,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I012",
      "1": "VD-I001",
      "5": "VD-I003",
      "6": "VD-I002"
    }
  },
  {
    "id": "VD-014",
    "title": "Gari Foto",
    "localName": "Gari Foto",
    "descriptor": "Fluffy, moistened roasted cassava gari tossed through rich Ghanaian tomato stew with scrambled egg and sardines.",
    "part": "Rice & Beans",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "Medium",
    "totalMinutes": 20,
    "featuredImage": "./images/dish-red-red.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Fine or medium white/yellow gari",
      "Cold water (for hydrating gari)",
      "Ghana Tomato Stew Base",
      "Eggs, lightly beaten",
      "Canned sardines in oil or flaked tuna",
      "Red onion and ripe tomato, finely diced",
      "Fine salt"
    ],
    "methodStepCount": 3,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "0": "VD-I017"
    }
  },
  {
    "id": "VD-015",
    "title": "Banku",
    "localName": "Banku",
    "descriptor": "Smooth, springy, gently sour cooked fermented corn and cassava dough built for grilled tilapia and pepper sauces.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "None",
    "totalMinutes": 30,
    "featuredImage": "./images/dish-banku-tilapia.jpg",
    "hasKitMode": true,
    "kitProductId": "KIT-BANKU",
    "kitExpressMinutes": 35,
    "primaryRecommendedProductId": "KIT-BANKU",
    "ingredientNames": [
      "Fermented corn dough (refrigerated Ghanaian market tub)",
      "Fermented cassava dough (agbelima)",
      "Filtered water",
      "Fine salt"
    ],
    "methodStepCount": 5,
    "ingredientCount": 4,
    "ingredientPantryIds": {
      "0": "VD-I016",
      "1": "VD-I011"
    },
    "kitStepCount": 4,
    "kitIngredientCount": 5
  },
  {
    "id": "VD-016",
    "title": "Akple",
    "localName": "Akple",
    "descriptor": "Smooth, mildly sweet Ewe cornflour and cassava dough staple built to pair with Fetri Detsi okra soup.",
    "part": "Starches & Sides",
    "family": "Va Dunu Standard",
    "region": "volta-ewe",
    "heat": "None",
    "totalMinutes": 25,
    "featuredImage": "./images/dish-fetri-akple.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "GEAR-BANKUTA",
    "ingredientNames": [
      "Fine white corn flour (Ghanaian abolo/akple flour or superfine white cornmeal)",
      "Fermented cassava dough (agbelima)",
      "Filtered water",
      "Fine salt"
    ],
    "methodStepCount": 4,
    "ingredientCount": 4,
    "ingredientPantryIds": {
      "1": "VD-I011"
    }
  },
  {
    "id": "VD-017",
    "title": "Ampesi (Boiled Yam and Plantain Plate)",
    "localName": "Ampesi",
    "descriptor": "Clean, steaming modular platter of tender boiled Pona white yam, sweet ripe plantain, and cocoyam.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "None",
    "totalMinutes": 35,
    "featuredImage": "./images/dish-kontomire-ampesi.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "African white yam (Pona)",
      "Half-ripe yellow plantains (firm)",
      "Cocoyam (mankani / Xanthosoma tannia), optional",
      "Fine salt"
    ],
    "methodStepCount": 3,
    "ingredientCount": 4,
    "ingredientPantryIds": {
      "0": "VD-I012",
      "1": "VD-I010",
      "2": "VD-I013"
    }
  },
  {
    "id": "VD-018",
    "title": "Fufu (Cassava and Plantain)",
    "localName": "Fufuo",
    "descriptor": "Silky, bouncy, cloud-smooth cassava and green plantain swallow built for Light, Groundnut, or Palm-Nut Soup.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "None",
    "totalMinutes": 45,
    "featuredImage": "./images/dish-soups-fufu.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Sweet cassava root (yuca, sold for direct cooking)",
      "Green (unripe) plantains",
      "Fresh warm drinking water (not cassava cooking water)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 3,
    "ingredientPantryIds": {
      "0": "VD-I011",
      "1": "VD-I010"
    }
  },
  {
    "id": "VD-019",
    "title": "Omo Tuo (Ghanaian Rice Balls)",
    "localName": "Omo Tuo",
    "descriptor": "Tender, creamy mashed jasmine rice spheres traditionally served on Sundays swimming in Groundnut or Palm-Nut Soup.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "None",
    "totalMinutes": 40,
    "featuredImage": "./images/dish-soups-fufu.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Jasmine or short-grain white rice",
      "Filtered water",
      "Fine salt"
    ],
    "methodStepCount": 3,
    "ingredientCount": 3
  },
  {
    "id": "VD-020",
    "title": "Ga Kenkey (Komi) and Fante Variant",
    "localName": "Komi (Ga) / Dokono (Fante)",
    "descriptor": "Tangy fermented corn dough partially cooked into aflata, wrapped tightly in corn husks, and steamed until fragrant.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "None",
    "totalMinutes": 105,
    "featuredImage": "./images/dish-banku-tilapia.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Commercially fermented white corn dough",
      "Water (for cooking aflata)",
      "Fine salt (omit for Fante Kenkey)",
      "Dried corn husks (or dried plantain leaves for Fante style)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 4,
    "ingredientPantryIds": {
      "0": "VD-I016"
    }
  },
  {
    "id": "VD-021",
    "title": "Tuo Zaafi (TZ)",
    "localName": "Tuo Zaafi / Saɣim / Saɣabo",
    "descriptor": "Northern Ghana’s soft, comforting corn-and-cassava swallow built to cradle vibrant green Ayoyo soup and rich beef stew.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "northern-savannah",
    "heat": "None",
    "totalMinutes": 25,
    "featuredImage": "./images/dish-fetri-akple.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Fine white corn flour (or millet/sorghum flour)",
      "Commercially processed cassava flour (kokonte or fine white cassava flour)",
      "Filtered water"
    ],
    "methodStepCount": 3,
    "ingredientCount": 3,
    "ingredientPantryIds": {
      "1": "VD-I040"
    }
  },
  {
    "id": "VD-022",
    "title": "Etor (Ceremonial Mashed Plantain)",
    "localName": "Ɔtɔ / Etɔ",
    "descriptor": "Celebratory mashed ripe plantain tinted golden-crimson with palm oil, groundnut paste, boiled eggs, and avocado.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "Mild",
    "totalMinutes": 40,
    "featuredImage": "./images/dish-kelewele-street.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Ripe yellow plantains with light speckles",
      "Unrefined red palm oil (zomi preferred)",
      "Red onion or shallots",
      "Scotch bonnet pepper",
      "Unsweetened roasted groundnut paste (smooth)",
      "Hard-boiled eggs, peeled",
      "Dry-roasted peanuts, coarsely crushed",
      "Ripe avocado, sliced",
      "Fine salt"
    ],
    "methodStepCount": 4,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I010",
      "1": "VD-I001",
      "4": "VD-I015"
    }
  },
  {
    "id": "VD-023",
    "title": "Light Soup (Nkrakra)",
    "localName": "Aponkye Nkrakra",
    "descriptor": "Bright, fiery-clean tomato, garden-egg, and Scotch bonnet broth simmered with tender goat.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "Medium-Hot",
    "totalMinutes": 90,
    "featuredImage": "./images/dish-soups-fufu.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Bone-in goat meat",
      "Va Dunu House Seasoning Base",
      "Ripe plum tomatoes",
      "Ghanaian garden eggs (or 1 small baby eggplant)",
      "Yellow onions",
      "Scotch bonnet peppers",
      "Tomato paste",
      "Prekese pod (Aidan fruit)",
      "African basil (akokobesa) or fresh thyme sprigs",
      "Fine salt",
      "Hot water"
    ],
    "methodStepCount": 4,
    "ingredientCount": 11,
    "ingredientPantryIds": {
      "3": "VD-I031",
      "5": "VD-I007",
      "7": "VD-I005"
    }
  },
  {
    "id": "VD-024",
    "title": "Groundnut Soup (Nkatenkwan)",
    "localName": "Nkatenkwan",
    "descriptor": "Velvety roasted peanut soup balanced by sweet tomatoes, ginger, tender chicken or goat, and a clean crimson oil crown.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "Medium",
    "totalMinutes": 85,
    "featuredImage": "./images/dish-soups-fufu.jpg",
    "hasKitMode": true,
    "kitProductId": "KIT-SOUPS",
    "kitExpressMinutes": 55,
    "primaryRecommendedProductId": "KIT-SOUPS",
    "ingredientNames": [
      "Bone-in chicken thighs and drumsticks (or goat meat)",
      "Unsweetened natural smooth peanut butter (roasted groundnut paste)",
      "Va Dunu House Seasoning Base",
      "Plum tomatoes",
      "Tomato paste",
      "Yellow onion",
      "Scotch bonnet pepper",
      "Smoked fish (mackerel or herring), boned",
      "Fine salt",
      "Warm and hot water (divided)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "1": "VD-I015",
      "7": "VD-I003"
    },
    "kitStepCount": 2,
    "kitIngredientCount": 4
  },
  {
    "id": "VD-025",
    "title": "Palm-Nut Soup (Abenkwan)",
    "localName": "Abenkwan / De Detsi",
    "descriptor": "Deep crimson palm fruit soup perfumed with bruised prekese, tender braised goat, crab, and smoked fish.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "Medium-Hot",
    "totalMinutes": 105,
    "featuredImage": "./images/dish-soups-fufu.jpg",
    "hasKitMode": true,
    "kitProductId": "KIT-SOUPS",
    "kitExpressMinutes": 65,
    "primaryRecommendedProductId": "KIT-SOUPS",
    "ingredientNames": [
      "Canned Ghanaian palm fruit soup base (palm fruit cream)",
      "Bone-in goat meat and/or beef oxtail",
      "Va Dunu House Seasoning Base",
      "Prekese pod (Aidan fruit)",
      "Plum tomatoes",
      "Yellow onion",
      "Scotch bonnet peppers",
      "Smoked fish (catfish or mackerel), cleaned into large chunks",
      "Cleaned blue crabs (optional coastal richness)",
      "Ground dried shrimp or herring powder",
      "Fine salt",
      "Hot water (divided)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 12,
    "ingredientPantryIds": {
      "0": "VD-I035",
      "3": "VD-I005",
      "7": "VD-I003",
      "9": "VD-I002"
    },
    "kitStepCount": 2,
    "kitIngredientCount": 6
  },
  {
    "id": "VD-026",
    "title": "Fetri Detsi (Ewe Okra Soup)",
    "localName": "Fetri Detsi",
    "descriptor": "Volta Region’s vibrant emerald okra soup rich with blue crab, smoked fish, zomi palm oil, and silky draw for Akple.",
    "part": "Soups & Stews",
    "family": "Va Dunu Standard",
    "region": "volta-ewe",
    "heat": "Medium-Hot",
    "totalMinutes": 55,
    "featuredImage": "./images/dish-fetri-akple.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "PANTRY-ZOMI",
    "ingredientNames": [
      "Fresh young okra pods",
      "Smoked tilapia or mackerel, cleaned and boned",
      "Fresh blue crabs, cleaned and halved",
      "Raw large shrimp/prawns, peeled",
      "Zomi spiced red palm oil (omit for oil-free coastal version)",
      "Va Dunu House Seasoning Base, divided",
      "Momoni (fermented salted fish)",
      "Ground dried shrimp",
      "Kanwe (trona) or baking soda",
      "Fresh spinach or blanched shredded kontomire leaves",
      "Fine salt",
      "Water"
    ],
    "methodStepCount": 4,
    "ingredientCount": 12,
    "ingredientPantryIds": {
      "0": "VD-I033",
      "1": "VD-I003",
      "4": "VD-I001",
      "6": "VD-I026",
      "7": "VD-I002",
      "8": "VD-I028"
    }
  },
  {
    "id": "VD-027",
    "title": "Kontomire Stew (Palava Sauce)",
    "localName": "Kontomire / Abom",
    "descriptor": "Lush emerald cocoyam-leaf stew dotted with pillowy golden agushie melon-seed curds, smoked fish, and red palm oil.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "Medium",
    "totalMinutes": 60,
    "featuredImage": "./images/dish-kontomire-ampesi.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "PANTRY-ZOMI",
    "ingredientNames": [
      "Fresh kontomire (cocoyam leaves), stems removed and shredded",
      "Ground agushie (melon seeds)",
      "Unrefined red palm oil (zomi)",
      "Plum tomatoes",
      "Yellow onions",
      "Fresh ginger and 2 Scotch bonnet peppers",
      "Smoked mackerel, boned and broken into chunks",
      "Koobi (salted tilapia) or momoni, rinsed",
      "Fine salt (taste carefully after adding koobi)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I019",
      "1": "VD-I018",
      "2": "VD-I001",
      "6": "VD-I003",
      "7": "VD-I027"
    }
  },
  {
    "id": "VD-028",
    "title": "Garden-Egg Stew (Nyaadua)",
    "localName": "Nyaadua / Agbitsa Stew",
    "descriptor": "Silky mashed African eggplant stew simmered with zomi palm oil, koobi, smoked fish, and ripe tomatoes.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "Medium",
    "totalMinutes": 50,
    "featuredImage": "./images/dish-kontomire-ampesi.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Ghanaian garden eggs (or peeled Japanese/Thai apple eggplant / aubergine)",
      "Unrefined red palm oil (zomi)",
      "Yellow onion, finely diced",
      "Plum tomatoes, diced",
      "Va Dunu House Seasoning Base",
      "Koobi (salted dried tilapia) or smoked mackerel",
      "Fine salt, adjusted after fish"
    ],
    "methodStepCount": 3,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "0": "VD-I031",
      "1": "VD-I001",
      "5": "VD-I027"
    }
  },
  {
    "id": "VD-041",
    "title": "Ayoyo Soup (Northern Jute Leaf Soup)",
    "localName": "Ayoyo / Ademe Detsi",
    "descriptor": "Bright, silky Northern Ghanaian jute-leaf soup seasoned with earthy dawadawa and smoked fish for Tuo Zaafi.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "northern-savannah",
    "heat": "Mild",
    "totalMinutes": 30,
    "featuredImage": "./images/dish-fetri-akple.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Fresh or frozen ayoyo (jute mallow / molokhia) leaves, stems stripped",
      "Filtered water",
      "Dawadawa (fermented locust bean)",
      "Smoked herring or dried fish powder",
      "Kanwe (trona) or baking soda",
      "Yellow onion, finely grated",
      "Fine salt"
    ],
    "methodStepCount": 3,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "0": "VD-I032",
      "2": "VD-I004",
      "3": "VD-I003",
      "4": "VD-I028"
    }
  },
  {
    "id": "VD-042",
    "title": "Abunuabunu (Ashanti Green Soup)",
    "localName": "Abunuabunu / Ebunuebunu Nkwan",
    "descriptor": "Kumasi’s celebrated emerald cocoyam-leaf and turkey-berry soup brimming with smoked fish, mushrooms, and snails or goat.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "forest-akan",
    "heat": "Medium-Hot",
    "totalMinutes": 65,
    "featuredImage": "./images/dish-kontomire-ampesi.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Fresh kontomire (cocoyam leaves) or 50/50 collards (spring greens/cavolo nero) & spinach",
      "Turkey berries (kwahu nsusuaa / abeduru)",
      "Smoked catfish or mackerel, cleaned into large pieces",
      "King oyster or shiitake mushrooms (or cleaned snails)",
      "Koobi (salted dried tilapia), soaked 20 min",
      "Yellow onion, peeled whole",
      "Fresh ginger and 2 green Scotch bonnet / kpakpo shito peppers",
      "Fine salt, adjusted after tasting koobi",
      "Water (divided)"
    ],
    "methodStepCount": 3,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I019",
      "1": "VD-I030",
      "2": "VD-I003",
      "4": "VD-I027"
    }
  },
  {
    "id": "VD-043",
    "title": "Ghanaian Corned Beef and Egg Stew",
    "localName": "Corned Beef Stew",
    "descriptor": "Beloved everyday tomato stew folded with savory corned beef and fluffy ribbons of egg, built on Tomato Stew Base.",
    "part": "Soups & Stews",
    "family": "Va Dunu Standard",
    "region": "global-hub",
    "heat": "Medium",
    "totalMinutes": 20,
    "featuredImage": "./images/dish-party-jollof.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Ghana Tomato Stew Base",
      "Canned corned beef",
      "Large eggs, lightly beaten with pinch of black pepper",
      "Red onion, thinly sliced",
      "Green bell pepper, diced",
      "Water or low-sodium stock"
    ],
    "methodStepCount": 3,
    "ingredientCount": 6
  },
  {
    "id": "VD-032",
    "title": "Whole Charcoal-Grilled Tilapia",
    "localName": "Apatram (Twi) / Akpa (Ga & Ewe)",
    "descriptor": "Deeply scored whole tilapia packed with bright green ginger-kpakpo herb marinade and charred over glowing coals.",
    "part": "Fish & Meat",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "Medium-Hot",
    "totalMinutes": 85,
    "featuredImage": "./images/dish-banku-tilapia.jpg",
    "liveFire": true,
    "hasKitMode": true,
    "kitProductId": "KIT-BANKU",
    "kitExpressMinutes": 35,
    "primaryRecommendedProductId": "KIT-BANKU",
    "ingredientNames": [
      "Whole gutted, scaled tilapia (about 1.25 to 1.5 lb each)",
      "Va Dunu House Seasoning Base",
      "Fresh cilantro, scallions, and parsley (blended green herbs)",
      "Ground aniseed (nkitinkiti) or rosemary",
      "Neutral oil (for marinade and basting)",
      "Fresh lime juice (plus lime wedges for service)",
      "Fine salt"
    ],
    "methodStepCount": 4,
    "ingredientCount": 7,
    "kitStepCount": 2,
    "kitIngredientCount": 4
  },
  {
    "id": "VD-033",
    "title": "Whole Fire-Roasted Red Snapper",
    "localName": "Tsile / Whole Red Fish",
    "descriptor": "Va Dunu’s live-fire celebratory centerpiece: whole red snapper infused with ginger, lime, herbs, and kpakpo shito.",
    "part": "Fire Table",
    "family": "Va Dunu Signature",
    "region": "coastal-ga",
    "heat": "Medium",
    "totalMinutes": 60,
    "featuredImage": "./images/dish-banku-tilapia.jpg",
    "liveFire": true,
    "hasKitMode": false,
    "primaryRecommendedProductId": "GEAR-FIREKIT",
    "ingredientNames": [
      "Whole cleaned, scaled red snappers (2 to 2.5 lb each)",
      "Va Dunu House Seasoning Base",
      "Ground grains of paradise (famwisa)",
      "Fresh thyme sprigs, sliced shallots, and lime wheels",
      "Neutral high-heat oil",
      "Kosher salt"
    ],
    "methodStepCount": 3,
    "ingredientCount": 6,
    "ingredientPantryIds": {
      "2": "VD-I006"
    }
  },
  {
    "id": "VD-034",
    "title": "Ghana-Style Grilled Chicken",
    "localName": "Akokɔ Grilled",
    "descriptor": "Deeply marinated bone-in chicken infused with Va Dunu ginger-garlic base, aniseed, thyme, and two-zone smoke.",
    "part": "Fish & Meat",
    "family": "Va Dunu Standard",
    "region": "global-hub",
    "heat": "Medium",
    "totalMinutes": 105,
    "featuredImage": "./images/dish-party-jollof.jpg",
    "liveFire": true,
    "hasKitMode": false,
    "ingredientNames": [
      "Bone-in, skin-on chicken thighs and drumsticks",
      "Va Dunu House Seasoning Base",
      "Smoked paprika",
      "Dried thyme and crushed rosemary",
      "Ground aniseed or curry powder (Ghanaian mild curry)",
      "Neutral oil",
      "Fine salt"
    ],
    "methodStepCount": 3,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "2": "VD-I023"
    }
  },
  {
    "id": "VD-044",
    "title": "Spicy Braised Goat",
    "localName": "Aponkye Nam",
    "descriptor": "Fork-tender celebration goat braised in ginger, Scotch bonnet, prekese, and reduced tomato glaze, pressure-cooker or oven ready.",
    "part": "Fish & Meat",
    "family": "Va Dunu Standard",
    "region": "national",
    "heat": "Medium-Hot",
    "totalMinutes": 125,
    "featuredImage": "./images/dish-chichinga-fire.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "PANTRY-STEW",
    "ingredientNames": [
      "Bone-in goat shoulder or leg, cut into 2-inch cubes",
      "Va Dunu House Seasoning Base",
      "Ghana Tomato Stew Base",
      "Red onions, thickly sliced",
      "Scotch bonnet peppers, finely minced (or left pierced)",
      "Bruised prekese pod (optional celebratory perfume)",
      "Dried thyme and bay leaves",
      "Neutral oil (for browning)",
      "Fine salt",
      "Water (for braising)"
    ],
    "methodStepCount": 3,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "5": "VD-I005"
    }
  },
  {
    "id": "VD-045",
    "title": "Tender-First Fire-Grilled Gizzard",
    "localName": "Peppered Gizzard",
    "descriptor": "Two-stage Ghanaian cookout delicacy: simmered fork-tender in aromatics first, then blistered over live charcoal.",
    "part": "Fire Table",
    "family": "Va Dunu Standard",
    "region": "global-hub",
    "heat": "Medium-Hot",
    "totalMinutes": 75,
    "featuredImage": "./images/dish-chichinga-fire.jpg",
    "liveFire": true,
    "hasKitMode": false,
    "ingredientNames": [
      "Chicken or turkey gizzards, thoroughly trimmed and cleaned",
      "Va Dunu House Seasoning Base",
      "Bell peppers and red onion (cut in 1-inch pieces for skewering)",
      "Neutral oil + 1 tbsp Tomato Stew Base (or Chichinga Spice Blend spice oil)",
      "Dried thyme and bay leaf",
      "Fine salt",
      "Water (for braising)"
    ],
    "methodStepCount": 3,
    "ingredientCount": 7
  },
  {
    "id": "VD-030",
    "title": "Bofrot (Togbei / Ghanaian Puff-Puff)",
    "localName": "Bofrot / Togbei",
    "descriptor": "Cloud-soft, golden yeast-risen fried dough spheres warmly perfumed with fresh nutmeg and vanilla.",
    "part": "Street Food & Sweets",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "None",
    "totalMinutes": 95,
    "featuredImage": "./images/dish-bofrot-nkatie.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "All-purpose flour",
      "Granulated sugar",
      "Instant dry yeast",
      "Freshly grated nutmeg",
      "Fine salt",
      "Warm water (105 to 110 F)",
      "Evaporated milk (or warm water for dairy-free)",
      "Pure vanilla extract",
      "Neutral frying oil (3.5 to 4 inches deep)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 9
  },
  {
    "id": "VD-046",
    "title": "Nkatie Cake (Ghanaian Peanut Brittle)",
    "localName": "Nkatie Cake",
    "descriptor": "Snap-crisp amber caramelized roasted groundnut squares perfumed with a whisper of ginger and nutmeg, ideal for gifting and make-ahead hosting.",
    "part": "Street Food & Sweets",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "None",
    "totalMinutes": 35,
    "featuredImage": "./images/dish-bofrot-nkatie.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Dry-roasted unsalted peanuts (skins removed)",
      "Granulated white sugar",
      "Freshly grated nutmeg or pinch ground ginger",
      "Fine salt",
      "Neutral oil (for lightly oiling board, rolling pin, and chef’s knife)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 5,
    "ingredientPantryIds": {
      "0": "VD-I015"
    }
  },
  {
    "id": "VD-047",
    "title": "Koose and Hausa Koko (Ghanaian Morning Pair)",
    "localName": "Koose / Hausa Koko",
    "descriptor": "Feather-light whipped black-eyed pea fritters paired with fragrant ginger, clove, and hwentia spiced millet porridge.",
    "part": "Street Food & Sweets",
    "family": "Ghana Canon",
    "region": "northern-savannah",
    "heat": "Medium",
    "totalMinutes": 65,
    "featuredImage": "./images/dish-bofrot-nkatie.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Dried black-eyed peas (for Koose)",
      "Yellow onion + 1 Scotch bonnet + 1-inch ginger (for Koose)",
      "Pearl millet flour (for Hausa Koko)",
      "Fresh ginger, 6 whole cloves, 3 crushed hwentia pods, 1 small dried chile (for Koko)",
      "Filtered water (for Hausa Koko and Koose blending)",
      "Fine salt (for koose and pinch for koko)",
      "Neutral oil for frying koose (3 inches depth)"
    ],
    "methodStepCount": 4,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "0": "VD-I014",
      "2": "VD-I036",
      "3": "VD-I025"
    }
  },
  {
    "id": "VD-048",
    "title": "Tatale (Spiced Ripe Plantain Pancakes)",
    "localName": "Tatale",
    "descriptor": "Caramelized, lacy-edged skillet pancakes transforming blackened overripe plantains with fresh ginger, onion, and hwentia.",
    "part": "Street Food & Sweets",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "Medium",
    "totalMinutes": 35,
    "featuredImage": "./images/dish-kelewele-street.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Very ripe, soft black-skinned plantains",
      "Fine cornmeal, roasted corn flour, or all-purpose flour",
      "Red onion, grated or finely minced",
      "Fresh ginger, finely grated",
      "Scotch bonnet pepper, finely minced",
      "Ground cloves and ground hwentia (or black pepper)",
      "Fine salt",
      "Red palm oil or neutral oil (for shallow pan-frying)"
    ],
    "methodStepCount": 2,
    "ingredientCount": 8,
    "ingredientPantryIds": {
      "0": "VD-I010",
      "3": "VD-I009"
    }
  },
  {
    "id": "VD-037",
    "title": "Smoke in the Garden",
    "descriptor": "Va Dunu’s signature evening fire-table cocktail layering smoky mezcal, prekese-ginger syrup, grilled pineapple, and lime.",
    "part": "The Bar",
    "family": "Va Dunu Signature",
    "region": "global-hub",
    "heat": "Mild",
    "totalMinutes": 45,
    "featuredImage": "./images/dish-sobolo-bar.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Espadín mezcal (or half mezcal, half reposado tequila)",
      "Fresh pineapple juice (chilled)",
      "Fresh lime juice",
      "Filtered water (for prekese-ginger syrup)",
      "Granulated sugar (for prekese-ginger syrup)",
      "Bruised prekese pod (for prekese-ginger syrup)",
      "Fresh ginger root, thinly sliced (for prekese-ginger syrup)",
      "Crushed grains of paradise (for prekese-ginger syrup)",
      "Cold filtered water (pre-dilution for batching)",
      "Fresh charred pineapple wedges or rosemary sprigs"
    ],
    "methodStepCount": 2,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "5": "VD-I005",
      "6": "VD-I009",
      "7": "VD-I006"
    }
  },
  {
    "id": "VD-038",
    "title": "Asaana (Caramelized Corn Drink)",
    "localName": "Asaana / Elewonyo / Liha",
    "descriptor": "Ghana’s classic ice-cold malted and fermented corn drink darkened with bittersweet burnt-sugar caramel.",
    "part": "The Bar",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "None",
    "totalMinutes": 90,
    "featuredImage": "./images/dish-sobolo-bar.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Commercially malted crushed corn (360 g dry) or fermented coarse corn dough (450 g wet)",
      "Filtered water (boiled and cooled cleanly)",
      "Granulated sugar (for deep amber caramel)",
      "Fresh ginger (optional warming note)",
      "Evaporated milk (for optional creamy finish at serving)"
    ],
    "methodStepCount": 3,
    "ingredientCount": 5
  },
  {
    "id": "VD-040",
    "title": "Burkina (Millet and Fermented Milk Drink)",
    "localName": "Brukina / Burkina",
    "descriptor": "Chilled, lightly sweet fermented milk smoothie dotted with chewy steamed pearl millet grains and warm nutmeg.",
    "part": "The Bar",
    "family": "Ghana Canon",
    "region": "northern-savannah",
    "heat": "None",
    "totalMinutes": 60,
    "featuredImage": "./images/dish-bofrot-nkatie.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Coarse pearl millet couscous (dèguè / thiakry, 160 g) or pearl millet flour (125 g)",
      "Plain drinkable yogurt, kefir, or cultured buttermilk",
      "Evaporated milk or whole milk",
      "Granulated sugar or sweetened condensed milk, to taste",
      "Pure vanilla extract and pinch grated nutmeg",
      "Pinch fine salt",
      "Water (for rolling millet pearls, if using flour)"
    ],
    "methodStepCount": 3,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "0": "VD-I036"
    }
  },
  {
    "id": "VD-049",
    "title": "Fante Fante (Cape Coast Fresh-Fish Palm-Oil Stew)",
    "localName": "Fante Fante",
    "descriptor": "Cape Coast’s celebrated coastal palm-oil and tomato stew where fresh red fish poaches intact, never broken by a spoon.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "central-fante",
    "heat": "Medium-Hot",
    "totalMinutes": 55,
    "featuredImage": "./images/dish-banku-tilapia.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "PANTRY-ZOMI",
    "ingredientNames": [
      "Fresh red snapper, sea bream, or firm tilapia steaks (bone-in preferred)",
      "Unrefined red palm oil (zomi preferred)",
      "Red onions or Keta shallots, thinly sliced (divided)",
      "Ripe plum tomatoes, coarsely blended (or crushed canned plum tomatoes)",
      "Double-concentrated tomato paste",
      "Fresh ginger, peeled and grated",
      "Scotch bonnet or kpakpo shito peppers (1 minced, 1 left whole)",
      "Momoni (fermented salted fish), rinsed",
      "Fresh lime juice",
      "Fine salt, adjusted after momoni"
    ],
    "methodStepCount": 4,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "1": "VD-I001",
      "2": "VD-I038",
      "4": "VD-I020",
      "5": "VD-I009",
      "6": "VD-I007",
      "7": "VD-I026"
    }
  },
  {
    "id": "VD-050",
    "title": "Aprapransa (Akplidzi)",
    "localName": "Aprapransa / Akplidzi",
    "descriptor": "Celebratory one-pot dish folding toasted corn flour into fragrant palm-nut soup with black-eyed peas, smoked fish, and crabs.",
    "part": "Rice & Beans",
    "family": "Ghana Canon",
    "region": "central-fante",
    "heat": "Medium",
    "totalMinutes": 75,
    "featuredImage": "./images/dish-soups-fufu.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "KIT-SOUPS",
    "ingredientNames": [
      "Roasted fine white corn flour (or dry-toasted white maize flour)",
      "Canned palm fruit cream concentrate (abɛ / banga base)",
      "Cooked black-eyed peas (drained, tender but intact)",
      "Cleaned blue crabs or Jonah crabs, halved",
      "Smoked mackerel or catfish, boned and flaked into large chunks",
      "Ground dried shrimp",
      "Yellow onion, ginger (1 inch), and 1 Scotch bonnet blended smooth",
      "Plum tomatoes, blended smooth",
      "Hot filtered water",
      "Fine salt, adjusted after tasting fish"
    ],
    "methodStepCount": 4,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "1": "VD-I035",
      "2": "VD-I014",
      "4": "VD-I003",
      "5": "VD-I002"
    }
  },
  {
    "id": "VD-051",
    "title": "Abolo and One Man Thousand (Abobi Tadi)",
    "localName": "Abolo / Abobi Tadi",
    "descriptor": "Tender steamed lightly sweet Ewe corn cakes paired with crisp fried anchovies and bright fresh tomato-pepper relish.",
    "part": "Street Food & Sweets",
    "family": "Ghana Canon",
    "region": "volta-ewe",
    "heat": "Medium-Hot",
    "totalMinutes": 90,
    "featuredImage": "./images/dish-fetri-akple.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Fine white corn flour (maize meal)",
      "All-purpose flour (or cassava starch for gluten-free)",
      "Granulated sugar",
      "Instant dry yeast",
      "Filtered water (for cooked porridge and warm batter)",
      "Sun-dried Keta schoolboys (whole dried anchovies)",
      "Ripe plum tomatoes, Keta shallots, and 2 Scotch bonnet peppers (for Abobi Tadi)",
      "Neutral oil for pan-frying anchovies",
      "Banana leaves or parchment squares (6x6 inch) for steaming",
      "Fine salt"
    ],
    "methodStepCount": 4,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "5": "VD-I041",
      "6": "VD-I038"
    }
  },
  {
    "id": "VD-052",
    "title": "Gboma Detsi and Agbeli Kaklo",
    "localName": "Gboma Detsi / Agbeli Kaklo",
    "descriptor": "Volta Region’s lush African eggplant-leaf palm stew paired with crunchy golden grated-cassava coconut fritters.",
    "part": "Soups & Stews",
    "family": "Ghana Canon",
    "region": "volta-ewe",
    "heat": "Medium",
    "totalMinutes": 70,
    "featuredImage": "./images/dish-kontomire-ampesi.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Fresh gboma leaves (or spinach + collards / spring greens blend)",
      "Unrefined Volta zomi red palm oil",
      "Smoked mackerel or catfish, cleaned into bite-sized pieces",
      "Ground dried shrimp",
      "Ripe plum tomatoes, Keta shallots, ginger (1 inch), and 1 Scotch bonnet",
      "Verified culinary sweet cassava (yuca), peeled and finely grated (for Agbeli Kaklo)",
      "Grated red onion (for Agbeli Kaklo)",
      "Neutral frying oil (for crisp Agbeli Kaklo)",
      "Fine salt, divided"
    ],
    "methodStepCount": 4,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I019",
      "1": "VD-I001",
      "2": "VD-I003",
      "3": "VD-I002",
      "4": "VD-I038",
      "5": "VD-I011"
    }
  },
  {
    "id": "VD-053",
    "title": "Akyɛkɛ (Attiéké) with Coastal Grilled Fish",
    "localName": "Akyɛkɛ / Attiéké",
    "descriptor": "Western Ghana’s fluffy steamed fermented cassava couscous served with bright onion-tomato-pepper salad and smoky coastal fish.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "central-fante",
    "heat": "Medium",
    "totalMinutes": 45,
    "featuredImage": "./images/dish-banku-tilapia.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Commercially prepared dried or frozen fermented akyɛkɛ (attiéké) cassava couscous",
      "Filtered water (for hydrating dried akyɛkɛ if not frozen)",
      "Neutral oil (or warm red palm oil for Western coastal color)",
      "Ripe plum tomatoes, seeded and finely diced",
      "Red onion, finely diced",
      "Cucumber, diced crisp",
      "Green bell pepper (capsicum), finely diced",
      "Scotch bonnet or kpakpo shito pepper, finely minced",
      "Fresh lime juice",
      "Fine salt"
    ],
    "methodStepCount": 4,
    "ingredientCount": 10,
    "ingredientPantryIds": {
      "0": "VD-I011",
      "7": "VD-I008"
    }
  },
  {
    "id": "VD-054",
    "title": "Tubaani (Northern Steamed Black-Eyed Pea Cakes)",
    "localName": "Tubaani / Tubani",
    "descriptor": "Naturally plant-based Northern Ghanaian steamed black-eyed pea flour cakes draped in warm spiced onion oil and shito.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "northern-savannah",
    "heat": "Mild",
    "totalMinutes": 75,
    "featuredImage": "./images/dish-red-red.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Black-eyed pea flour (bean flour / cowpea flour)",
      "Lukewarm filtered water",
      "Kanwe (settled trona liquid) or baking soda",
      "Fresh ginger, finely grated",
      "Fine salt",
      "Unrefined culinary shea butter (nkuto) or neutral oil (for topping)",
      "Red onions, thinly sliced (for crispy spiced topping)",
      "Ground dried cayenne or Scotch bonnet flakes",
      "Banana leaf squares or parchment paper pouches"
    ],
    "methodStepCount": 4,
    "ingredientCount": 9,
    "ingredientPantryIds": {
      "0": "VD-I014",
      "2": "VD-I028",
      "3": "VD-I009",
      "5": "VD-I039"
    }
  },
  {
    "id": "VD-055",
    "title": "Kpokpoi (Kpekple) for Homowo",
    "localName": "Kpokpoi / Kpekple",
    "descriptor": "Ga Homowo’s iconic steamed unleavened white cornmeal tossed with fragrant red palm oil and tender okra for Palm-Nut Soup.",
    "part": "Starches & Sides",
    "family": "Ghana Canon",
    "region": "coastal-ga",
    "heat": "None",
    "totalMinutes": 60,
    "featuredImage": "./images/dish-soups-fufu.jpg",
    "hasKitMode": false,
    "primaryRecommendedProductId": "KIT-SOUPS",
    "ingredientNames": [
      "Fine unleavened white cornmeal (white maize flour)",
      "Cold filtered water (for moistening cornmeal cleanly)",
      "Fresh tender okra pods",
      "Unrefined red palm oil (zomi or pure palm oil)",
      "Fine salt"
    ],
    "methodStepCount": 4,
    "ingredientCount": 5,
    "ingredientPantryIds": {
      "2": "VD-I033",
      "3": "VD-I001"
    }
  },
  {
    "id": "VD-056",
    "title": "Atadwe Milk (Spiced Tiger Nut Drink)",
    "localName": "Atadwe Milk / Fio (Ewe)",
    "descriptor": "Naturally dairy-free, creamy Ghanaian tiger nut milk gently spiced with fresh ginger, dates, and nutmeg.",
    "part": "The Bar",
    "family": "Ghana Canon",
    "region": "national",
    "heat": "Mild",
    "totalMinutes": 40,
    "featuredImage": "./images/dish-sobolo-bar.jpg",
    "hasKitMode": false,
    "ingredientNames": [
      "Dried whole tiger nuts (atadwe)",
      "Pitted Medjool dates (natural caramel sweetness)",
      "Fresh ginger root, peeled and thinly sliced",
      "Fresh coconut flesh (optional creamy boost)",
      "Freshly grated nutmeg and cinnamon pinch",
      "Cold filtered water (strictly boiled-and-cooled or bottled)",
      "Pinch fine salt"
    ],
    "methodStepCount": 4,
    "ingredientCount": 7,
    "ingredientPantryIds": {
      "2": "VD-I009"
    }
  }
];

export const RECIPE_SUMMARY_BY_ID: Readonly<Record<string, RecipeSummary>> = Object.fromEntries(
  RECIPE_SUMMARIES.map((summary) => [summary.id, summary])
);
