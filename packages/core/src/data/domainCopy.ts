// Shared platform-agnostic domain copy for Web (Vite) and Mobile (Expo).
// Keep flat and typed with `as const` for zero runtime overhead.

export const DOMAIN_COPY = {
  // Meal kit product and preparation mode labels
  mealKit: 'Meal kit',
  mealKitTitle: 'Meal Kit',
  mealKits: 'Meal kits',
  mealKitsTitle: 'Meal Kits',
  mealKitExpress: 'Meal kit express',
  mealKitExpressOnly: 'Meal kit express only',
  mealKitMode: 'Meal kit mode',
  mealKitReady: 'Meal kit ready',
  mealKitWalkthrough: 'Express meal kit walkthrough',
  mealKitPreviewHeading: 'See the meal kit preview',
  mealKitPreviewSteps: 'Preview meal kit steps',
  mealKitShortcutAria: 'Va Dunu Meal Kit shortcut',
  mealKitCollectionHeading: 'Meal kit collection',
  mealKitPreviewEyebrow: 'Meal kit preview · Not available to buy',
  backToMealKits: 'Back to Meal Kits',
  mealKitsPoweringTable: 'Meal kits powering this table',
  scratchOrMealKitAria: 'Scratch or Meal kit',
  scanMealKitTitle: 'Scan Meal Kit',
  scanMealKitQrAria: 'Scan Meal Kit QR code',
  noMealKitForDish: 'From scratch · No meal kit for this dish',
  browseMealKitsAndPantry: 'Browse Meal Kits and Pantry Bases in Shop.',

  // Kitchen journal labels, actions, notices, and sync errors
  kitchenJournal: 'Kitchen journal',
  kitchenJournalVerdictAria: 'Kitchen journal verdict',
  clearKitchenJournal: 'Clear kitchen journal',
  undoClearKitchenJournalAria: 'Undo clear kitchen journal',
  kitchenJournalCleared: 'Kitchen journal cleared',
  kitchenJournalSavedNotice: 'Kitchen journal saved.',
  kitchenJournalClearedNotice: 'Kitchen journal cleared.',
  kitchenJournalClearedUndoNotice: 'Kitchen journal cleared. Undo available for 8 seconds.',
  kitchenJournalRestoredNotice: 'Kitchen journal restored.',
  dishCompleteJournalPrompt: 'Dish complete. You can add a note in your kitchen journal below.',
  kitchenJournalSaveError:
    'Could not sync your kitchen journal to the server. Your changes are kept on this device.',
  kitchenJournalDeleteError:
    'Could not remove this kitchen journal entry from the server. It stays cleared here until sync succeeds.',
  kitchenJournalSyncFallbackError:
    'Could not sync your kitchen journal. Your changes remain on this device.',

  // Market & currency hub labels (distinct from Ghanaian culinary regions)
  market: 'Market',
  marketsPlural: 'markets',
  marketAndUnits: 'Market & units',
  marketAndCurrency: 'Market and currency',
  switchMarketAndCurrency: 'Switch market & currency',

  // Ghanaian culinary geography labels
  culinaryRegion: 'Culinary region',
  culinaryRegions: 'Regions',
  exploreCulinaryRegions: 'Explore Ghana’s culinary regions',
} as const;

export type DomainCopyKey = keyof typeof DOMAIN_COPY;
