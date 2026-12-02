import type {
  BoxComponentItem,
  GlobalHub,
  GlobalHubId,
  KitBoxSizeId,
  KitBoxTier,
  KitPurchaseCadence,
  StoreProduct,
} from '../types/cookbook';

export const GLOBAL_HUBS: GlobalHub[] = [
  {
    id: 'us',
    name: 'United States',
    country: 'United States',
    cities: ['Washington DC', 'Atlanta', 'New York', 'Houston', 'Chicago'],
    currencyCode: 'USD',
    currencySymbol: '$',
    fxRateFromUsd: 1,
    defaultUnit: 'us',
    shippingFlatUsd: 8,
    freeShippingUsd: 75,
    leadTimeLabel: '2-day regional courier',
    localGrocersNote:
      'Fresh produce via standard supermarkets; specialty roots via international markets or Va Dunu Direct.',
    partnerCount: 18,
    bulkHubStatus: 'Live hub',
  },
  {
    id: 'au',
    name: 'Australia',
    country: 'Australia',
    cities: ['Sydney', 'Melbourne', 'Brisbane', 'Perth'],
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    fxRateFromUsd: 1.54,
    defaultUnit: 'metric',
    shippingFlatUsd: 9,
    freeShippingUsd: 85,
    leadTimeLabel: 'Next-day metro hub dispatch',
    localGrocersNote:
      'Fresh ingredients tailored for Woolworths, Coles, and local African grocers; Va Dunu supplies shelf-stable bases via Sydney & Melbourne partners.',
    partnerCount: 7,
    bulkHubStatus: 'Partner network',
  },
  {
    id: 'uk',
    name: 'United Kingdom',
    country: 'United Kingdom',
    cities: ['London', 'Manchester', 'Birmingham', 'Bristol'],
    currencyCode: 'GBP',
    currencySymbol: '£',
    fxRateFromUsd: 0.79,
    defaultUnit: 'metric',
    shippingFlatUsd: 7,
    freeShippingUsd: 65,
    leadTimeLabel: 'Next-day UK dispatch',
    localGrocersNote:
      'Calibrated for Tesco, Sainsbury’s, and London Afro-Caribbean markets alongside Va Dunu UK fulfillment.',
    partnerCount: 14,
    bulkHubStatus: 'Live hub',
  },
  {
    id: 'ca',
    name: 'Canada',
    country: 'Canada',
    cities: ['Toronto', 'Ottawa', 'Calgary', 'Vancouver'],
    currencyCode: 'CAD',
    currencySymbol: 'C$',
    fxRateFromUsd: 1.38,
    defaultUnit: 'metric',
    shippingFlatUsd: 9,
    freeShippingUsd: 80,
    leadTimeLabel: '2-day Canadian hub',
    localGrocersNote: 'Paired with GTA and national grocers plus shelf-stable pantry fulfillment.',
    partnerCount: 9,
    bulkHubStatus: 'Partner network',
  },
  {
    id: 'eu',
    name: 'European Union',
    country: 'European Union',
    cities: ['Berlin', 'Amsterdam', 'Paris', 'Dublin'],
    currencyCode: 'EUR',
    currencySymbol: '€',
    fxRateFromUsd: 0.92,
    defaultUnit: 'metric',
    shippingFlatUsd: 9,
    freeShippingUsd: 80,
    leadTimeLabel: '2 to 3 day EU corridor',
    localGrocersNote: 'Metric recipes paired with fresh grocers across Rotterdam, Berlin, and European cities.',
    partnerCount: 6,
    bulkHubStatus: 'Expansion ready',
  },
  {
    id: 'gh',
    name: 'Ghana',
    country: 'Ghana',
    cities: ['Accra', 'Kumasi', 'Takoradi', 'Ho', 'Tamale'],
    currencyCode: 'GHS',
    currencySymbol: 'GH₵',
    fxRateFromUsd: 14.5,
    defaultUnit: 'metric',
    shippingFlatUsd: 4,
    freeShippingUsd: 45,
    leadTimeLabel: 'Same-day Accra & Kumasi courier',
    localGrocersNote:
      'Direct origin sourcing for prekese, hwentia, zomi palm oil, Pona yam, and kpakpo shito.',
    partnerCount: 22,
    bulkHubStatus: 'Live hub',
  },
];

export const HUB_BY_ID: Record<GlobalHubId, GlobalHub> = Object.fromEntries(
  GLOBAL_HUBS.map((h) => [h.id, h])
) as Record<GlobalHubId, GlobalHub>;

export function formatHubPrice(usdAmount: number, hub: GlobalHub): string {
  const converted = Math.round(usdAmount * hub.fxRateFromUsd);
  return `${hub.currencySymbol}${converted.toLocaleString()}`;
}

export function formatHubExactPrice(usdAmount: number, hub: GlobalHub): string {
  const converted = usdAmount * hub.fxRateFromUsd;
  if (hub.id === 'gh') {
    return `${hub.currencySymbol}${Math.round(converted).toLocaleString()}`;
  }
  return `${hub.currencySymbol}${converted.toFixed(2)}`;
}

const BONUS_SOBOLO_BOTTLE: BoxComponentItem = {
  id: 'bonus-sobolo',
  name: 'Ruby Sobolo Botanical Concentrate',
  role: 'Botanical Drink',
  baseCount: 1,
  fixedCount: true,
  unitLabel: '500 ml bottle (makes 6 chilled glasses)',
  netWeightUs: '16.9 fl oz',
  netWeightMetric: '500 ml',
  originNote: 'Off-heat steeped hibiscus, fresh ginger & cloves',
  shelfStable: true,
};

const BONUS_FEAST_CARDS: BoxComponentItem = {
  id: 'bonus-feast-cards',
  name: 'Printed Dish-Story & Allergen Table Cards',
  role: 'Cook Guide',
  baseCount: 1,
  fixedCount: true,
  unitLabel: '6-card hosting set + Twi/Ewe/Ga welcome guide',
  netWeightUs: 'Included',
  netWeightMetric: 'Included',
  originNote: 'Heat ratings & phonetic greetings for your guests',
  shelfStable: true,
};

