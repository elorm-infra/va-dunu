import type { SensoryGuideId } from '../data/sensoryGuides';

export type RecipeFamily =
  | 'Ghana Canon'
  | 'Va Dunu Standard'
  | 'Va Dunu Signature';

export type BookPart =
  | 'Foundations'
  | 'Rice & Beans'
  | 'Starches & Sides'
  | 'Soups & Stews'
  | 'Fish & Meat'
  | 'Street Food & Sweets'
  | 'Fire Table'
  | 'The Bar';

export type HeatLevel = 'None' | 'Mild' | 'Medium' | 'Medium-Hot' | 'Hot';

export type GhanaRegionId =
  | 'national'
  | 'coastal-ga'
  | 'volta-ewe'
  | 'forest-akan'
  | 'central-fante'
  | 'northern-savannah'
  | 'global-hub';

export type MarketSection =
  | 'African & International Grocer'
  | 'Produce'
  | 'Butcher & Fishmonger'
  | 'Supermarket Pantry';

export type HostingRole =
  | 'Foundation'
  | 'Anchor'
  | 'Hero'
  | 'Balance'
  | 'Condiment'
  | 'Arrival Bite'
  | 'Dessert'
  | 'Zero-Proof Drink'
  | 'Cocktail';

export type GlobalHubId = 'us' | 'au' | 'uk' | 'ca' | 'eu' | 'gh';

export interface GlobalHub {
  id: GlobalHubId;
  name: string;
  country: string;
  cities: string[];
  currencyCode: string;
  currencySymbol: string;
  fxRateFromUsd: number;
  defaultUnit: 'us' | 'metric';
  shippingFlatUsd: number;
  freeShippingUsd: number;
  leadTimeLabel: string;
  localGrocersNote: string;
  partnerCount: number;
  bulkHubStatus: 'Live hub' | 'Partner network' | 'Expansion ready';
}

export interface IngredientItem {
  /** Name used by measured portions in the recipe instructions. */
  portionKey?: string;
  name: string;
  usAmount: number | null;
  usUnit: string;
  metricAmount: number | null;
  metricUnit: string;
  prep?: string;
  optional?: boolean;
  marketSection: MarketSection;
  pantryId?: string;
  dependencyRecipeId?: string;
  substitution?: {
    preferred: string;
    acceptable: string;
    emergency: string;
    impact: string;
  };
}

export interface MethodStep {
  sensoryGuide?: SensoryGuideId;
  title: string;
  instruction: string;
  checkpoint?: string;
  timerMinutes?: number;
  timerLabel?: string;
}

export interface FailureMode {
  failure: string;
  cause: string;
  countermeasure: string;
}

export interface ResearchRecord {
  agreement: string;
  variations: string;
  vaDunuChoice: string;
  sources: string[];
}

export interface KitExpressMode {
  portionServings?: number;
  kitProductId: string;
  kitName: string;
  expressMinutes: number;
  includedInBox: string[];
  freshItemsNeeded: string[];
  expressSteps: MethodStep[];
}

export interface Recipe {
  id: string;
  slug: string;
  title: string;
  localName?: string;
  pronunciation?: string;
  language?: string;
  descriptor: string;
  family: RecipeFamily;
  part: BookPart;
  region: GhanaRegionId;
  regionLabel: string;
  hostingRole: HostingRole;
  featuredImage?: string;
  baseServings: number;
  yieldText: string;
  activeMinutes: number;
  totalMinutes: number;
  heat: HeatLevel;
  makeAhead: string;
  allergens: string;
  liveFire?: boolean;
  promise: string;
  identityNote: string;
  ingredients: IngredientItem[];
  method: MethodStep[];
  checkpoints: string[];
  holdingAndStorage: string;
  failureModes: FailureMode[];
  downstreamUses?: { dish: string; amount: string; finish: string }[];
  dependencies?: string[];
  pairings?: string[];
  research: ResearchRecord;
  kitMode?: KitExpressMode;
  recommendedProductIds?: string[];
}

export type ProductCategory = 'Meal Kits' | 'Pantry Bases' | 'Cookware';

export type KitBoxSizeId = 'table' | 'gathering' | 'feast';
export type KitPurchaseCadence = 'once' | 'monthly';
export type BoxComponentRole =
  | 'Stew Base'
  | 'Grain & Starch'
  | 'Finishing Sauce'
  | 'Spice Tin'
  | 'Botanical Drink'
  | 'Cook Guide';

export interface BoxComponentItem {
  id: string;
  name: string;
  role: BoxComponentRole;
  /** Number of units in the base Table Box (4-6 servings); scaled cleanly across tiers unless fixedCount is true */
  baseCount: number;
  fixedCount?: boolean;
  unitLabel: string;
  netWeightUs: string;
  netWeightMetric: string;
  originNote: string;
  shelfStable: boolean;
  packedSeparately?: boolean;
}

