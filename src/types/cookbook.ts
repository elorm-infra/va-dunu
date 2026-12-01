export type RecipeFamily =
  | 'Ghana Canon'
  | 'Addae-Nuku Family Table'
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
  | 'diaspora';

export type MarketSection =
  | 'Ghanaian & International Market'
  | 'Produce'
  | 'Butcher & Fishmonger'
  | 'Pantry & Supermarket';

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

export interface IngredientItem {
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
  status: string;
  featuredImage?: string;
  isManuscriptCore?: boolean;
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
  testQuestions?: string[];
  dependencies?: string[];
  pairings?: string[];
  research: ResearchRecord;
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
  category: 'Oils & Fats' | 'Seafood & Umami' | 'Spices & Aromatics' | 'Peppers' | 'Starches & Legumes' | 'Greens & Produce' | 'Beverage Botanicals';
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
}

export interface GlossaryTerm {
  term: string;
  language: 'Ewe' | 'Twi (Akan)' | 'Ga' | 'Hausa / Northern' | 'Fante';
  pronunciation: string;
  meaning: string;
  culinaryContext: string;
  relatedRecipeId?: string;
}

export interface PrincipleItem {
  id: string;
  title: string;
  description: string;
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

export interface TestKitchenEntry {
  recipeId: string;
  date: string;
  cookName: string;
  brandsUsed: string;
  scores: {
    flavor: number;
    texture: number;
    appearance: number;
    timing: number;
    clarity: number;
    hostingFit: number;
  };
  whatWorked: string;
  whatChanged: string;
  verdict: 'Retest' | 'Provisional Pass' | 'Family Locked';
}

export interface ShoppingItem {
  id: string;
  name: string;
  amountLabel: string;
  marketSection: MarketSection;
  sourceLabel: string;
  checked: boolean;
}
