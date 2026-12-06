export interface PrincipleItem { id: string; title: string; description: string; }

export const VA_DUNU_PRINCIPLES: PrincipleItem[] = [
  {
    id: 'VD-P001',
    title: 'Food is welcome',
    description:
      'Begin by making people feel received, not by displaying what the host accomplished.',
  },
  {
    id: 'VD-P002',
    title: 'Generosity needs structure',
    description:
      'Abundance is planned through portions, holding, serving vessels, and leftovers rather than adding random dishes.',
  },
  {
    id: 'VD-P003',
    title: 'The host must remain present',
    description:
      'A menu that traps the host in the kitchen is operationally broken.',
  },
  {
    id: 'VD-P004',
    title: 'One live-fire hero',
    description:
      'Only one item should demand continuous high-attention grilling near service.',
  },
  {
    id: 'VD-P005',
    title: 'Freshness on every plate',
    description:
      'Rich food needs something crisp, green, acidic, or freshly cut.',
  },
  {
    id: 'VD-P006',
    title: 'Heat needs relief',
    description:
      'Pepper should create appetite, not exhaust the palate.',
  },
  {
    id: 'VD-P007',
    title: 'Condiments tune the meal',
    description:
      'Offer enough choice for adjustment, but rarely more than three condiments.',
  },
  {
    id: 'VD-P008',
    title: 'Make-ahead is hospitality',
    description:
      'Early preparation creates time to welcome guests calmly.',
  },
  {
    id: 'VD-P009',
    title: 'Eighty percent ready',
    description:
      'Thirty minutes before arrival, the meal should be substantially complete.',
  },
  {
    id: 'VD-P010',
    title: 'A clear anchor steadies the menu',
    description:
      'Choose the rice, yam, plantain, kenkey, banku, or beans base before adding supporting dishes.',
  },
  {
    id: 'VD-P011',
    title: 'Every dish needs a role',
    description:
      'Anchor, hero, balance, condiment, welcome, dessert, or drink; otherwise remove it.',
  },
  {
    id: 'VD-P012',
    title: 'Do not confuse complexity with care',
    description:
      'The simplest menu that feels generous is often the better one.',
  },
  {
    id: 'VD-P013',
    title: 'Taste at transitions',
    description:
      'Taste after the aromatics, after the tomato, before the starch, and before service.',
  },
  {
    id: 'VD-P014',
    title: 'Use sensory checkpoints',
    description:
      'Time is guidance; color, aroma, texture, and sound determine readiness.',
  },
  {
    id: 'VD-P015',
    title: 'Plan tomorrow’s meal',
    description:
      'Leftovers are an intended second service, not evidence of failure.',
  },
  {
    id: 'VD-P016',
    title: 'Children can own part of the table',
    description:
      'Give younger cooks a defined, real responsibility rather than ceremonial participation.',
  },
  {
    id: 'VD-P017',
    title: 'Adapt honestly',
    description:
      'Substitution is welcome when it is named and the consequence is explained.',
  },
  {
    id: 'VD-P018',
    title: 'Protect the defining character',
    description:
      'Modernize presentation or kitchen flow without erasing the dish’s essential taste and structure.',
  },
  {
    id: 'VD-P019',
    title: 'Record what happened',
    description:
      'A good meal becomes a system only when quantities, timing, and failures are captured.',
  },
  {
    id: 'VD-P020',
    title: 'Gather often',
    description:
      'The system succeeds when it makes shared meals easier to repeat.',
  },
];

export type EquipmentMonetizationPath = 'essential' | 'affiliate';

export interface EquipmentAffiliateOffer {
  retailer: string;
  label: string;
  url: string;
  programNote: string;
  commissionNote: string;
}

export interface KitchenEquipmentItem {
  id: string;
  slot: string;
  name: string;
  purpose: string;
  monetization: EquipmentMonetizationPath;
  recommendedProduct: string;
  priceRangeLabel: string;
  economicsNote: string;
  whyItEarnsItsPlace: string;
  affiliateOffers?: EquipmentAffiliateOffer[];
}

