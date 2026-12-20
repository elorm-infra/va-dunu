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