export interface KitBoxTier {
  id: KitBoxSizeId;
  label: string;
  badge?: string;
  feedsMin: number;
  feedsMax: number;
  feedsLabel: string;
  priceUsd: number;
  takeoutCompareUsd: number;
  totalWeightUs: string;
  totalWeightMetric: string;
  /** Scales countable components (pouches/grains) cleanly */
  componentMultiplier: number;
  bonusItems?: BoxComponentItem[];
}

export interface KitFreshAddition {
  name: string;
  amountUs: string;
  amountMetric: string;
  estimatedUsd: number;
  optional?: boolean;
  plantBasedSwap?: string;
}

export interface KitReview {
  id: string;
  cookName: string;
  city: string;
  tierCooked: string;
  rating: number;
  quote: string;
  dateLabel: string;
  firstTimeGhanaianCook?: boolean;
}

export interface MealKitDetails {
  rating: number;
  reviewCount: number;
  dietaryTags: string[];
  allergensLabel: string;
  storageBadge: string;
  heatControlNote: string;
  tiers: KitBoxTier[];
  components: BoxComponentItem[];
  freshAdditions: KitFreshAddition[];
  reviews: KitReview[];
}

export interface StoreProduct {
  id: string;
  slug: string;
  name: string;
  category: ProductCategory;
  tagline: string;
  priceUsd: number;
  servingsOrSize: string;
  prepTimeLabel?: string;
  timeSavedLabel?: string;
  shelfLife: string;
  grossMarginLabel?: string;
  image: string;
  whatsInside: string[];
  specs: { label: string; value: string }[];
  linkedRecipeIds: string[];
  kitDetails?: MealKitDetails;
  bulkAvailable?: boolean;
  bulkUnitLabel?: string;
  bulkPriceUsd?: number;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  category:
    | ProductCategory
    | 'Event Fulfillment'
    | 'Wholesale Supply'
    | 'Freshness Kits'
    | 'Commissary Kitchen';
  variantLabel: string;
  unitPriceUsd: number;
  quantity: number;
  image?: string;
}

export interface ChefReview {
  id: string;
  hostName: string;
  city: string;
  occasion: string;
  guests: number;
  rating: number;
  quote: string;
  dateLabel: string;
  repeatHost?: boolean;
}

export type PartnerTierName = 'Certified Cook' | 'Pro Caterer' | 'Guild Master';

export interface CertifiedPartner {
  id: string;
  name: string;
  kitchenName: string;
  hubId: GlobalHubId;
  city: string;
  neighborhood: string;
  bio: string;
  image: string;
  specialty: string;
  maxGuests: number;
  rating: number;
  reviewCount: number;
  completedEvents: number;
  repeatRatePct: number;
  responseTimeLabel: string;
  certifiedSince: string;
  liveFireCertified: boolean;
  plantForwardOptions: boolean;
  commercialKitchenVerified: boolean;
  tier: PartnerTierName;
  badges: string[];
  featuredDishes: string[];
  nextAvailableLabel: string;
  baseFeePerGuestUsd: number;
  bulkSupplyTier: string;
  ratingBreakdown: {
    taste: number;
    punctuality: number;
    presentation: number;
    hospitality: number;
  };
  reviews: ChefReview[];
}

export interface WholesaleBulkItem {
  id: string;
  name: string;
  category: 'Stew & Sauce Bases' | 'Event Meal Cases' | 'Origin Oils & Grains' | 'Spice Tins';
  packSize: string;
  servesGuests: number;
  wholesalePriceUsd: number;
  retailCompareUsd: number;
  moqLabel: string;
  shelfLife: string;
  storage: 'Ambient' | 'Chilled';
  image: string;
  description: string;
}

export interface BrandedFreshnessKit {
  id: string;
  name: string;
  tagline: string;
  category: 'Thermal Transport' | 'Guest QR & Seals' | 'Live-Fire Safety' | 'Takeaway Packaging';
  buyPriceUsd: number;
  rentPerEventUsd?: number;
  unitSummary: string;
  image: string;
  whatsIncluded: string[];
  viralGrowthNote?: string;
}

export interface CommissaryKitchen {
  id: string;
  hubId: GlobalHubId;
  name: string;
  city: string;
  neighborhood: string;
  licenseBadge: string;
  hourlyPartnerUsd: number;
  hourlyWalkInUsd: number;
  monthlyPassUsd: number;
  monthlyPassHours: number;
  walkInBulkDropIncluded: boolean;
  image: string;
  equipment: string[];
  shifts: { id: 'morning' | 'afternoon' | 'fullday'; label: string; hours: number }[];
  notes: string;
}

export interface PartnerDispatchOrder {
  id: string;
  partnerId?: string;
  eventName: string;
  hubId: GlobalHubId;
  city: string;
  partnerName: string;
  hostName?: string;
  repeatClientNote?: string;
  guests: number;
  playbookTitle: string;
  eventDateLabel: string;
  stage: 'Bulk kit shipped' | 'Prep in progress' | 'Temp check verified' | 'Dispatched';
  orderTotalUsd: number;
  bulkSupplyRevenueUsd: number;
  platformFeeUsd: number;
  partnerPayoutUsd: number;
}

