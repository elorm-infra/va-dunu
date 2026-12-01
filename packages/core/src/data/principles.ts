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
      'Modernize presentation or workflow without erasing the dish’s essential taste and structure.',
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

export type EquipmentMonetizationPath = 'own-brand' | 'affiliate';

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
  /** Va Dunu Forge SKU when monetization === 'own-brand' */
  forgeSku?: 'FORGE-01' | 'FORGE-02' | 'FORGE-03' | 'FORGE-04' | 'FORGE-05' | 'FORGE-06' | 'FORGE-SUITE';
  priceRangeLabel: string;
  economicsNote: string;
  whyItEarnsItsPlace: string;
  affiliateOffers?: EquipmentAffiliateOffer[];
}

export const EQUIPMENT_FTC_DISCLOSURE =
  'Disclosure: Va Dunu designs and sells our Va Dunu Forge hardware line directly. For appliances and precision tools we do not manufacture yet, links marked "Paid link" are affiliate links (including Amazon Associates Kitchen and specialty kitchen retailers). As an Amazon Associate, Va Dunu earns from qualifying purchases at no extra cost to you.';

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
  // VA DUNU OWN-BRAND HEROES (4 Forge Cookware & Fire Slots)
  // ========================================================
  {
    id: 'EQ-01',
    slot: 'Large Covered Dutch Oven / Roaster',
    name: 'Wide-Floor Jollof Dutch Oven (7.5 qt)',
    purpose: 'For controlled oven-finished party jollof with wide tomato evaporation and tight steam distribution.',
    monetization: 'own-brand',
    recommendedProduct: 'FORGE 01: Wide-Floor Jollof Dutch Oven (7.5 qt)',
    forgeSku: 'FORGE-01',
    priceRangeLabel: '$185 · $45 refundable deposit',
    economicsNote: 'Va Dunu Own Brand · ~68.6% target gross margin',
    whyItEarnsItsPlace:
      'Standard narrow Dutch ovens trap tomato moisture and scorch paste. FORGE 01 widens the evaporation floor by 28% for clean oil-split and separate-grain Jollof.',
  },
  {
    id: 'EQ-02',
    slot: 'Heavy Stew Pot & Banku Paddle',
    name: 'Banku Ta Hardwood Paddle & Heavy Stew Vessel',
    purpose: 'For long tomato/shito reduction without scorching and driving smooth, lump-free Banku, Akple, and Tuo Zaafi.',
    monetization: 'own-brand',
    recommendedProduct: 'FORGE 04: Banku Ta Hardwood Paddle + FORGE 02 Kpando Asanka',
    forgeSku: 'FORGE-04',
    priceRangeLabel: '$46 paddle & deck · $68 asanka',
    economicsNote: 'Va Dunu Own Brand · ~66.1% target gross margin',
    whyItEarnsItsPlace:
      'Thin spoons snap inside dense fermented corn dough. A broad beveled West African iroko paddle irons banku glossy against the pot wall cleanly.',
  },
  {
    id: 'EQ-03',
    slot: 'Live-Fire Skewers & Fish Basket',
    name: 'Two-Zone Fire & Whole-Fish Hardware Kit',
    purpose: 'For chichinga skewers that never spin and one-turn whole coastal tilapia or red snapper grilling.',
    monetization: 'own-brand',
    recommendedProduct: 'FORGE 03: Two-Zone Fire & Whole-Fish Hardware Kit',
    forgeSku: 'FORGE-03',
    priceRangeLabel: '$94 · $25 refundable deposit',
    economicsNote: 'Va Dunu Own Brand · ~64.1% target gross margin',
    whyItEarnsItsPlace:
      'Whole fish skin tears on bare grates and round bamboo skewers spin meat uncontrollably. Flat 10 mm stainless blades and hinged baskets lock both cleanly.',
  },
  {
    id: 'EQ-04',
    slot: 'Wire Racks, Sheet Pans & Prep Station',
    name: 'Crisp-Fry Plantain Deck + Damascus Prep Duo',
    purpose: 'For draining fried plantain and kelewele crisp on all sides without soggy paper-towel steaming, plus clean kontomire & pepper prep.',
    monetization: 'own-brand',
    recommendedProduct: 'FORGE 04 Plantain Crisping Deck & FORGE 05/06 Prep Station',
    forgeSku: 'FORGE-05',
    priceRangeLabel: 'From $46 rack · $128 board · $148 knife',
    economicsNote: 'Va Dunu Own Brand · ~65–74% target gross margin',
    whyItEarnsItsPlace:
      'Paper towels trap steam under hot kelewele within 90 seconds. A raised 304 airflow rack keeps edges caramelized while an end-grain board protects fine blades.',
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
    name: 'Electric Pressure Cooker (6-Qt / 8-Qt)',
    purpose: 'For tender bone-in goat, dried black-eyed peas for Waakye & Red Red, and weeknight soup stocks.',
    monetization: 'affiliate',
    recommendedProduct: 'Instant Pot Duo Plus 6-Qt / 8-Qt',
    priceRangeLabel: '$129 – $169',
    economicsNote: 'Amazon Kitchen (4.5%)',
    whyItEarnsItsPlace:
      'Cuts unsoaked black-eyed peas and tough goat shoulder from 2.5 hours down to 28 minutes under steady pressure without losing collagen body.',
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
    name: '22-Inch Two-Zone Charcoal Kettle Grill',
    purpose: 'For live-fire chichinga skewers, smoky Ghana grilled chicken, and coastal whole tilapia.',
    monetization: 'affiliate',
    recommendedProduct: 'Weber Master-Touch 22" Charcoal Grill',
    priceRangeLabel: '$275 – $319',
    economicsNote: 'Amazon Kitchen / Direct Partner',
    whyItEarnsItsPlace:
      'A 22-inch bowl gives true two-zone geometry: scorching lump charcoal on one half for sear and crust, gentle indirect heat on the other so whole fish cooks through safely.',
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
    name: 'Digital Kitchen Scale (11-lb / 5 kg)',
    purpose: 'For repeatable rice-to-liquid ratios, spice calibration, and consistent scaling from 2 to 40 guests.',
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
    name: '8-Inch Fine-Mesh Stainless Strainer',
    purpose: 'For crystal-clean sobolo infusions, lamugin ginger drinks, palm-nut soup straining, and rinsed rice.',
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
