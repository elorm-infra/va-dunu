/**
 * Canonical user-facing terminology for Va Dunu shopping, ingredient lists,
 * and supermarket pack estimation across Web and Expo mobile.
 */
export const SHOPPING_GLOSSARY = {
  previewBag: {
    name: 'Preview bag',
    drawerTitle: 'Preview bag & Fresh list',
    drawerAriaLabel: 'Preview bag and Fresh list',
    tablistAriaLabel: 'Preview bag and Fresh list',
    panelHeading: 'Saved Va Dunu previews',
    panelNote: 'Saved on this device. This isn’t an order, and checkout isn’t open.',
    emptyTitle: 'Your Va Dunu preview bag is empty',
    emptyMobileNote:
      'Browse Box Kits and Pantry Bases in Shop. Saved on this device; checkout isn’t open.',
    subtotalNote: 'Preview bag only. Items are saved on this device. Checkout is not available.',
    saveAction: 'Save to preview bag',
    savedAction: 'Saved to preview bag',
    viewAction: 'View preview bag',
    tabLabel: (count: number) => `Preview bag (${count})`,
    headerTriggerAriaLabel: (count: number) =>
      `Open Preview bag and Fresh list (${count} ${count === 1 ? 'item' : 'items'})`,
    mobileHeaderTriggerAriaLabel: (count: number) =>
      `Open Preview bag (${count} ${count === 1 ? 'item' : 'items'})`,
    saveItemAction: (label: string) => `Save ${label} to preview bag`,
    savedItemAction: (label: string) => `Saved ${label} to preview bag`,
    addedItemAnnouncement: (label: string) => `Saved ${label} to preview bag.`,
    saveKitsAction: (count: number) => `Save ${count} kits to preview bag`,
    savedKitsAction: 'Kits saved to preview bag',
    savedKitsAnnouncement: 'Kits saved to preview bag.',
    saveAllSpecialtyAction: (count: number) =>
      `Save all ${count} specialty bases to preview bag`,
    savedSpecialtyStatus: (count: number) =>
      `${count} specialty ${count === 1 ? 'base' : 'bases'} saved to Preview bag`,
    savedToastMessage: (name: string) => `Saved ${name} to preview bag`,
  },
  freshList: {
    name: 'Fresh list',
    shareTitle: 'Va Dunu Fresh list',
    emptyTitle: 'Your Va Dunu Fresh list is empty',
    addAction: 'Add to Fresh list',
    addFreshItemsAction: 'Add fresh items to Fresh list',
    saveAction: 'Save to Fresh list',
    savedAction: 'Saved to Fresh list',
    savedAnnouncement: 'Saved to Fresh list.',
    openAction: 'Open Fresh list',
    viewAction: 'View Fresh list',
    viewSavedAction: 'View saved Fresh list',
    copyAction: 'Copy Fresh list',
    shareAction: 'Share Fresh list',
    textAreaAriaLabel: 'Fresh list text',
    undoClearAriaLabel: 'Undo clear Fresh list',
    previewSummary: 'Fresh list · preview',
    previewSeparateNote: 'This preview follows the menu. Your saved Fresh list is separate.',
    savedToastMessage: 'Fresh items saved to your Fresh list',
    savedDetail: 'Review or check off items anytime in your Fresh list.',
    tabLabel: (count: number) => `Fresh list (${count})`,
    exportHeader: (hubName: string) => `VA DUNU FRESH LIST (${hubName})`,
    requestTitle: (count: number) =>
      `Va Dunu Fresh list (${count} ${count === 1 ? 'item' : 'items'})`,
    savedCountMessage: (count: number) =>
      `Saved ${count} ${count === 1 ? 'item' : 'items'} to your Fresh list.`,
  },
  storePackEstimator: {
    name: 'Store pack estimator',
    planAction: 'Plan store packs',
    dialogAriaLabel: 'Store pack estimator',
    closeAriaLabel: 'Close Store pack estimator',
    basketHeading: 'Estimated store packs',
    excludedTapPrefix: 'Not included in store pack estimates: ',
    copyAction: 'Copy store pack list',
    copiedStatus: 'Store pack list copied.',
    readyToShareStatus: 'Store pack list ready to share.',
    textAreaAriaLabel: 'Store pack list text',
    mobileScreenTitle: 'Store pack estimator',
    mobileLoading: 'Loading store pack estimator…',
    mobileEmptyTitle: 'No store pack estimate open',
    mobileEmptyBody:
      'Plan store packs from a recipe, Dinner Clock, or your saved Fresh list.',
    mobileResumeAction: 'Resume saved store pack estimate',
    mobileHeaderEyebrow: (hubName: string) => `Store pack estimator · ${hubName}`,
    heading: (title: string) => `Store pack estimator: ${title}`,
    dinnerClockHeading: (guests: number, itemCount?: number) =>
      itemCount === undefined
        ? `Store pack estimator (${guests} guests)`
        : `Store pack estimator (${guests} guests · ${itemCount} ${itemCount === 1 ? 'item' : 'items'})`,
  },
} as const;