export const EQUIPMENT_FTC_DISCLOSURE =
  'Disclosure: Links marked "Paid link" are affiliate links (including Amazon Associates Kitchen and specialty kitchen retailers). As an Amazon Associate, Va Dunu earns from qualifying purchases at no extra cost to you.';

/**
 * Build an Amazon Associates Kitchen-category URL (4.50% Kitchen rate vs. 3.00% Home)
 * using an env-configurable associate tag.
 */
export function buildAmazonKitchenAffiliateUrl(query: string, associateTag = 'vadunu-20'): string {
  const params = new URLSearchParams({
    k: query,
    i: 'kitchen',
    tag: associateTag,
  });
  return `https://www.amazon.com/s?${params.toString()}`;
}

export function resolveEquipmentAffiliateUrl(url: string, associateTag?: string): string {
  if (!associateTag || !url.includes('amazon.com')) return url;
  return url.replace(/([?&]tag=)[^&]+/, `$1${encodeURIComponent(associateTag)}`);
}

export const KITCHEN_EQUIPMENT: KitchenEquipmentItem[] = [
  // ========================================================
  // BRAND-AGNOSTIC ESSENTIAL COOKWARE & TRADITIONAL TOOLS (4 Core Slots)
  // ========================================================
  {
    id: 'EQ-01',
    slot: 'Large Covered Dutch Oven / Roaster',
    name: 'Wide-Floor Heavy Dutch Oven (7 L / 7.5 qt)',
    purpose: 'For controlled oven-finished party jollof with wide tomato evaporation and tight steam distribution.',
    monetization: 'essential',
    recommendedProduct: 'Any wide-floor enameled cast-iron or heavy stainless Dutch oven (7 L / 7.5 qt)',
    priceRangeLabel: 'Kitchen core vessel',
    economicsNote: 'Brand-agnostic kitchen specification',
    whyItEarnsItsPlace:
      'Narrow deep stockpots trap tomato moisture and scorch paste. A wide-floor heavy covered pot lets stew bases reduce cleanly and seals oven-baked Party Jollof tight.',
  },
  {
    id: 'EQ-02',
    slot: 'Heavy Stew Pot, Banku Paddle & Clay Asanka',
    name: 'Wooden Banku Ta Paddle, Ribbed Asanka & Heavy Stew Pot',
    purpose: 'For long tomato/shito reduction without scorching, clay-bowl pepper grinding, and driving smooth Banku, Akple, and Tuo Zaafi.',
    monetization: 'essential',
    recommendedProduct: 'Carved lightweight hardwood paddle (osese, nyamedua, or sturdy beechwood) + ribbed earthenware asanka (kolizɔkpui) and tapoli',
    priceRangeLabel: 'Traditional Ghanaian tools',
    economicsNote: 'Brand-agnostic kitchen specification',
    whyItEarnsItsPlace:
      'Thin spoons snap inside dense fermented corn dough. A broad beveled wooden paddle irons banku glossy against the pot wall while a ribbed clay asanka unlocks raw pepper and shallot oils.',
  },
  {
    id: 'EQ-03',
    slot: 'Live-Fire Skewers & Hinged Fish Basket',
    name: 'Flat Stainless Skewers & Hinged Whole-Fish Grill Basket',
    purpose: 'For chichinga skewers that never spin and one-turn whole coastal tilapia or red snapper grilling.',
    monetization: 'essential',
    recommendedProduct: 'Flat 10 mm stainless skewers (or soaked heavy bamboo skewers) + oiled hinged grill basket',
    priceRangeLabel: 'Live-fire essentials',
    economicsNote: 'Brand-agnostic kitchen specification',
    whyItEarnsItsPlace:
      'Whole fish skin tears on bare grates and thin round skewers spin meat uncontrollably. Flat stainless blades and hinged baskets lock both cleanly over mature two-zone coals.',
  },
  {
    id: 'EQ-04',
    slot: 'Wire Racks, Sheet Pans & Prep Station',
    name: 'Raised Wire Cooling Racks, Sheet Pans & End-Grain Board',
    purpose: 'For draining fried plantain and kelewele crisp on all sides without soggy paper-towel steaming, plus clean kontomire & pepper prep.',
    monetization: 'essential',
    recommendedProduct: 'Oven-safe stainless wire rack over rimmed baking sheet + sturdy cutting board',
    priceRangeLabel: 'Crisp-fry & prep essentials',
    economicsNote: 'Brand-agnostic kitchen specification',
    whyItEarnsItsPlace:
      'Paper towels trap steam under hot kelewele within 90 seconds. A raised oven-safe wire rack keeps caramelized edges crisp during a 20 to 30 minute 200 F (93 C) party hold.',
  },

  // ========================================================
  // CURATED THIRD-PARTY AFFILIATE GEAR (6 Phase-1 Appliances)
  // ========================================================
  {
    id: 'EQ-05',
    slot: 'High-Powered Blender',
    name: 'High-Powered Blender (1,200W+)',
    purpose: 'For House Seasoning Base, pepper sauces, and silky tomato purées with minimal added water.',
    monetization: 'affiliate',
    recommendedProduct: 'Vitamix 5200 / Ninja Professional Plus',
    priceRangeLabel: '$99 – $449',
    economicsNote: 'Amazon Kitchen (4.5%) & Specialty Direct',
    whyItEarnsItsPlace:
      'Every extra cup of water added to coax a weak blender adds 25 minutes of tomato reduction on the stove. High-torque blades liquefy ginger, onions, and peppers dry.',
    affiliateOffers: [
      {
        retailer: 'Amazon Kitchen',
        label: 'Shop Vitamix 5200 on Amazon',
        url: buildAmazonKitchenAffiliateUrl('Vitamix 5200 Blender Professional Grade'),
        programNote: 'Amazon Associates · Kitchen category',
        commissionNote: '4.5% Kitchen rate',
      },
      {
        retailer: 'Williams Sonoma',
        label: 'View Vitamix at Williams Sonoma',
        url: 'https://www.williams-sonoma.com/search/results.html?words=vitamix+blender',
        programNote: 'Specialty Kitchen Partner',
        commissionNote: 'Extended cookie window',
      },
    ],
  },
  {
    id: 'EQ-06',
    slot: 'Electric Pressure Cooker',
    name: 'Electric Pressure Cooker (5.7 L / 6-Qt or 7.5 L / 8-Qt)',
    purpose: 'For tender bone-in goat, dried black-eyed peas for Waakye & Red Red, and weeknight soup stocks.',
    monetization: 'affiliate',
    recommendedProduct: 'Instant Pot Duo Plus 6-Qt / 8-Qt',
    priceRangeLabel: '$129 – $169',
    economicsNote: 'Amazon Kitchen (4.5%)',
    whyItEarnsItsPlace:
      'Cooks soaked black-eyed peas in 12 to 15 minutes (unsoaked in 20 to 22 minutes) and tough bone-in goat shoulder in 32 minutes under steady pressure without losing collagen body.',
    affiliateOffers: [
      {
        retailer: 'Amazon Kitchen',
        label: 'Shop Instant Pot Duo Plus on Amazon',
        url: buildAmazonKitchenAffiliateUrl('Instant Pot Duo Plus 6 Quart Pressure Cooker'),
        programNote: 'Amazon Associates · Kitchen category',
        commissionNote: '4.5% Kitchen rate',
      },
    ],
  },
  {
    id: 'EQ-07',
    slot: 'Two-Zone Charcoal Kettle Grill',
    name: '56 cm (22-Inch) Two-Zone Charcoal Kettle Grill',
    purpose: 'For live-fire chichinga skewers, smoky Ghana grilled chicken, and coastal whole tilapia.',
    monetization: 'affiliate',
    recommendedProduct: 'Weber Master-Touch 22" Charcoal Grill',
    priceRangeLabel: '$275 – $319',
    economicsNote: 'Amazon Kitchen / Direct Partner',
    whyItEarnsItsPlace:
      'A 56 cm (22-inch) bowl gives true two-zone geometry: scorching lump charcoal on one half for sear and crust, gentle indirect heat on the other so whole fish cooks through safely.',
    affiliateOffers: [
      {
        retailer: 'Amazon Kitchen',
        label: 'Shop Weber Master-Touch 22" on Amazon',
        url: buildAmazonKitchenAffiliateUrl('Weber Master-Touch 22 Inch Charcoal Grill'),
        programNote: 'Amazon Associates · Kitchen / Patio',
        commissionNote: 'High-ticket appliance partner',
      },
    ],
  },
  {
    id: 'EQ-08',
    slot: 'Instant-Read Thermometer',
    name: '1-Second Instant-Read Probe Thermometer',
    purpose: 'For conservative food-safety verification on whole grilled fish, chichinga, and deep-fry oil checks.',
    monetization: 'affiliate',
    recommendedProduct: 'ThermoWorks Thermapen ONE / ThermoPop 2',
    priceRangeLabel: '$35 – $109',
    economicsNote: 'ThermoWorks Direct Partner',
    whyItEarnsItsPlace:
      'Guessing chicken or whole snapper doneness either dries out the meat or risks undercooked centers near the bone. One-second reads eliminate guesswork.',
    affiliateOffers: [
      {
        retailer: 'ThermoWorks',
        label: 'Shop Thermapen ONE at ThermoWorks',
        url: 'https://www.thermoworks.com/thermapen-one/',
        programNote: 'ThermoWorks Direct Affiliate',
        commissionNote: 'Direct kitchen specialist',
      },
      {
        retailer: 'Amazon Kitchen',
        label: 'Shop Instant-Read Probes on Amazon',
        url: buildAmazonKitchenAffiliateUrl('waterproof instant read digital meat thermometer'),
        programNote: 'Amazon Associates · Kitchen category',
        commissionNote: '4.5% Kitchen rate',
      },
    ],
  },
  {
    id: 'EQ-09',
    slot: 'Digital Kitchen Scale',
    name: 'Digital Kitchen Scale (5 kg / 11-lb)',
    purpose: 'For repeatable rice-to-liquid ratios, spice balance, and consistent scaling from 2 to 40 guests.',
    monetization: 'affiliate',
    recommendedProduct: 'OXO Good Grips 11-lb Stainless Scale',
    priceRangeLabel: '$55 – $60',
    economicsNote: 'Amazon Kitchen (4.5%)',
    whyItEarnsItsPlace:
      'A pull-out display stays legible underneath wide Dutch ovens and mixing bowls, letting you tare rice, groundnut paste, and water in grams or ounces effortlessly.',
    affiliateOffers: [
      {
        retailer: 'Amazon Kitchen',
        label: 'Shop OXO 11-lb Scale on Amazon',
        url: buildAmazonKitchenAffiliateUrl('OXO Good Grips 11 lb Stainless Steel Food Scale'),
        programNote: 'Amazon Associates · Kitchen category',
        commissionNote: '4.5% Kitchen rate',
      },
    ],
  },
  {
    id: 'EQ-10',
    slot: 'Fine-Mesh Strainer (Sobolo)',
    name: '20 cm (8-Inch) Fine-Mesh Stainless Strainer',
    purpose: 'For crystal-clean sobolo infusions, atadwe tiger-nut milk, palm-nut soup straining, and rinsed rice.',
    monetization: 'affiliate',
    recommendedProduct: 'OXO / Cuisinart 8" Fine-Mesh Stainless Strainer',
    priceRangeLabel: '$18 – $28',
    economicsNote: 'Amazon Kitchen (4.5%)',
    whyItEarnsItsPlace:
      'Catches stubborn hibiscus grit, crushed cloves, and ginger fibers cleanly in one pass so chilled sobolo pours jewel-bright into glasses.',
    affiliateOffers: [
      {
        retailer: 'Amazon Kitchen',
        label: 'Shop OXO 8" Fine-Mesh Strainer on Amazon',
        url: buildAmazonKitchenAffiliateUrl('OXO Good Grips 8 Inch Fine Mesh Strainer'),
        programNote: 'Amazon Associates · Kitchen category',
        commissionNote: '4.5% Kitchen rate',
      },
    ],
  },
];

