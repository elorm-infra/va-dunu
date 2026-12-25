import type { CookTimerMetadata, WebKitchenTimer } from '../../../../packages/core/src/utils/cookTimers';
import type { Recipe } from '../../../../packages/core/src/types/cookbook';
import { cookRemaining, readCookRecovery } from './cookRecovery.ts';

export type CookTrackMode = 'kit' | 'scratch';

export interface CookSessionRecord {
  sessionKey: string;
  recipeId: string;
  recipeTitle: string;
  guests: number;
  mode: CookTrackMode;
  step: number;
  totalSteps: number;
  plan: string;
  updatedAt: number;
}

export const COOK_SESSIONS_STORAGE_KEY = 'va-dunu-mobile-cook-sessions-v1';
export const LEGACY_COOK_KEY_PREFIX = 'va-dunu-native-cook-v1:';
const MAX_SESSIONS = 20;
const MAX_REGISTRY_LENGTH = 64 * 1024;

export function makeCookSessionKey(recipeId: string, guests: number, mode: CookTrackMode): string {
  return `${recipeId}:${guests}:${mode}`;
}

export function makeLegacyCookStorageKey(recipeId: string, guests: number, mode: CookTrackMode): string {
  return `${LEGACY_COOK_KEY_PREFIX}${recipeId}:${guests}:${mode}`;
}

export function makeCookStepTimerId(sessionKey: string, stepIndex: number): string {
  return `cook:${sessionKey}:${stepIndex}`;
}

export function computeCookPlanSignature(
  recipeById: Record<string, Recipe>,
  recipeId: string,
  mode: CookTrackMode,
): {
  recipeTitle: string;
  totalSteps: number;
  plan: string;
  durationsMs: number[];
  stepLabels: string[];
} | null {
  if (!Object.hasOwn(recipeById, recipeId)) return null;
  const recipe = recipeById[recipeId];
  const isKit = mode === 'kit' && Boolean(recipe.kitMode);
  if (mode === 'kit' && !isKit) return null;
  const steps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const durationsMs = steps.map((step) => (step.timerMinutes || 0) * 60_000);
  const plan = JSON.stringify(steps.map((step, index) => [step.title, durationsMs[index]]));
  const stepLabels = steps.map((step) => step.timerLabel || step.title);
  return {
    recipeTitle: recipe.title,
    totalSteps: steps.length,
    plan,
    durationsMs,
    stepLabels,
  };
}

export function parseLegacyCookKey(
  key: string,
): { recipeId: string; guests: number; mode: CookTrackMode; sessionKey: string } | null {
  if (!key.startsWith(LEGACY_COOK_KEY_PREFIX)) return null;
  const rest = key.slice(LEGACY_COOK_KEY_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 3) return null;
  const [recipeId, rawGuests, rawMode] = parts;
  if (!recipeId || !/^[0-9]{1,2}$/.test(rawGuests)) return null;
  const guests = Number(rawGuests);
  if (guests < 1 || guests > 40) return null;
  if (rawMode !== 'kit' && rawMode !== 'scratch') return null;
  return {
    recipeId,
    guests,
    mode: rawMode,
    sessionKey: makeCookSessionKey(recipeId, guests, rawMode),
  };
}

export function readCookSessionRegistry(
  raw: string | null,
  recipeById: Record<string, Recipe>,
): CookSessionRecord[] {
  if (!raw || raw.length > MAX_REGISTRY_LENGTH) return [];
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; sessions?: unknown };
    if (parsed?.version !== 1 || !Array.isArray(parsed.sessions)) return [];
    const result: CookSessionRecord[] = [];
    const seen = new Set<string>();
    for (const item of parsed.sessions.slice(0, MAX_SESSIONS)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const row = item as Record<string, unknown>;
      const recipeId = row.recipeId;
      const guests = row.guests;
      const mode = row.mode;
      const step = row.step;
      const plan = row.plan;
      const updatedAt = row.updatedAt;
      if (
        typeof recipeId !== 'string' ||
        typeof guests !== 'number' ||
        !Number.isInteger(guests) ||
        guests < 1 ||
        guests > 40 ||
        (mode !== 'kit' && mode !== 'scratch') ||
        typeof step !== 'number' ||
        !Number.isInteger(step) ||
        typeof plan !== 'string' ||
        typeof updatedAt !== 'number' ||
        !Number.isFinite(updatedAt)
      ) {
        continue;
      }
      const sig = computeCookPlanSignature(recipeById, recipeId, mode);
      if (!sig || sig.plan !== plan || step < 0 || step >= sig.totalSteps) continue;
      const sessionKey = makeCookSessionKey(recipeId, guests, mode);
      if (seen.has(sessionKey)) continue;
      seen.add(sessionKey);
      result.push({
        sessionKey,
        recipeId,
        recipeTitle: sig.recipeTitle,
        guests,
        mode,
        step,
        totalSteps: sig.totalSteps,
        plan: sig.plan,
        updatedAt,
      });
    }
    return result.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function serializeCookSessionRegistry(sessions: readonly CookSessionRecord[]): string {
  return JSON.stringify({
    version: 1,
    sessions: sessions.slice(0, MAX_SESSIONS),
  });
}

