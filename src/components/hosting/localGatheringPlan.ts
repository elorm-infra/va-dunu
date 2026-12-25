import {
  GATHERING_PLAN_KEY,
  parseGatheringPlan,
  type LocalGatheringPlan,
} from '../../../packages/core/src/hosting/planner';

export { GATHERING_PLAN_KEY, parseGatheringPlan, type LocalGatheringPlan };

export function readGatheringPlan(): LocalGatheringPlan | null {
  try {
    return parseGatheringPlan(window.localStorage.getItem(GATHERING_PLAN_KEY));
  } catch {
    return null;
  }
}