export const STORE_PRODUCTS: StoreProduct[] = [
  // ========================================================
  // MEAL KITS IN A BOX (GROUND-UP UNBOXING & TIER ARCHITECTURE)
  // ========================================================
  {
    id: 'KIT-JOLLOF',
    slug: 'party-jollof-box',
    name: 'Party Jollof Box Kit',
    category: 'Meal Kits',
    tagline:
      'Skip the 90-minute tomato reduction. Cook smoky, separate-grain Ghanaian Party Jollof from box to table in 60 minutes.',
    priceUsd: 29,
    servingsOrSize: 'Feeds 4 to 6',
    prepTimeLabel: '60 min box-to-table',
    timeSavedLabel: 'Saves 45 min',
    shelfLife: '9 months in your pantry',
    image: './images/dish-party-jollof.jpg',
    whatsInside: [
      '2 × 16 oz pouches Va Dunu Slow-Reduced Tomato Stew Base',
      '2.2 lb (1 kg) aged Golden Sella basmati rice (pre-measured)',
      '1 tin Va Dunu Jollof Bay, Thyme & White Pepper Blend',
      '4 oz glass jar Small-Batch Black Shito (packed separately)',
      'QR-linked step-by-step timer card',
    ],
    specs: [
      { label: 'Feeds', value: '4–6 people (Table) · 8–10 (Gathering) · 14–16 (Feast)' },
      { label: 'Just add fresh', value: 'Water or stock + chicken, beef, or mushrooms' },
      { label: 'Heat control', value: 'Mild, House Medium, or Accra Fire finishing jar' },
      { label: 'Storage', value: '100% shelf-stable, no refrigeration required' },
    ],
    linkedRecipeIds: ['VD-009', 'VD-003'],
    kitDetails: {
      rating: 4.9,
      reviewCount: 142,
      dietaryTags: ['Vegan-Adaptable', 'Dairy-Free', 'No Refrigeration Needed', 'Zero Artificial Bouillon'],
      allergensLabel: 'Stew base & rice are allergen-free. Shellfish/fish live ONLY in the separate sealed Black Shito jar.',
      storageBadge: '9 months in your pantry · Ships nationwide',
      heatControlNote:
        'Your stew base arrives balanced and aromatic. Heat choice tunes the included Black Shito jar & Scotch bonnet finishing sachet so every guest dials their own fire.',
      tiers: [
        {
          id: 'table',
          label: 'Table Box',
          feedsMin: 4,
          feedsMax: 6,
          feedsLabel: 'Feeds 4–6',
          priceUsd: 29,
          takeoutCompareUsd: 110,
          totalWeightUs: '4.6 lbs',
          totalWeightMetric: '2.1 kg',
          componentMultiplier: 1,
        },
        {
          id: 'gathering',
          label: 'Gathering Box',
          badge: 'Most Popular',
          feedsMin: 8,
          feedsMax: 10,
          feedsLabel: 'Feeds 8–10',
          priceUsd: 49,
          takeoutCompareUsd: 198,
          totalWeightUs: '8.8 lbs',
          totalWeightMetric: '4.0 kg',
          componentMultiplier: 2,
          bonusItems: [BONUS_SOBOLO_BOTTLE],
        },
        {
          id: 'feast',
          label: 'Feast Box',
          badge: 'Best Value',
          feedsMin: 14,
          feedsMax: 16,
          feedsLabel: 'Feeds 14–16',
          priceUsd: 74,
          takeoutCompareUsd: 330,
          totalWeightUs: '13.4 lbs',
          totalWeightMetric: '6.1 kg',
          componentMultiplier: 3,
          bonusItems: [
            { ...BONUS_SOBOLO_BOTTLE, baseCount: 2, unitLabel: '500 ml bottles (makes 12 glasses)' },
            BONUS_FEAST_CARDS,
          ],
        },
      ],
      components: [
        {
          id: 'jollof-stew',
          name: 'Slow-Reduced Tomato Stew Base',
          role: 'Stew Base',
          baseCount: 2,
          unitLabel: '16 oz sealed pouches',
          netWeightUs: '32 oz total',
          netWeightMetric: '900 g total',
          originNote: 'Oil-split plum tomato, caramelized onion, fresh ginger & bay leaf',
          shelfStable: true,
        },
        {
          id: 'jollof-rice',
          name: 'Aged Golden Sella Basmati Rice',
          role: 'Grain & Starch',
          baseCount: 1,
          unitLabel: 'pre-measured grain pack',
          netWeightUs: '2.2 lbs',
          netWeightMetric: '1 kg',
          originNote: 'Parboiled long-grain chosen to stay separate and fluffy under steam',
          shelfStable: true,
        },
        {
          id: 'jollof-spice',
          name: 'Jollof Bay, Thyme & White Pepper Blend',
          role: 'Spice Tin',
          baseCount: 1,
          unitLabel: 'aroma-lock spice tin',
          netWeightUs: '2.1 oz',
          netWeightMetric: '60 g',
          originNote: 'Whole bay leaves, rosemary, nutmeg & West African white pepper',
          shelfStable: true,
        },
        {
          id: 'jollof-shito',
          name: 'Small-Batch Mahogany Black Shito',
          role: 'Finishing Sauce',
          baseCount: 1,
          unitLabel: '4 oz glass jar',
          netWeightUs: '4 oz',
          netWeightMetric: '115 g',
          originNote: 'Two-hour dark chile condiment · packed separately for dietary flexibility',
          shelfStable: true,
          packedSeparately: true,
        },
        {
          id: 'jollof-qr',
          name: 'QR Express Cook Card & Rescue Matrix',
          role: 'Cook Guide',
          baseCount: 1,
          fixedCount: true,
          unitLabel: 'wipe-clean kitchen card',
          netWeightUs: 'Included',
          netWeightMetric: 'Included',
          originNote: 'Unlocks 60-min hands-free voice timers inside Va Dunu',
          shelfStable: true,
        },
      ],
      freshAdditions: [
        {
          name: 'Chicken thighs, beef cubes, or king oyster mushrooms',
          amountUs: '1.5–2 lbs',
          amountMetric: '700–900 g',
          estimatedUsd: 9,
          plantBasedSwap: 'Roasted cauliflower florets or oyster mushrooms',
        },
        {
          name: 'Chicken or vegetable stock (plus 1 medium onion for topping)',
          amountUs: '2 cups',
          amountMetric: '480 ml',
          estimatedUsd: 3,
        },
        {
          name: 'Ripe sweet plantains (for side dodo)',
          amountUs: '2 plantains',
          amountMetric: '2 plantains',
          estimatedUsd: 2,
          optional: true,
        },
      ],
      reviews: [
        {
          id: 'KR-JOL-1',
          cookName: 'Nadia & Chris W.',
          city: 'Washington DC',
          tierCooked: 'Gathering Box (Feeds 8–10)',
          rating: 5,
          quote:
            'Every grain came out separate with that true smoky bottom crust. Fed 9 hungry friends with lunch leftovers for Monday, taking exactly 58 minutes.',
          dateLabel: '1 week ago',
          firstTimeGhanaianCook: true,
        },
        {
          id: 'KR-JOL-2',
          cookName: 'Kwabena A.',
          city: 'London',
          tierCooked: 'Table Box (Feeds 4–6)',
          rating: 5,
          quote:
            'The tomato stew pouch actually splits its oil properly like homemade. Best weeknight Ghanaian shortcut I have ever bought.',
          dateLabel: '3 weeks ago',
        },
      ],
    },
  },

  {
    id: 'KIT-WAAKYE',
    slug: 'waakye-table-box',
    name: 'Complete Waakye Feast Kit',
    category: 'Meal Kits',
    tagline:
      'Deep burgundy sorghum-leaf rice and black-eyed peas with golden gari, slow tomato stew, and mahogany Black Shito in one box.',
    priceUsd: 34,
    servingsOrSize: 'Feeds 4 to 6',
    prepTimeLabel: '50 min box-to-table',
    timeSavedLabel: 'Saves 1 hr 40 min',
    shelfLife: '12 months in your pantry',
    image: './images/dish-waakye.jpg',
    whatsInside: [
      'Pre-sorted quick-simmer black-eyed peas + fragrant jasmine rice',
      'Sun-dried Northern Ghanaian Sorghum Waakye leaves + alkaline sachet',
      '16 oz Va Dunu Slow-Reduced Tomato Stew Base pouch',
      '6 oz glass jar Small-Batch Black Shito (packed separately)',
      '9 oz (250 g) golden toasted cassava Gari pack + QR timer card',
    ],
    specs: [
      { label: 'Feeds', value: '4–6 people (Table) · 8–10 (Gathering) · 14–16 (Feast)' },
      { label: 'Just add fresh', value: 'Water + optional avocado, boiled eggs, or plantain' },
      { label: 'Dietary note', value: '100% plant-based base (shito jar packed separately)' },
      { label: 'Storage', value: '12 months in your pantry, no fridge needed' },
    ],
    linkedRecipeIds: ['VD-010', 'VD-001'],
    kitDetails: {
      rating: 4.9,
      reviewCount: 118,
      dietaryTags: ['100% Plant-Based Base', 'Gluten-Free', 'No Refrigeration Needed'],
      allergensLabel: 'Rice, beans, leaves, gari & stew base are allergen-free. Shellfish/fish only in separate Black Shito jar.',
      storageBadge: '12 months in your pantry · Ships nationwide',
      heatControlNote:
        'Waakye itself is gently earthy and savory. Your heat selection calibrates the separate Black Shito jar and dry chile finishing pack.',
      tiers: [
        {
          id: 'table',
          label: 'Table Box',
          feedsMin: 4,
          feedsMax: 6,
          feedsLabel: 'Feeds 4–6',
          priceUsd: 34,
          takeoutCompareUsd: 120,
          totalWeightUs: '4.4 lbs',
          totalWeightMetric: '2.0 kg',
          componentMultiplier: 1,
        },
        {
          id: 'gathering',
          label: 'Gathering Box',
          badge: 'Most Popular',
          feedsMin: 8,
          feedsMax: 10,
          feedsLabel: 'Feeds 8–10',
          priceUsd: 56,
          takeoutCompareUsd: 215,
          totalWeightUs: '8.5 lbs',
          totalWeightMetric: '3.9 kg',
          componentMultiplier: 2,
          bonusItems: [BONUS_SOBOLO_BOTTLE],
        },
        {
          id: 'feast',
          label: 'Feast Box',
          badge: 'Best Value',
          feedsMin: 14,
          feedsMax: 16,
          feedsLabel: 'Feeds 14–16',
          priceUsd: 82,
          takeoutCompareUsd: 345,
          totalWeightUs: '12.8 lbs',
          totalWeightMetric: '5.8 kg',
          componentMultiplier: 3,
          bonusItems: [
            { ...BONUS_SOBOLO_BOTTLE, baseCount: 2, unitLabel: '500 ml bottles (makes 12 glasses)' },
            BONUS_FEAST_CARDS,
          ],
        },
      ],
      components: [
        {
          id: 'waakye-grain',
          name: 'Quick-Simmer Black-Eyed Peas & Jasmine Rice',
          role: 'Grain & Starch',
          baseCount: 1,
          unitLabel: 'pre-measured dual pouch',
          netWeightUs: '2.0 lbs',
          netWeightMetric: '900 g',
          originNote: 'Pre-sorted beans timed to soften alongside jasmine rice without mushiness',
          shelfStable: true,
        },
        {
          id: 'waakye-leaves',
          name: 'Sun-Dried Sorghum Waakye Leaves & Kanwu Sachet',
          role: 'Spice Tin',
          baseCount: 1,
          unitLabel: 'aroma leaf bundle',
          netWeightUs: '1.8 oz',
          netWeightMetric: '50 g',
          originNote: 'Harvested in Northern Ghana for authentic deep burgundy color & aroma',
          shelfStable: true,
        },
        {
          id: 'waakye-stew',
          name: 'Slow-Reduced Tomato Stew Base',
          role: 'Stew Base',
          baseCount: 1,
          unitLabel: '16 oz sealed pouch',
          netWeightUs: '16 oz',
          netWeightMetric: '450 g',
          originNote: 'Velvety onion-tomato sauce for drizzling over Waakye & gari',
          shelfStable: true,
        },
        {
          id: 'waakye-shito',
          name: 'Small-Batch Mahogany Black Shito',
          role: 'Finishing Sauce',
          baseCount: 1,
          unitLabel: '6 oz glass jar',
          netWeightUs: '6 oz',
          netWeightMetric: '170 g',
          originNote: 'Generous jar for Waakye bowls plus leftover eggs and rice all week',
          shelfStable: true,
          packedSeparately: true,
        },
        {
          id: 'waakye-gari',
          name: 'Golden Toasted Cassava Gari',
          role: 'Grain & Starch',
          baseCount: 1,
          unitLabel: 'resealable crunch pack',
          netWeightUs: '8.8 oz',
          netWeightMetric: '250 g',
          originNote: 'Crisp Volta cassava granules for classic gari-and-stew layering',
          shelfStable: true,
        },
        {
          id: 'waakye-qr',
          name: 'QR Express Cook Card & Bowl Assembly Map',
          role: 'Cook Guide',
          baseCount: 1,
          fixedCount: true,
          unitLabel: 'wipe-clean kitchen card',
          netWeightUs: 'Included',
          netWeightMetric: 'Included',
          originNote: 'Includes authentic Accra chop-bar Waakye bowl layering order',
          shelfStable: true,
        },
      ],
      freshAdditions: [
        {
          name: 'Ripe avocados & hard-boiled eggs (optional classic toppings)',
          amountUs: '2 avocados + 4 eggs',
          amountMetric: '2 avocados + 4 eggs',
          estimatedUsd: 6,
          optional: true,
          plantBasedSwap: 'Skip eggs & top with roasted sweet plantains and avocado',
        },
        {
          name: 'Ripe plantains or favorite protein for stew',
          amountUs: '2 plantains',
          amountMetric: '2 plantains',
          estimatedUsd: 3,
          optional: true,
        },
      ],
      reviews: [
        {
          id: 'KR-WAA-1',
          cookName: 'Maya L.',
          city: 'Brooklyn',
          tierCooked: 'Table Box (Feeds 4–6)',
          rating: 5,
          quote:
            'I could never find real Waakye leaves near my apartment. Opening the box and seeing the sorghum leaves, toasted gari, and real shito felt like magic.',
          dateLabel: '5 days ago',
          firstTimeGhanaianCook: true,
        },
        {
          id: 'KR-WAA-2',
          cookName: 'Yaw B.',
          city: 'Toronto',
          tierCooked: 'Feast Box (Feeds 14–16)',
          rating: 5,
          quote:
            'Made Sunday Waakye brunch for 14 family members with zero bean soaking drama and the Sobolo bonus bottles disappeared first.',
          dateLabel: '2 weeks ago',
        },
      ],
    },
  },

  {
    id: 'KIT-CHICHINGA',
    slug: 'chichinga-fire-box',
    name: 'Chichinga Live-Fire & Kelewele Kit',
    category: 'Meal Kits',
    tagline:
      'Turn any grill or broiler into an Osu night market: roasted peanut-ginger suya crust, kelewele spice paste, Black Shito, and chilled ruby Sobolo.',
    priceUsd: 36,
    servingsOrSize: 'Feeds 4 to 6',
    prepTimeLabel: '30 min active fire',
    timeSavedLabel: 'Saves 1 hr 45 min',
    shelfLife: '6 months in your pantry',
    image: './images/dish-chichinga-fire.jpg',
    whatsInside: [
      '7 oz (200 g) Roasted Peanut-Ginger Chichinga Suya Crust Tin',
      '4.2 oz (120 g) Kelewele Fresh Ginger, Clove & Hwentia Spice Pouch',
      '500 ml Ruby Sobolo Botanical Concentrate bottle (makes 6–8 drinks)',
      '6 oz glass jar Small-Batch Black Shito',
      '24 heavy flat bamboo skewers + two-zone live-fire QR chart',
    ],
    specs: [
      { label: 'Feeds', value: '4–6 people (24 skewers + kelewele + drinks)' },
      { label: 'Just add fresh', value: 'Beef sirloin or mushrooms, red onion, ripe plantains' },
      { label: 'Allergens', value: 'Peanuts (in crust tin); shellfish in separate shito jar' },
      { label: 'Storage', value: '6 months in your pantry, ready for any weekend grill night' },
    ],
    linkedRecipeIds: ['VD-031', 'VD-029', 'VD-035'],
    kitDetails: {
      rating: 5.0,
      reviewCount: 94,
      dietaryTags: ['Grill or Oven Broiler', 'Dairy-Free', 'Includes Zero-Proof Bar'],
      allergensLabel: 'Contains peanuts (Chichinga suya crust). Shellfish/fish live ONLY in separate sealed Black Shito jar.',
      storageBadge: '6 months in your pantry · Ready for patio or oven',
      heatControlNote:
        'Heat selection sets the cayenne/Scotch bonnet ratio in your Chichinga crust and Kelewele spice pouch.',
      tiers: [
        {
          id: 'table',
          label: 'Table Box',
          feedsMin: 4,
          feedsMax: 6,
          feedsLabel: 'Feeds 4–6',
          priceUsd: 36,
          takeoutCompareUsd: 135,
          totalWeightUs: '3.8 lbs',
          totalWeightMetric: '1.7 kg',
          componentMultiplier: 1,
        },
        {
          id: 'gathering',
          label: 'Gathering Box',
          badge: 'Most Popular',
          feedsMin: 8,
          feedsMax: 10,
          feedsLabel: 'Feeds 8–10',
          priceUsd: 62,
          takeoutCompareUsd: 240,
          totalWeightUs: '7.2 lbs',
          totalWeightMetric: '3.3 kg',
          componentMultiplier: 2,
          bonusItems: [BONUS_FEAST_CARDS],
        },
        {
          id: 'feast',
          label: 'Feast Box',
          badge: 'Best Value',
          feedsMin: 14,
          feedsMax: 16,
          feedsLabel: 'Feeds 14–16',
          priceUsd: 89,
          takeoutCompareUsd: 380,
          totalWeightUs: '10.6 lbs',
          totalWeightMetric: '4.8 kg',
          componentMultiplier: 3,
          bonusItems: [BONUS_FEAST_CARDS],
        },
      ],
      components: [
        {
          id: 'chi-crust',
          name: 'Roasted Peanut-Ginger Chichinga Crust',
          role: 'Spice Tin',
          baseCount: 1,
          unitLabel: '7 oz steel spice tin',
          netWeightUs: '7 oz',
          netWeightMetric: '200 g',
          originNote: 'Stone-ground roasted groundnuts, ginger, grains of paradise & smoked paprika',
          shelfStable: true,
        },
        {
          id: 'chi-kelewele',
          name: 'Kelewele Ginger, Clove & Hwentia Spice Pouch',
          role: 'Spice Tin',
          baseCount: 1,
          unitLabel: '4.2 oz marinade pack',
          netWeightUs: '4.2 oz',
          netWeightMetric: '120 g',
          originNote: 'Coats 4–5 ripe plantains in warm aromatic street-food crust',
          shelfStable: true,
        },
        {
          id: 'chi-sobolo',
          name: 'Ruby Sobolo Botanical Concentrate',
          role: 'Botanical Drink',
          baseCount: 1,
          unitLabel: '500 ml glass bottle',
          netWeightUs: '16.9 fl oz',
          netWeightMetric: '500 ml',
          originNote: 'Dilute 1:1 with cold still or sparkling water for 6–8 vibrant drinks',
          shelfStable: true,
        },
        {
          id: 'chi-shito',
          name: 'Small-Batch Mahogany Black Shito',
          role: 'Finishing Sauce',
          baseCount: 1,
          unitLabel: '6 oz glass jar',
          netWeightUs: '6 oz',
          netWeightMetric: '170 g',
          originNote: 'Smoky dipping accompaniment for skewers and crisp kelewele',
          shelfStable: true,
          packedSeparately: true,
        },
        {
          id: 'chi-skewers',
          name: '24 Heavy Flat Bamboo Skewers & Fire Chart',
          role: 'Cook Guide',
          baseCount: 1,
          unitLabel: '24-skewer bundle + QR guide',
          netWeightUs: '24 skewers',
          netWeightMetric: '24 skewers',
          originNote: 'Flat profile prevents meat or mushrooms from spinning over live coals',
          shelfStable: true,
        },
      ],
      freshAdditions: [
        {
          name: 'Beef sirloin, chicken breast, or portobello/king oyster mushrooms',
          amountUs: '2 lbs',
          amountMetric: '900 g',
          estimatedUsd: 14,
          plantBasedSwap: 'Extra-firm pressed tofu & king oyster mushroom medallions',
        },
        {
          name: 'Ripe yellow-spotted plantains (for Kelewele)',
          amountUs: '4 plantains',
          amountMetric: '4 plantains',
          estimatedUsd: 4,
        },
        {
          name: 'Red onion & bell peppers for skewering',
          amountUs: '1 onion + 2 peppers',
          amountMetric: '1 onion + 2 peppers',
          estimatedUsd: 3,
        },
      ],
      reviews: [
        {
          id: 'KR-CHI-1',
          cookName: 'Derrick T.',
          city: 'Atlanta',
          tierCooked: 'Gathering Box (Feeds 8–10)',
          rating: 5,
          quote:
            'Hosted Friday patio night: 48 beef & mushroom skewers, crisp kelewele, and cold sparkling Sobolo on the table in half an hour.',
          dateLabel: '1 week ago',
        },
      ],
    },
  },

  {
    id: 'KIT-REDRED',
    slug: 'red-red-gob3-box',
    name: 'Red Red (Gob3) & Plantain Night Kit',
    category: 'Meal Kits',
    tagline:
      'Naturally 100% plant-based Ghanaian comfort: velvety black-eyed peas simmered in single-origin Volta spiced Zomi palm oil with crisp gari.',
    priceUsd: 27,
    servingsOrSize: 'Feeds 4 to 6',
    prepTimeLabel: '35 min box-to-table',
    timeSavedLabel: 'Saves 1 hr 15 min',
    shelfLife: '12 months in your pantry',
    image: './images/dish-red-red.jpg',
    whatsInside: [
      '16 oz Va Dunu Zomi Red Palm & Tomato Stew Base pouch',
      '14 oz (400 g) quick-cook black-eyed peas',
      '5 oz (150 ml) single-origin Volta Spiced Zomi Finishing Oil',
      '8.8 oz (250 g) medium-coarse toasted cassava Gari',
      'Plantain ripeness & crisp-frying QR cook card',
    ],
    specs: [
      { label: 'Feeds', value: '4–6 people (Table) · 8–10 (Gathering) · 14–16 (Feast)' },
      { label: 'Dietary note', value: 'Naturally 100% plant-based, vegan & gluten-free' },
      { label: 'Just add fresh', value: '3 ripe yellow plantains + optional avocado' },
      { label: 'Storage', value: '12 months in your pantry, no fridge needed' },
    ],
    linkedRecipeIds: ['VD-012'],
    kitDetails: {
      rating: 4.9,
      reviewCount: 87,
      dietaryTags: ['100% Vegan', 'Gluten-Free', 'Nut-Free', '35-Min Weeknight'],
      allergensLabel: 'Top-9 allergen free (no nuts, no dairy, no gluten, no shellfish).',
      storageBadge: '12 months in your pantry · 100% plant-based',
      heatControlNote:
        'Choose Mild for cozy comforting beans, House Medium for classic Accra chop-bar warmth, or Accra Fire with extra Scotch bonnet oil.',
      tiers: [
        {
          id: 'table',
          label: 'Table Box',
          feedsMin: 4,
          feedsMax: 6,
          feedsLabel: 'Feeds 4–6',
          priceUsd: 27,
          takeoutCompareUsd: 98,
          totalWeightUs: '3.6 lbs',
          totalWeightMetric: '1.6 kg',
          componentMultiplier: 1,
        },
        {
          id: 'gathering',
          label: 'Gathering Box',
          badge: 'Most Popular',
          feedsMin: 8,
          feedsMax: 10,
          feedsLabel: 'Feeds 8–10',
          priceUsd: 46,
          takeoutCompareUsd: 185,
          totalWeightUs: '7.1 lbs',
          totalWeightMetric: '3.2 kg',
          componentMultiplier: 2,
          bonusItems: [BONUS_SOBOLO_BOTTLE],
        },
        {
          id: 'feast',
          label: 'Feast Box',
          badge: 'Best Value',
          feedsMin: 14,
          feedsMax: 16,
          feedsLabel: 'Feeds 14–16',
          priceUsd: 68,
          takeoutCompareUsd: 300,
          totalWeightUs: '10.6 lbs',
          totalWeightMetric: '4.8 kg',
          componentMultiplier: 3,
          bonusItems: [
            { ...BONUS_SOBOLO_BOTTLE, baseCount: 2, unitLabel: '500 ml bottles (makes 12 glasses)' },
            BONUS_FEAST_CARDS,
          ],
        },
      ],
      components: [
        {
          id: 'rr-stew',
          name: 'Zomi Red Palm & Tomato Stew Base',
          role: 'Stew Base',
          baseCount: 1,
          unitLabel: '16 oz sealed pouch',
          netWeightUs: '16 oz',
          netWeightMetric: '450 g',
          originNote: 'Slow-fried onion, ginger & sustainably pressed Ghanaian palm oil',
          shelfStable: true,
        },
        {
          id: 'rr-beans',
          name: 'Quick-Cook Ghanaian Black-Eyed Peas',
          role: 'Grain & Starch',
          baseCount: 1,
          unitLabel: '14 oz legume pack',
          netWeightUs: '14 oz',
          netWeightMetric: '400 g',
          originNote: 'Creamy thin-skinned beans that mash effortlessly into velvet gob3',
          shelfStable: true,
        },
        {
          id: 'rr-zomi',
          name: 'Single-Origin Volta Spiced Zomi Oil',
          role: 'Finishing Sauce',
          baseCount: 1,
          unitLabel: '150 ml amber glass bottle',
          netWeightUs: '5 fl oz',
          netWeightMetric: '150 ml',
          originNote: 'Infused with Volta shallots & ginger, drizzled hot over beans & gari',
          shelfStable: true,
        },
        {
          id: 'rr-gari',
          name: 'Medium-Coarse Roasted Cassava Gari',
          role: 'Grain & Starch',
          baseCount: 1,
          unitLabel: '8.8 oz crunch pack',
          netWeightUs: '8.8 oz',
          netWeightMetric: '250 g',
          originNote: 'Adds signature crispy texture across velvety beans',
          shelfStable: true,
        },
        {
          id: 'rr-qr',
          name: 'QR 35-Min Cook Card & Plantain Ripeness Chart',
          role: 'Cook Guide',
          baseCount: 1,
          fixedCount: true,
          unitLabel: 'wipe-clean kitchen card',
          netWeightUs: 'Included',
          netWeightMetric: 'Included',
          originNote: 'Shows exact black-spot ripeness for caramelized sweet plantain',
          shelfStable: true,
        },
      ],
      freshAdditions: [
        {
          name: 'Ripe sweet plantains (yellow with black freckles)',
          amountUs: '3 plantains',
          amountMetric: '3 plantains',
          estimatedUsd: 3,
        },
        {
          name: 'Avocado slices for topping',
          amountUs: '1–2 avocados',
          amountMetric: '1–2 avocados',
          estimatedUsd: 3,
          optional: true,
        },
      ],
      reviews: [
        {
          id: 'KR-RR-1',
          cookName: 'Hannah S.',
          city: 'Berlin',
          tierCooked: 'Table Box (Feeds 4–6)',
          rating: 5,
          quote:
            'The Volta Zomi finishing oil makes the whole kitchen smell incredible. Easily my favorite 35-minute plant-based dinner.',
          dateLabel: '10 days ago',
          firstTimeGhanaianCook: true,
        },
      ],
    },
  },

  {
    id: 'KIT-BANKU',
    slug: 'banku-tilapia-box',
    name: 'Banku & Coastal Grill Kit',
    category: 'Meal Kits',
    tagline:
      'Skip 3 days of fermentation. Lump-proof fermented corn & cassava Banku mix paired with coastal kpakpo fish marinade, Black Shito, and Sobolo.',
    priceUsd: 32,
    servingsOrSize: 'Feeds 4 to 6',
    prepTimeLabel: '40 min box-to-table',
    timeSavedLabel: 'Saves 3 days fermentation',
    shelfLife: '10 months in your pantry',
    image: './images/dish-banku-tilapia.jpg',
    whatsInside: [
      '2.2 lb (1 kg) House-Blended Fermented Corn & Cassava Banku Mix',
      '5.3 oz (150 g) Coastal Ginger, Aniseed & Kpakpo Fish Marinade Paste',
      '6 oz glass jar Small-Batch Black Shito',
      '500 ml Ruby Sobolo Botanical Concentrate bottle',
      'Lump-proof Banku driving & fish scoring QR card',
    ],
    specs: [
      { label: 'Feeds', value: '4–6 people (Table) · 8–10 (Gathering) · 14–16 (Feast)' },
      { label: 'Just add fresh', value: 'Whole tilapia or snapper, fresh lime & tomatoes' },
      { label: 'Texture guarantee', value: 'Pre-balanced 2:1 fermented corn-to-cassava ratio' },
      { label: 'Storage', value: '10 months in your pantry, no fridge needed' },
    ],
    linkedRecipeIds: ['VD-015', 'VD-032', 'VD-004'],
    kitDetails: {
      rating: 4.9,
      reviewCount: 73,
      dietaryTags: ['Gluten-Free', 'Dairy-Free', 'Includes Zero-Proof Bar'],
      allergensLabel: 'Banku mix & herb marinade are allergen-free. Shellfish/fish live ONLY in separate Black Shito jar.',
      storageBadge: '10 months in your pantry · Authentic coastal tang',
      heatControlNote:
        'Your green coastal marinade arrives bright and fragrant; heat choice tunes the green pepper paste & Black Shito jar.',
      tiers: [
        {
          id: 'table',
          label: 'Table Box',
          feedsMin: 4,
          feedsMax: 6,
          feedsLabel: 'Feeds 4–6',
          priceUsd: 32,
          takeoutCompareUsd: 130,
          totalWeightUs: '4.5 lbs',
          totalWeightMetric: '2.0 kg',
          componentMultiplier: 1,
        },
        {
          id: 'gathering',
          label: 'Gathering Box',
          badge: 'Most Popular',
          feedsMin: 8,
          feedsMax: 10,
          feedsLabel: 'Feeds 8–10',
          priceUsd: 54,
          takeoutCompareUsd: 235,
          totalWeightUs: '8.7 lbs',
          totalWeightMetric: '3.9 kg',
          componentMultiplier: 2,
          bonusItems: [BONUS_FEAST_CARDS],
        },
        {
          id: 'feast',
          label: 'Feast Box',
          badge: 'Best Value',
          feedsMin: 14,
          feedsMax: 16,
          feedsLabel: 'Feeds 14–16',
          priceUsd: 79,
          takeoutCompareUsd: 365,
          totalWeightUs: '12.9 lbs',
          totalWeightMetric: '5.8 kg',
          componentMultiplier: 3,
          bonusItems: [BONUS_FEAST_CARDS],
        },
      ],
      components: [
        {
          id: 'bnk-flour',
          name: 'Calibrated Fermented Corn & Cassava Banku Mix',
          role: 'Grain & Starch',
          baseCount: 1,
          unitLabel: '2.2 lb house-blended bag',
          netWeightUs: '2.2 lbs',
          netWeightMetric: '1 kg',
          originNote: 'Sun-dried fermented white maize & cassava for authentic sour Ga tang',
          shelfStable: true,
        },
        {
          id: 'bnk-rub',
          name: 'Coastal Ginger, Aniseed & Kpakpo Fish Marinade',
          role: 'Stew Base',
          baseCount: 1,
          unitLabel: '5.3 oz marinade jar',
          netWeightUs: '5.3 oz',
          netWeightMetric: '150 g',
          originNote: 'Rub directly into scored fish pockets for crispy blistered skin',
          shelfStable: true,
        },
        {
          id: 'bnk-shito',
          name: 'Small-Batch Mahogany Black Shito',
          role: 'Finishing Sauce',
          baseCount: 1,
          unitLabel: '6 oz glass jar',
          netWeightUs: '6 oz',
          netWeightMetric: '170 g',
          originNote: 'Essential dark pepper pairing for coastal Banku & grilled fish',
          shelfStable: true,
          packedSeparately: true,
        },
        {
          id: 'bnk-sobolo',
          name: 'Ruby Sobolo Botanical Concentrate',
          role: 'Botanical Drink',
          baseCount: 1,
          unitLabel: '500 ml glass bottle',
          netWeightUs: '16.9 fl oz',
          netWeightMetric: '500 ml',
          originNote: 'Cools the palate alongside hot grilled tilapia & kpakpo pepper',
          shelfStable: true,
        },
        {
          id: 'bnk-qr',
          name: 'QR Lump-Proof Banku & Grill Guide',
          role: 'Cook Guide',
          baseCount: 1,
          fixedCount: true,
          unitLabel: 'wipe-clean kitchen card',
          netWeightUs: 'Included',
          netWeightMetric: 'Included',
          originNote: 'Exact cold-water slurry ratio + wrist-driving cues for satin Banku',
          shelfStable: true,
        },
      ],
      freshAdditions: [
        {
          name: 'Whole cleaned tilapia or red snapper (or firm sea bass fillets)',
          amountUs: '2 whole fish (~3 lbs)',
          amountMetric: '2 whole fish (~1.4 kg)',
          estimatedUsd: 14,
          plantBasedSwap: 'Whole scored king oyster mushrooms or roasted eggplant steaks',
        },
        {
          name: 'Fresh tomatoes, red onion & lime (for raw green/red pepper side)',
          amountUs: '2 tomatoes + 1 onion + 2 limes',
          amountMetric: '2 tomatoes + 1 onion + 2 limes',
          estimatedUsd: 4,
        },
      ],
      reviews: [
        {
          id: 'KR-BNK-1',
          cookName: 'Chloe & Kweku W.',
          city: 'Sydney',
          tierCooked: 'Table Box (Feeds 4–6)',
          rating: 5,
          quote:
            'Grilled fresh Sydney snapper with the herb marinade and drove silky Banku on the first try with zero lumps!',
          dateLabel: '2 weeks ago',
        },
      ],
    },
  },

  {
    id: 'KIT-SOUPS',
    slug: 'sunday-soup-fufu-box',
    name: 'Sunday Soup & Fufu Double-Pot Kit',
    category: 'Meal Kits',
    tagline:
      'Cook BOTH Ghana’s iconic Sunday soups from one heritage box: Abenkwan Palm-Nut Soup AND Nkatenkwan Groundnut Soup with whole prekese pods and Fufu/Omo Tuo.',
    priceUsd: 39,
    servingsOrSize: 'Feeds 6 to 8 (2 full pots)',
    prepTimeLabel: '65 min box-to-table',
    timeSavedLabel: 'Eliminates palm fruit pounding',
    shelfLife: '12 months in your pantry',
    image: './images/dish-soups-fufu.jpg',
    whatsInside: [
      '28 oz (800 g) strained Ghanaian Palm Fruit Cream concentrate (Pot 1: Abenkwan)',
      '12.3 oz (350 g) 100% Roasted Unsweetened Groundnut Paste (Pot 2: Nkatenkwan)',
      '3 whole aromatic Prekese pods + smoked seasoning sachet',
      '1.1 lb (500 g) Plantain-Cassava Fufu Flour + 1.1 lb Jasmine Omo Tuo pack',
      'Double-pot Sunday timing QR cook card',
    ],
    specs: [
      { label: 'Feeds', value: '6–8 people (Table · 2 pots) · 10–12 (Gathering) · 16–20 (Feast)' },
      { label: 'Just add fresh', value: 'Chicken, goat, or mushrooms + plum tomatoes & onion' },
      { label: 'Allergens', value: 'Peanuts (groundnut jar); shellfish in optional separate sachet' },
      { label: 'Storage', value: '12 months in your pantry; cook both pots Sunday or save one for later' },
    ],
    linkedRecipeIds: ['VD-025', 'VD-024', 'VD-018', 'VD-019'],
    kitDetails: {
      rating: 5.0,
      reviewCount: 109,
      dietaryTags: ['2 Full Soup Pots', 'Gluten-Free', 'Vegan-Adaptable', 'Zero Refrigeration'],
      allergensLabel: 'Contains peanuts (separate roasted groundnut jar). Optional dried shrimp sachet packed separately.',
      storageBadge: '12 months in your pantry · Cook 1 pot now & 1 next Sunday',
      heatControlNote:
        'Both soup bases arrive mild and richly aromatic. Drop whole Scotch bonnet peppers or the included chile sachet during simmer to taste.',
      tiers: [
        {
          id: 'table',
          label: 'Table Box',
          feedsMin: 6,
          feedsMax: 8,
          feedsLabel: 'Feeds 6–8',
          priceUsd: 39,
          takeoutCompareUsd: 148,
          totalWeightUs: '5.5 lbs',
          totalWeightMetric: '2.5 kg',
          componentMultiplier: 1,
        },
        {
          id: 'gathering',
          label: 'Gathering Box',
          badge: 'Most Popular',
          feedsMin: 10,
          feedsMax: 12,
          feedsLabel: 'Feeds 10–12',
          priceUsd: 64,
          takeoutCompareUsd: 250,
          totalWeightUs: '10.6 lbs',
          totalWeightMetric: '4.8 kg',
          componentMultiplier: 2,
          bonusItems: [BONUS_SOBOLO_BOTTLE],
        },
        {
          id: 'feast',
          label: 'Feast Box',
          badge: 'Best Value',
          feedsMin: 16,
          feedsMax: 20,
          feedsLabel: 'Feeds 16–20',
          priceUsd: 92,
          takeoutCompareUsd: 395,
          totalWeightUs: '15.8 lbs',
          totalWeightMetric: '7.2 kg',
          componentMultiplier: 3,
          bonusItems: [
            { ...BONUS_SOBOLO_BOTTLE, baseCount: 2, unitLabel: '500 ml bottles (makes 12 glasses)' },
            BONUS_FEAST_CARDS,
          ],
        },
      ],
      components: [
        {
          id: 'soup-palm',
          name: 'Strained Ghanaian Palm Fruit Cream (Abenkwan)',
          role: 'Stew Base',
          baseCount: 1,
          unitLabel: '28 oz heritage tin',
          netWeightUs: '28 oz',
          netWeightMetric: '800 g',
          originNote: 'Single-origin Ghanaian palm nut extract with zero pounding or straining',
          shelfStable: true,
        },
        {
          id: 'soup-groundnut',
          name: '100% Roasted Unsweetened Groundnut Paste (Nkatenkwan)',
          role: 'Stew Base',
          baseCount: 1,
          unitLabel: '12.3 oz glass jar',
          netWeightUs: '12.3 oz',
          netWeightMetric: '350 g',
          originNote: 'Dark-roasted zero-sugar peanut paste that blooms clean oil on simmer',
          shelfStable: true,
        },
        {
          id: 'soup-prekese',
          name: 'Whole Aromatic Prekese Pods & Umami Sachet',
          role: 'Spice Tin',
          baseCount: 1,
          unitLabel: '3 whole pods + optional shrimp sachet',
          netWeightUs: '2.5 oz',
          netWeightMetric: '70 g',
          originNote: 'Signature caramel-woody Ghanaian Sunday soup perfume',
          shelfStable: true,
          packedSeparately: true,
        },
        {
          id: 'soup-fufu',
          name: 'Plantain-Cassava Fufu Flour & Jasmine Omo Tuo Duo',
          role: 'Grain & Starch',
          baseCount: 1,
          unitLabel: 'dual 500 g starch packs',
          netWeightUs: '2.2 lbs total',
          netWeightMetric: '1 kg total',
          originNote: 'Make bouncy stove-top Fufu for Pot 1 and velvety rice balls for Pot 2',
          shelfStable: true,
        },
        {
          id: 'soup-qr',
          name: 'QR Double-Pot Sunday Cook Guide',
          role: 'Cook Guide',
          baseCount: 1,
          fixedCount: true,
          unitLabel: 'wipe-clean kitchen card',
          netWeightUs: 'Included',
          netWeightMetric: 'Included',
          originNote: 'Cook both soups for a Sunday spread, or split across two weekends',
          shelfStable: true,
        },
      ],
      freshAdditions: [
        {
          name: 'Bone-in chicken, goat meat, or smoked fish / mushrooms',
          amountUs: '2–2.5 lbs',
          amountMetric: '900 g – 1.1 kg',
          estimatedUsd: 12,
          plantBasedSwap: 'Maitake mushrooms, jackfruit, or roasted aubergine',
        },
        {
          name: 'Fresh plum tomatoes, onion & fresh ginger root',
          amountUs: '4 tomatoes + 2 onions + 2 in ginger',
          amountMetric: '4 tomatoes + 2 onions + 5 cm ginger',
          estimatedUsd: 4,
        },
      ],
      reviews: [
        {
          id: 'KR-SOU-1',
          cookName: 'Abena & Marcus D.',
          city: 'Chicago',
          tierCooked: 'Table Box (Feeds 6–8)',
          rating: 5,
          quote:
            'Real whole prekese pods AND zero-sugar Ghanaian peanut paste in one $39 box. We cooked Palm-Nut Soup this Sunday and saved Groundnut Soup + Omo Tuo for next weekend!',
          dateLabel: '4 days ago',
        },
        {
          id: 'KR-SOU-2',
          cookName: 'Tunde O.',
          city: 'London',
          tierCooked: 'Gathering Box (Feeds 10–12)',
          rating: 5,
          quote:
            'Finally knew exactly what was inside before ordering. Fed 11 people with rich, glossy oil-topped soup.',
          dateLabel: '3 weeks ago',
          firstTimeGhanaianCook: true,
        },
      ],
    },
  },

  // ========================================================
  // SIGNATURE PANTRY FOUNDATIONS
  // ========================================================
  {
    id: 'PANTRY-STEW',
    slug: 'tomato-stew-base-pouch',
    name: 'Va Dunu Tomato Stew Base (32 oz)',
    category: 'Pantry Bases',
    tagline:
      'Slow-fried onion, ginger, Scotch bonnet, and brick-red tomato reduction. The slow-simmered heart behind Jollof, Egg Stew, and Gari Foto.',
    priceUsd: 16,
    servingsOrSize: '32 oz (4 cups) · Powers 2 full meals (8–10 servings)',
    shelfLife: '12 months sealed / 5 days opened',
    image: './images/dish-tomato-stew-base.jpg',
    whatsInside: [
      'Plum tomatoes, sweet red bell peppers, caramelized onions, fresh ginger, garlic, Scotch bonnet, bay leaf, neutral oil',
      'Zero preservatives, zero artificial bouillon',
    ],
    specs: [
      { label: 'Downstream uses', value: 'Party Jollof, Corned Beef Stew, Gari Foto, Egg Stew' },
      { label: 'Heat', value: 'House Medium' },
    ],
    linkedRecipeIds: ['VD-003', 'VD-009', 'VD-014', 'VD-043'],
  },
  {
    id: 'PANTRY-SHITO',
    slug: 'small-batch-black-shito',
    name: 'Small-Batch Mahogany Black Shito (12 oz)',
    category: 'Pantry Bases',
    tagline:
      'Two-hour slow-fried onion, dried shrimp, smoked herring, ginger, and Scotch bonnet pepper condiment, pasteurized and lab-validated.',
    priceUsd: 15,
    servingsOrSize: '12 oz glass jar · 24 servings',
    shelfLife: '18 months sealed / refrigerate after opening',
    image: './images/dish-black-shito.jpg',
    whatsInside: [
      'Caramelized onions, dried West African shrimp, smoked herring, ginger, garlic, Scotch bonnet, tomato paste, black pepper',
    ],
    specs: [
      { label: 'Safety standard', value: 'Commercial pH & water-activity validated' },
      { label: 'Pairing', value: 'Waakye, Jollof, Banku, Kenkey, Grilled Fish, Eggs' },
    ],
    linkedRecipeIds: ['VD-001', 'VD-010', 'VD-009'],
  },
  {
    id: 'PANTRY-SOBOLO',
    slug: 'ruby-sobolo-concentrate',
    name: 'Ruby Sobolo Botanical Concentrate (750 ml)',
    category: 'Pantry Bases',
    tagline:
      'Off-heat steeped Hibiscus sabdariffa, cold-pressed fresh ginger, roasted pineapple peel, cloves, and crushed hwentia. Makes 12+ drinks.',
    priceUsd: 17,
    servingsOrSize: '750 ml glass bottle · Dilutes 1:1 (12+ drinks)',
    shelfLife: '12 months sealed / 7 days chilled',
    image: './images/dish-sobolo-bar.jpg',
    whatsInside: [
      'Food-grade hibiscus calyces, fresh ginger juice, pineapple infusion, whole cloves, hwentia pods, organic cane sugar, lime',
    ],
    specs: [
      { label: 'Zero-proof ratio', value: '1 part concentrate + 1 part chilled still or sparkling water' },
      { label: 'Bar use', value: 'Powers Va Dunu Sobolo Margarita' },
    ],
    linkedRecipeIds: ['VD-008', 'VD-035', 'VD-036'],
  },
  {
    id: 'PANTRY-ZOMI',
    slug: 'volta-zomi-palm-oil',
    name: 'Volta Single-Origin Spiced Zomi Oil (500 ml)',
    category: 'Pantry Bases',
    tagline:
      'Traceable, sustainably harvested Ghanaian unrefined red palm oil gently infused with Volta shallots and fresh ginger.',
    priceUsd: 18,
    servingsOrSize: '500 ml UV-shielded amber bottle · ~20 dishes',
    shelfLife: '18 months cool pantry',
    image: './images/dish-kontomire-ampesi.jpg',
    whatsInside: [
      '100% smallholder-pressed Ghanaian red palm oil infused with shallots, ginger, and sea salt',
    ],
    specs: [
      { label: 'Origin', value: 'Volta & Eastern Region smallholder cooperatives' },
      { label: 'Ideal for', value: 'Red Red, Kontomire, Fetri Detsi, Garden-Egg Stew, Etor' },
    ],
    linkedRecipeIds: ['VD-012', 'VD-026', 'VD-027', 'VD-022'],
  },
  {
    id: 'PANTRY-SPICEVAULT',
    slug: 'ghana-botanical-spice-vault',
    name: 'Ghana Botanical Spice Vault (4-Tin Set)',
    category: 'Pantry Bases',
    tagline:
      'The four unmistakable aromas missing from standard supermarkets: whole Prekese, smoked Hwentia, Famwisa Grains of Paradise, and cured Dawadawa.',
    priceUsd: 28,
    servingsOrSize: '4 airtight steel tins (240 g total · 40+ pots)',
    shelfLife: '18 months airtight',
    image: './images/dish-shito-foundations.jpg',
    whatsInside: [
      'Whole Ghanaian Prekese pods (Tetrapleura tetraptera)',
      'Smoked Hwentia pods (Xylopia aethiopica)',
      'Whole Grains of Paradise (Aframomum melegueta)',
      'Sealed Northern Ghanaian Dawadawa seasoning',
    ],
    specs: [
      { label: 'Unlocks', value: 'Palm-Nut Soup, Kelewele, Sobolo, Ayoyo, Red Snapper, Smoke in the Garden' },
      { label: 'Packaging', value: 'Stackable matte-black aroma-lock tins' },
    ],
    linkedRecipeIds: ['VD-025', 'VD-006', 'VD-033', 'VD-041', 'VD-037'],
  },

  // ========================================================
  // SIGNATURE COOKWARE & HARDWARE (COMPATIBILITY FOR RECIPE & HOME LINKS)
  // ========================================================
  {
    id: 'GEAR-DUTCHOVEN',
    slug: 'jollof-dutch-oven',
    name: 'Va Dunu Wide-Floor Jollof Dutch Oven (7.5 qt)',
    category: 'Cookware',
    tagline:
      'Engineered with an extra-wide 12-inch enameled cast-iron floor and precision steam-lock lid so party jollof never clumps or scorches.',
    priceUsd: 185,
    servingsOrSize: '7.5 quart · Induction, gas, oven & open coals to 500°F',
    shelfLife: 'Lifetime heirloom warranty',
    image: './images/dish-party-jollof.jpg',
    whatsInside: [
      '7.5 qt Matte Volta-Black enameled cast-iron wide Dutch oven',
      'Self-basting steam-ring lid with brass-finish knob',
      'Silicone heat-safe grip sleeves + engraved liquid-ratio guide',
    ],
    specs: [
      { label: 'Batch capacity', value: 'Up to 1.5 kg dry rice (16 servings of Party Jollof)' },
      { label: 'Thermal mass', value: '5.8 kg precision-cast iron prevents scorching tomato paste' },
    ],
    linkedRecipeIds: ['VD-009', 'VD-001', 'VD-003', 'VD-044'],
  },
  {
    id: 'GEAR-ASANKA',
    slug: 'artisan-asanka-tapoli-set',
    name: 'Volta Ribbed Earthenware Asanka & Tapoli Set',
    category: 'Cookware',
    tagline:
      'Hand-thrown Ghanaian volcanic clay grinding and serving vessel fired dark for raw kpakpo shito, ceremonial etor, and steaming soups.',
    priceUsd: 68,
    servingsOrSize: '10-inch ribbed bowl + carved hardwood tapoli pestle',
    shelfLife: 'Kiln-cured earthenware',
    image: './images/dish-soups-fufu.jpg',
    whatsInside: [
      'Hand-thrown ribbed clay Asanka mortar & serving bowl',
      'Turned West African hardwood Tapoli grinding pestle',
      'Woven heat-protection trivet + clay seasoning instructions',
    ],
    specs: [
      { label: 'Craft origin', value: 'Made with Ghanaian ceramic artisans (Kpando & Pankrono)' },
      { label: 'Use', value: 'Grind kpakpo shito, mash garden eggs & etor, serve fufu & soups hot' },
    ],
    linkedRecipeIds: ['VD-004', 'VD-022', 'VD-025', 'VD-028'],
  },
  {
    id: 'GEAR-FIREKIT',
    slug: 'two-zone-fire-grill-kit',
    name: 'Two-Zone Chichinga & Whole Fish Fire Kit',
    category: 'Cookware',
    tagline:
      'Heavy stainless hinged tilapia grill baskets, 12 flat anti-spin chichinga skewers, silicone basting brush, and instant-read probe.',
    priceUsd: 94,
    servingsOrSize: '16-piece stainless steel outdoor grill kit',
    shelfLife: 'Commercial 304 stainless steel',
    image: './images/dish-banku-tilapia.jpg',
    whatsInside: [
      '2 heavy hinged whole-fish grilling baskets (fits 2.5 lb snapper or tilapia)',
      '12 flat wide stainless steel chichinga skewers (prevents spinning)',
      '1-second waterproof instant-read meat & fish thermometer',
      'Color-coded Raw (Red) and Cooked (Forest) stainless tongs',
    ],
    specs: [
      { label: 'Food safety', value: 'Color-coded tongs eliminate raw-to-cooked cross-contamination' },
      { label: 'Ideal for', value: 'Whole Grilled Tilapia, Red Snapper, Chichinga, Grilled Chicken' },
    ],
    linkedRecipeIds: ['VD-031', 'VD-032', 'VD-033', 'VD-034'],
  },
  {
    id: 'GEAR-BANKUTA',
    slug: 'banku-ta-paddle-and-rack',
    name: 'Banku Ta Hardwood Paddle & Crisp-Fry Rack Set',
    category: 'Cookware',
    tagline:
      'Broad-blade carved hardwood paddle built for lump-free Banku, Akple, and TZ, paired with a commercial wire-rack plantain crisping tray.',
    priceUsd: 46,
    servingsOrSize: '16-inch hardwood paddle + half-sheet stainless rack',
    shelfLife: 'Solid oiled hardwood & 304 steel',
    image: './images/dish-fetri-akple.jpg',
    whatsInside: [
      '16-inch broad beveled Banku Ta / Akple Ta hardwood driving paddle',
      'Commercial half-sheet pan + raised airflow wire rack for kelewele & bofrot',
    ],
    specs: [
      { label: 'Ergonomics', value: 'Flat bevel presses corn dough smooth cleanly against pot walls' },
      { label: 'Crisping', value: 'Eliminates soggy paper-towel steaming on kelewele & fried plantain' },
    ],
    linkedRecipeIds: ['VD-015', 'VD-016', 'VD-021', 'VD-029', 'VD-030'],
  },
  {
    id: 'GEAR-KNIFE',
    slug: 'volta-damascus-chef-knife',
    name: 'FORGE 05: Volta Damascus Chef Knife (8 in)',
    category: 'Cookware',
    tagline:
      '67-layer hammered Damascus with a VG-10 core (60–61 HRC), satin brass bolster, and contoured African wenge handle built for kontomire chiffonade, shallots, and scotch bonnet prep.',
    priceUsd: 148,
    servingsOrSize: '8 in blade · 215 g balanced pinch grip',
    shelfLife: 'Lifetime blade warranty + magnetic walnut guard',
    image: './images/forge-chef-knife.jpg',
    whatsInside: [
      '8 in 67-layer VG-10 Damascus chef knife with brass bolster',
      'Magnetic solid walnut blade guard',
      'Microfibre polishing cloth + edge-care card',
    ],
    specs: [
      { label: 'Steel & edge', value: 'VG-10 core at 60–61 HRC, 15° per-side laser bevel' },
      { label: 'Ideal for', value: 'Kontomire ribbons, shito shallots, plantain diagonal cuts, tilapia prep' },
    ],
    linkedRecipeIds: ['VD-009', 'VD-025', 'VD-029'],
  },
  {
    id: 'GEAR-BOARD',
    slug: 'end-grain-iroko-walnut-board',
    name: 'FORGE 06: End-Grain Iroko & Walnut Cutting Board',
    category: 'Cookware',
    tagline:
      'Heavy 2.25-inch self-healing end-grain checkerboard crafted from West African iroko and dark walnut, with deep juice groove and recessed carry grips.',
    priceUsd: 128,
    servingsOrSize: '18 × 12 × 2.25 in · 4.3 kg solid end-grain',
    shelfLife: '10-year no-crack heirloom warranty',
    image: './images/forge-cutting-board.jpg',
    whatsInside: [
      '2.25 in end-grain iroko & walnut checkerboard cutting board',
      'Deep perimeter juice channel + recessed side finger grips',
      'Va Dunu Forge board butter tin (beeswax & mineral oil)',
    ],
    specs: [
      { label: 'Edge care', value: 'End-grain wood fibres part cleanly and close around fine knife edges' },
      { label: 'Stability', value: '4.3 kg kiln-dried mass with non-slip feet stays locked during chopping' },
    ],
    linkedRecipeIds: ['VD-031', 'VD-025', 'VD-009'],
  },
];