export interface PlaybookQuantity {
  item: string;
  perGuestAmount: number;
  unit: string;
  metricPerGuest?: number;
  metricUnit?: string;
  marketSection: MarketSection;
  recipeId?: string;
}

export interface PlaybookWorkbackStep {
  phase: 'Prep Days' | 'Event Morning' | 'Countdown' | 'Service';
  offsetLabel: string;
  offsetMinutesFromArrival?: number;
  work: string;
  stopPoint: string;
}

export interface Playbook {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  guestRange: [number, number];
  defaultGuests: number;
  defaultArrivalHour: number;
  defaultArrivalMinute: number;
  hostingMode: string;
  liveFireHero: string;
  leftoverTarget: string;
  status: string;
  image: string;
  purpose: string;
  commandCard: string;
  bulkKitPricePerGuestUsd: number;
  partnerDropOffPerGuestUsd: number;
  partnerLiveFirePerGuestUsd: number;
  menu: {
    role: string;
    dish: string;
    recipeId?: string;
    reason: string;
  }[];
  complexityBudget: string[];
  quantities: PlaybookQuantity[];
  workback: PlaybookWorkbackStep[];
  stations: { station: string; contains: string; rule: string }[];
  roles: { role: string; duties: string }[];
  foodSafety: string[];
}

export interface PantryIngredient {
  id: string;
  name: string;
  localNames: string;
  botanicalName?: string;
  category:
    | 'Oils & Fats'
    | 'Seafood & Umami'
    | 'Spices & Aromatics'
    | 'Peppers'
    | 'Starches & Legumes'
    | 'Greens & Produce'
    | 'Beverage Botanicals';
  description: string;
  flavorProfile: string;
  storage: string;
  workingNote: string;
  substitutions: {
    preferred: string;
    acceptable: string;
    emergency: string;
  };
  usedInIds: string[];
}

export interface TechniqueGuide {
  id: string;
  title: string;
  category: 'Aromatics & Stew' | 'Heat & Fire' | 'Starches & Frying' | 'Hosting & Safety';
  summary: string;
  steps: string[];
  sensoryCue: string;
  commonMistake: string;
  relatedRecipeIds: string[];
}

export interface RegionCityPin {
  name: string;
  x: number;
  y: number;
  culinaryRole: string;
}

export interface RegionFlavorAxes {
  smoke: number;
  ferment: number;
  heat: number;
  umami: number;
  spice: number;
}

export interface RegionProfile {
  id: GhanaRegionId;
  name: string;
  peoples: string;
  geography: string;
  stapleCrops: string[];
  flavorSignature: string;
  hospitalityNote: string;
  signatureDishIds: string[];
  accentColor: string;
  biomeLabel?: string;
  heroImage?: string;
  greeting?: {
    phrase: string;
    pronunciation: string;
    translation: string;
    language: string;
  };
  festival?: {
    name: string;
    timing: string;
    ceremonialDish: string;
    note: string;
  };
  signatureVessel?: {
    name: string;
    note: string;
    forgeSku?: 'FORGE-01' | 'FORGE-02' | 'FORGE-03' | 'FORGE-04' | 'FORGE-05' | 'FORGE-06';
  };
  flavorProfile?: RegionFlavorAxes;
  cities?: RegionCityPin[];
  tradeHighlight?: string;
}

export interface GlossaryTerm {
  term: string;
  language: 'Ewe' | 'Twi (Akan)' | 'Ga' | 'Hausa / Northern' | 'Fante' | 'Nzema & Ahanta';
  pronunciation: string;
  meaning: string;
  culinaryContext: string;
  relatedRecipeId?: string;
}

export interface KitchenTimer {
  id: string;
  label: string;
  recipeTitle: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  completed: boolean;
}

export interface CookLogEntry {
  recipeId: string;
  date: string;
  cookModeUsed: 'scratch' | 'kit';
  guestsCookedFor: number;
  rating: number;
  notes: string;
  verdict: 'Retest' | 'Saved' | 'House Favorite';
  /** Explicit cooked flag; legacy entries without this field are treated as cooked when date is non-empty. */
  cooked?: boolean;
  /** ISO timestamp of the latest local or server write, used for last-write-wins sync reconciliation. */
  updatedAt?: string;
}

/** Authored grocery need, before any store-pack rounding. */
export interface GroceryListLine {
  name: string;
  quantity: number | null;
  unit: string;
  displayAmount: string;
  marketSection: MarketSection;
  sourceLabel: string;
  weightGrams?: number;
  volumeMl?: number;
  countAmount?: number;
  countUnit?: string;
  /** Stable authored row and portion identity; independent of the display units. */
  sourceRowKey?: string;
  /** Visible as a manual item, never converted into a guessed store pack. */
  quantityNeedsReview?: boolean;
}

export interface ShoppingItem {
  id: string;
  name: string;
  amountLabel: string;
  marketSection: MarketSection;
  sourceLabel: string;
  checked: boolean;
  /** Older saved lists have only amountLabel and remain readable. */
  groceryLine?: GroceryListLine;
}