export function upsertCookSession(
  sessions: readonly CookSessionRecord[],
  record: CookSessionRecord,
): CookSessionRecord[] {
  const filtered = sessions.filter((item) => item.sessionKey !== record.sessionKey);
  return [record, ...filtered]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SESSIONS);
}

export function removeCookSession(
  sessions: readonly CookSessionRecord[],
  sessionKey: string,
): CookSessionRecord[] {
  return sessions.filter((item) => item.sessionKey !== sessionKey);
}

export function resetCookSessionStep(
  sessions: readonly CookSessionRecord[],
  sessionKey: string,
  now: number,
): CookSessionRecord[] {
  return sessions
    .map((item) =>
      item.sessionKey === sessionKey
        ? { ...item, step: 0, updatedAt: now }
        : item
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function migrateLegacyCookEntry(
  legacyKey: string,
  rawValue: string | null,
  now: number,
  recipeById: Record<string, Recipe>,
): { session: CookSessionRecord | null; timers: WebKitchenTimer[] } {
  const parsedKey = parseLegacyCookKey(legacyKey);
  if (!parsedKey || !rawValue) return { session: null, timers: [] };

  const sig = computeCookPlanSignature(recipeById, parsedKey.recipeId, parsedKey.mode);
  if (!sig) return { session: null, timers: [] };

  const recovered = readCookRecovery(rawValue, sig.plan, sig.durationsMs);
  const timerEntries = Object.entries(recovered.timers);
  if (recovered.step === 0 && timerEntries.length === 0) {
    return { session: null, timers: [] };
  }

  const session: CookSessionRecord = {
    sessionKey: parsedKey.sessionKey,
    recipeId: parsedKey.recipeId,
    recipeTitle: sig.recipeTitle,
    guests: parsedKey.guests,
    mode: parsedKey.mode,
    step: recovered.step,
    totalSteps: sig.totalSteps,
    plan: sig.plan,
    updatedAt: now,
  };

  const timers: WebKitchenTimer[] = [];
  for (const [rawIdx, stepTimer] of timerEntries) {
    const stepIndex = Number(rawIdx);
    const durationMs = sig.durationsMs[stepIndex];
    if (!Number.isInteger(stepIndex) || !durationMs || durationMs <= 0) continue;
    const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
    const remainingMs = cookRemaining(stepTimer, now);
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const running = stepTimer.deadlineAt !== null && remainingMs > 0;
    const completed = remainingMs <= 0;
    const cookMeta: CookTimerMetadata = {
      recipeId: parsedKey.recipeId,
      stepIndex,
      guests: parsedKey.guests,
      mode: parsedKey.mode,
      sessionKey: parsedKey.sessionKey,
    };
    timers.push({
      id: makeCookStepTimerId(parsedKey.sessionKey, stepIndex),
      label: sig.stepLabels[stepIndex] || `Step ${stepIndex + 1}`,
      recipeTitle: sig.recipeTitle,
      totalSeconds,
      remainingSeconds: completed ? 0 : remainingSeconds,
      remainingMs: completed ? 0 : remainingMs,
      deadlineAt: running ? stepTimer.deadlineAt : null,
      running,
      completed,
      cookMeta,
    });
  }

  return { session, timers };
}