export const PRODUCT_BY_ID: Record<string, StoreProduct> = Object.fromEntries(
  STORE_PRODUCTS.map((p) => [p.id, p])
);

export const MEAL_KITS: StoreProduct[] = STORE_PRODUCTS.filter((p) => p.category === 'Meal Kits');
export const PANTRY_BASES: StoreProduct[] = STORE_PRODUCTS.filter((p) => p.category === 'Pantry Bases');

// ========================================================
// PURE MEAL KIT SCALING, MONTHLY CLUB & 3-BOX BUNDLE HELPERS
// ========================================================

export const MONTHLY_CLUB_DISCOUNT_PCT = 12;
export const THREE_BOX_BUNDLE_DISCOUNT_PCT = 15;

export function getKitTier(product: StoreProduct, sizeId: KitBoxSizeId = 'table'): KitBoxTier {
  const tiers = product.kitDetails?.tiers;
  if (!tiers || tiers.length === 0) {
    return {
      id: 'table',
      label: 'Table Box',
      feedsMin: 4,
      feedsMax: 6,
      feedsLabel: 'Feeds 4–6',
      priceUsd: product.priceUsd,
      takeoutCompareUsd: Math.round(product.priceUsd * 3.5),
      totalWeightUs: '4.2 lbs',
      totalWeightMetric: '1.9 kg',
      componentMultiplier: 1,
    };
  }
  return tiers.find((t) => t.id === sizeId) || tiers[0];
}