export const VA_DUNU_COMPASS = [
  {
    question: 'Is it true?',
    answer: 'Respect the tradition and label adaptation honestly.',
  },
  {
    question: 'Is it dependable?',
    answer: 'A home cook can reproduce it from the page.',
  },
  {
    question: 'Is it generous?',
    answer: 'It improves the table and the experience of gathering.',
  },
  {
    question: 'Is it repeatable?',
    answer: 'Measurements, checkpoints, and recovery guidance make it usable again months later.',
  },
];

export const DEDICATION_NOTE = {
  title: 'For Selasi and Seyram',
  family: 'The Addae-Nuku Family Table',
  text: 'Built so the flavors, patience, and open-door welcome of the Addae-Nuku kitchen travel cleanly across generations and oceans. When the pot is ready, call the room: Va ɖu nu!',
};

export const THREE_RECIPE_FAMILIES = [
  {
    id: 'Ghana Canon',
    label: 'Ghana Canon',
    meaning: 'Beloved foundational dishes honoring regional Ghanaian structure, ingredients, and cultural heritage.',
  },
  {
    id: 'Va Dunu Standard',
    label: 'Addae-Nuku Family Table & Va Dunu Standard',
    meaning: 'Calibrated everyday and gathering versions engineered for dependable home timing, scaling, and modern equipment.',
  },
  {
    id: 'Va Dunu Signature',
    label: 'Va Dunu Signature',
    meaning: 'Original fire-table centerpieces and botanical bar pours rooted in Ghanaian spices and calm-host discipline.',
  },
] as const;

