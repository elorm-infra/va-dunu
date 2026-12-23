import type { CartItem } from '../types/cookbook';
import {
  computeThreeBoxBundle,
  PRODUCT_BY_ID,
  type ThreeBoxBundleSummary,
} from '../data/commerce';

export const THREE_BOX_BUNDLE_MAX_SLOTS = 3 as const;

export const THREE_BOX_BUNDLE_BOX_SIZES = [
  { id: 'table', name: 'Table', feeds: '4–6 per box', bagLabel: 'Table Boxes (4–6 ea)' },
  { id: 'gathering', name: 'Gathering', feeds: '8–10 per box', bagLabel: 'Gathering Boxes (8–10 ea)' },
] as const;

export const THREE_BOX_BUNDLE_SPICE_LEVELS = [
  'Mild',
  'House Medium',
  'Accra Fire',
] as const;

export const THREE_BOX_BUNDLE_FULL_NOTICE =
  '3 of 3 boxes selected. Remove a box to swap in another kit.';

export const THREE_BOX_BUNDLE_PREVIEW_NAME = '3-Box Ghana Feast Bundle Preview';

export type ThreeBoxBundleSizeOption = (typeof THREE_BOX_BUNDLE_BOX_SIZES)[number];
export type ThreeBoxBundleSizeId = ThreeBoxBundleSizeOption['id'];
export type ThreeBoxBundleSpiceLevel = (typeof THREE_BOX_BUNDLE_SPICE_LEVELS)[number];

export interface ThreeBoxBundleState {
  kitIds: string[];
  sizeId: ThreeBoxBundleSizeId;
  spiceLevel: ThreeBoxBundleSpiceLevel;
  fullBundleFeedback: string | null;
  fullBundleAttemptCount: number;
  saved: boolean;
}

export function createThreeBoxBundleState(): ThreeBoxBundleState {
  return {
    kitIds: [],
    sizeId: 'table',
    spiceLevel: 'House Medium',
    fullBundleFeedback: null,
    fullBundleAttemptCount: 0,
    saved: false,
  };
}

export function getThreeBoxBundleSizeOption(
  sizeId: ThreeBoxBundleSizeId
): ThreeBoxBundleSizeOption {
  return (
    THREE_BOX_BUNDLE_BOX_SIZES.find((option) => option.id === sizeId) ??
    THREE_BOX_BUNDLE_BOX_SIZES[0]
  );
}

export function getThreeBoxBundleSummary(
  state: Pick<ThreeBoxBundleState, 'kitIds' | 'sizeId'>
): ThreeBoxBundleSummary {
  return computeThreeBoxBundle(state.kitIds, state.sizeId);
}

export function addThreeBoxBundleKit(
  state: ThreeBoxBundleState,
  kitId: string
): ThreeBoxBundleState {
  if (!PRODUCT_BY_ID[kitId]) return state;
  if (state.kitIds.length >= THREE_BOX_BUNDLE_MAX_SLOTS) {
    return {
      ...state,
      fullBundleFeedback: THREE_BOX_BUNDLE_FULL_NOTICE,
      fullBundleAttemptCount: state.fullBundleAttemptCount + 1,
    };
  }
  return {
    ...state,
    kitIds: [...state.kitIds, kitId],
    fullBundleFeedback: null,
    saved: false,
  };
}

export function removeThreeBoxBundleSlot(
  state: ThreeBoxBundleState,
  slotIndex: number
): ThreeBoxBundleState {
  if (slotIndex < 0 || slotIndex >= state.kitIds.length) return state;
  return {
    ...state,
    kitIds: state.kitIds.filter((_, index) => index !== slotIndex),
    fullBundleFeedback: null,
    saved: false,
  };
}

export function removeThreeBoxBundleKit(
  state: ThreeBoxBundleState,
  kitId: string
): ThreeBoxBundleState {
  const index = state.kitIds.lastIndexOf(kitId);
  if (index === -1) return state;
  return removeThreeBoxBundleSlot(state, index);
}

export function setThreeBoxBundleSize(
  state: ThreeBoxBundleState,
  sizeId: ThreeBoxBundleSizeId
): ThreeBoxBundleState {
  if (!THREE_BOX_BUNDLE_BOX_SIZES.some((option) => option.id === sizeId)) {
    return state;
  }
  if (state.sizeId === sizeId) return state;
  return {
    ...state,
    sizeId,
    saved: false,
  };
}

export function setThreeBoxBundleSpiceLevel(
  state: ThreeBoxBundleState,
  spiceLevel: ThreeBoxBundleSpiceLevel
): ThreeBoxBundleState {
  if (!THREE_BOX_BUNDLE_SPICE_LEVELS.includes(spiceLevel)) {
    return state;
  }
  if (state.spiceLevel === spiceLevel) return state;
  return {
    ...state,
    spiceLevel,
    saved: false,
  };
}

export function markThreeBoxBundleSaved(
  state: ThreeBoxBundleState
): ThreeBoxBundleState {
  if (state.saved) return state;
  return {
    ...state,
    saved: true,
  };
}

export function resetThreeBoxBundle(): ThreeBoxBundleState {
  return createThreeBoxBundleState();
}

export function buildThreeBoxBundleCartItem(
  state: Pick<ThreeBoxBundleState, 'kitIds' | 'sizeId' | 'spiceLevel'>
): Omit<CartItem, 'id'> | null {
  const validKitIds = state.kitIds
    .filter((id) => Boolean(PRODUCT_BY_ID[id]))
    .slice(0, THREE_BOX_BUNDLE_MAX_SLOTS);
  const summary = computeThreeBoxBundle(validKitIds, state.sizeId);
  if (!summary.isComplete) return null;

  const sizeOption = getThreeBoxBundleSizeOption(state.sizeId);
  const names = validKitIds
    .map((id) => PRODUCT_BY_ID[id].name.replace(/(?: Box)? Kit$/, ''))
    .join(' + ');

  return {
    productId: `BUNDLE-3BOX-${sizeOption.id}-${validKitIds.join('-')}`,
    name: THREE_BOX_BUNDLE_PREVIEW_NAME,
    category: 'Meal Kits',
    variantLabel: `${names} · ${sizeOption.bagLabel} · ${state.spiceLevel}`,
    unitPriceUsd: summary.bundlePriceUsd,
    quantity: 1,
    image: PRODUCT_BY_ID[validKitIds[0]].image || './images/hero-ghana-table.jpg',
  };
}