export interface ScaledBoxComponent {
  item: BoxComponentItem;
  count: number;
  isBonus: boolean;
  displayQtyLabel: string;
}

export function getScaledKitComponents(
  product: StoreProduct,
  sizeId: KitBoxSizeId = 'table'
): ScaledBoxComponent[] {
  const details = product.kitDetails;
  if (!details) return [];
  const tier = getKitTier(product, sizeId);

  const scaledBase: ScaledBoxComponent[] = details.components.map((item) => {
    const count = item.fixedCount ? item.baseCount : item.baseCount * tier.componentMultiplier;
    return {
      item,
      count,
      isBonus: false,
      displayQtyLabel: `${count} × ${item.unitLabel}`,
    };
  });

  const bonus: ScaledBoxComponent[] = (tier.bonusItems || []).map((item) => ({
    item,
    count: item.baseCount,
    isBonus: true,
    displayQtyLabel: `${item.baseCount} × ${item.unitLabel}`,
  }));

  return [...scaledBase, ...bonus];
}

export function computeKitPriceUsd(tierPriceUsd: number, cadence: KitPurchaseCadence): number {
  if (cadence === 'monthly') {
    return Math.round(tierPriceUsd * (1 - MONTHLY_CLUB_DISCOUNT_PCT / 100));
  }
  return tierPriceUsd;
}

