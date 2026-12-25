import { GLOBAL_HUBS, HUB_BY_ID } from '../data/commerce';
import { RECIPE_BY_ID } from '../data/recipes';
import { formatScaledAmount } from '../utils/formatters';
import {
  HOSTING_SERVICES,
  hostingBriefSummary,
  hostingMenu,
  hostingSampleCities,
  type HostingBrief,
} from './preview';

export const MIN_GUESTS = 1;
export const MAX_GUESTS = 500;

export type GuestValidationResult =
  | { valid: true; value: number; error: '' }
  | { valid: false; value: null; error: string };

export const GUEST_RANGE_HINT = `${MIN_GUESTS} to ${MAX_GUESTS} guests`;
export const GUEST_EMPTY_ERROR = `Enter a number of guests from ${MIN_GUESTS} to ${MAX_GUESTS}.`;
export const GUEST_INTEGER_ERROR = `Enter a whole number from ${MIN_GUESTS} to ${MAX_GUESTS}.`;
export const GUEST_RANGE_ERROR = `Enter between ${MIN_GUESTS} and ${MAX_GUESTS} guests.`;

export function validateGuestInput(raw: string): GuestValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: null, error: GUEST_EMPTY_ERROR };
  }
  if (!/^-?\d+$/.test(trimmed)) {
    return { valid: false, value: null, error: GUEST_INTEGER_ERROR };
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < MIN_GUESTS || value > MAX_GUESTS) {
    return { valid: false, value: null, error: GUEST_RANGE_ERROR };
  }
  return { valid: true, value, error: '' };
}

export const MISSING_PIECE_BASE_ID = 'VD-003';
export const MISSING_PIECE_BASE_NAME = 'Ghana Tomato Stew Base';

export function canMarkMissingPiece(plan: Pick<HostingBrief, 'service' | 'menuId'>): boolean {
  return plan.service === 'cook' && plan.menuId === 'HP-01';
}

export function estimateMissingPiece(plan: HostingBrief, units: 'us' | 'metric'): string | null {
  const jollof = RECIPE_BY_ID['VD-009'];
  const ingredient = jollof?.ingredients.find(row => row.dependencyRecipeId === MISSING_PIECE_BASE_ID);
  const range = hostingMenu(plan.menuId)?.guestRange;
  if (
    !canMarkMissingPiece(plan) ||
    !range ||
    !Number.isInteger(plan.guests) ||
    plan.guests < range[0] ||
    plan.guests > range[1] ||
    !ingredient
  ) {
    return null;
  }
  const amount = units === 'us' ? ingredient.usAmount : ingredient.metricAmount;
  const unit = units === 'us' ? ingredient.usUnit : ingredient.metricUnit;
  if (amount === null || !Number.isFinite(amount) || amount <= 0 || !unit) return null;
  return formatScaledAmount(amount, unit, plan.guests / jollof.baseServings);
}

export const GATHERING_PLAN_KEY = 'va-dunu-gathering-plan-v1';

export type LocalGatheringPlan = HostingBrief & { needsStewBase: boolean };

export function isValidGatheringDate(value: string): boolean {
  if (value === '') return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseGatheringPlan(raw: string | null | undefined): LocalGatheringPlan | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as (Partial<HostingBrief> & { needsStewBase?: unknown }) | null;
    if (
      !p ||
      typeof p !== 'object' ||
      Array.isArray(p) ||
      !GLOBAL_HUBS.some(h => h.id === p.hubId) ||
      typeof p.city !== 'string' ||
      (p.city && !hostingSampleCities(p.hubId!).includes(p.city)) ||
      typeof p.guests !== 'number' ||
      !Number.isInteger(p.guests) ||
      p.guests < MIN_GUESTS ||
      p.guests > MAX_GUESTS ||
      typeof p.date !== 'string' ||
      !isValidGatheringDate(p.date) ||
      typeof p.menuId !== 'string' ||
      !hostingMenu(p.menuId) ||
      !HOSTING_SERVICES.some(service => service.id === p.service) ||
      typeof p.plantForward !== 'boolean'
    ) {
      return null;
    }
    const { hubId, city, guests, date, menuId, service, plantForward } = p as HostingBrief;
    return {
      hubId,
      city,
      guests,
      date,
      menuId,
      service,
      plantForward,
      needsStewBase: canMarkMissingPiece({ menuId, service }) && p.needsStewBase === true,
    };
  } catch {
    return null;
  }
}

export function isSameGatheringPlan(a: LocalGatheringPlan, b: LocalGatheringPlan): boolean {
  return (
    a.hubId === b.hubId &&
    a.city === b.city &&
    a.guests === b.guests &&
    a.date === b.date &&
    a.menuId === b.menuId &&
    a.service === b.service &&
    a.plantForward === b.plantForward &&
    a.needsStewBase === b.needsStewBase
  );
}

export function formatGatheringPlanText(plan: LocalGatheringPlan, units?: 'us' | 'metric'): string {
  const baseText = hostingBriefSummary(plan);
  if (!plan.needsStewBase || !canMarkMissingPiece(plan)) {
    return baseText;
  }
  const resolvedUnits = units ?? HUB_BY_ID[plan.hubId]?.defaultUnit ?? 'us';
  const missingPieceAmount = estimateMissingPiece(plan, resolvedUnits);
  return (
    baseText +
    `\nStill to source: ${MISSING_PIECE_BASE_NAME} for Party Jollof` +
    `${missingPieceAmount ? ` (recipe estimate: ${missingPieceAmount} for ${plan.guests} guests)` : ''}. Not ordered.`
  );
}