export const FOOD_SAFETY_COMMAND_CARD = {
  title: 'Va Dunu Food-Safety Command Card',
  rules: [
    { label: 'Cold Zone', target: '40 F (4 C) or below', detail: 'Keep raw meats, marinated fish, dairy drinks, and fresh kpakpo shito strictly chilled until service.' },
    { label: 'Hot Hold', target: '140 F (60 C) or above', detail: 'Verify cooked Party Jollof, Waakye, Banku, stews, and chafers with an instant-read probe thermometer.' },
    { label: 'Poultry & Reheating', target: '165 F (74 C)', detail: 'Cook chicken, gizzards, and all reheated leftovers thoroughly to 165 F (74 C).' },
    { label: 'Whole Meats & Seafood', target: '145 F (63 C)', detail: 'Check whole grilled tilapia, red snapper, crabs, prawns, beef skewers, and braised goat (+ 3 min rest for whole beef/goat).' },
    { label: 'Eggs', target: '160 F (71 C)', detail: 'Set egg stews and gari foto eggs fully until zero runny whites remain; chill boiled eggs within 2 hours.' },
    { label: 'Rice Cooling & Window', target: 'Cool in 1 hr · Eat within 24 hr', detail: 'Spread leftover Jollof, Waakye, Angwa Mo, and Omo Tuo shallow to cool fast, refrigerate, and reheat once steaming hot.' },
    { label: 'Outdoor 2-Hour / 1-Hour Rule', target: '2 hr max (1 hr above 90 F / 32 C)', detail: 'Never leave perishable food or fresh sauces sitting warm; swap small cold bowls from the fridge.' },
  ],
};

export const HOST_AFTER_ACTION_REVIEW = {
  title: 'Host After-Action Review',
  prompts: [
    'Host Stress Score (1 = calm and present, 5 = trapped at the stove)',
    'Was the table 80% complete 30 minutes before guests arrived?',
    'Which single dish or timeline offset ran late, and how will we shift it next time?',
    'Leftover balance: did we land near 10 to 20% planned second-day plates?',
    'Guest favorite moment: what condiment, drink, or pairing vanished first?',
  ],
};

export const KIDS_KITCHEN_ROLES = [
  {
    stage: 'Ages 4 to 7',
    roles: 'Wash produce, strip thyme and cilantro leaves, rinse rice until clear, arrange serving napkins, and label freezer containers.',
  },
  {
    stage: 'Ages 8 to 12',
    roles: 'Weigh dry spices on the digital scale, blend the zero-proof sobolo dilution, press roasted peanuts into trays, and taste salad dressing for brightness.',
  },
  {
    stage: 'Teens',
    roles: 'Own a complete station such as the welcome drink bar, kelewele frying under supervision, or runner duties during guest arrival.',
  },
];