export function computePerPlateUsd(priceUsd: number, tier: KitBoxTier): number {
  const avgPlates = (tier.feedsMin + tier.feedsMax) / 2;
  return Number((priceUsd / Math.max(1, avgPlates)).toFixed(2));
}

export function computeFreshEstimateUsd(product: StoreProduct, sizeId: KitBoxSizeId = 'table'): number {
  const details = product.kitDetails;
  if (!details) return 0;
  const tier = getKitTier(product, sizeId);
  const baseRequired = details.freshAdditions
    .filter((f) => !f.optional)
    .reduce((sum, f) => sum + f.estimatedUsd, 0);
  const fallbackAll = details.freshAdditions.reduce((sum, f) => sum + f.estimatedUsd, 0);
  const base = baseRequired > 0 ? baseRequired : fallbackAll;
  return Math.round(base * tier.componentMultiplier);
}

export interface ThreeBoxBundleSummary {
  count: number;
  targetCount: 3;
  isComplete: boolean;
  retailTotalUsd: number;
  bundlePriceUsd: number;
  savingsUsd: number;
  discountPct: number;
  freeShippingUnlocked: boolean;
  totalFeedsMin: number;
  totalFeedsMax: number;
}

export function computeThreeBoxBundle(
  kitIds: string[],
  sizeId: KitBoxSizeId = 'table'
): ThreeBoxBundleSummary {
  const selected = kitIds
    .slice(0, 3)
    .map((id) => PRODUCT_BY_ID[id])
    .filter((p): p is StoreProduct => Boolean(p));

  const retailTotalUsd = selected.reduce((sum, p) => sum + getKitTier(p, sizeId).priceUsd, 0);
  const totalFeedsMin = selected.reduce((sum, p) => sum + getKitTier(p, sizeId).feedsMin, 0);
  const totalFeedsMax = selected.reduce((sum, p) => sum + getKitTier(p, sizeId).feedsMax, 0);
  const isComplete = selected.length === 3;
  const bundlePriceUsd = isComplete
    ? Math.round(retailTotalUsd * (1 - THREE_BOX_BUNDLE_DISCOUNT_PCT / 100))
    : retailTotalUsd;

  return {
    count: selected.length,
    targetCount: 3,
    isComplete,
    retailTotalUsd,
    bundlePriceUsd,
    savingsUsd: Math.max(0, retailTotalUsd - bundlePriceUsd),
    discountPct: THREE_BOX_BUNDLE_DISCOUNT_PCT,
    freeShippingUnlocked: isComplete,
    totalFeedsMin,
    totalFeedsMax,
  };
}
