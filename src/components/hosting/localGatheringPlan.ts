import {
  GATHERING_PLAN_KEY,
  parseGatheringPlan,
  type LocalGatheringPlan,
} from '@va-dunu/core';

export { GATHERING_PLAN_KEY, parseGatheringPlan, type LocalGatheringPlan };

export function readGatheringPlan(): LocalGatheringPlan | null {
  try {
    return parseGatheringPlan(window.localStorage.getItem(GATHERING_PLAN_KEY));
  } catch {
    return null;
  }
}
