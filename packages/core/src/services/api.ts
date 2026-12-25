import type {
  CartItem,
  CookLogEntry,
  GlobalHubId,
  PartnerDispatchOrder,
} from '../types/cookbook';
import { configureVoiceEngine } from '../utils/voiceEngine';
import { fetchLidVerification, type LidLookupResult } from './lidVerification';
export type { QrBatchRecord } from './lidVerification';

export interface ForgeBatchStatus {
  sku: string;
  name: string;
  batch_code: string;
  total_allocation: number;
  reserved_count: number;
  full_price_usd: number;
  deposit_usd: number;
  ship_window: string;
}

export interface ForgeReservationResult {
  id: string;
  sku: string;
  productName: string;
  serialNumber: number;
  totalAllocation: number;
  finish: string;
  paymentPlan: 'deposit' | 'full';
  amountChargedUsd: number;
  shipWindow: string;
  stripeIntentId: string;
  stripeMode: string;
  createdAt: string;
  persistedToBackend: boolean;
}

export interface OrderConfirmation {
  id: string;
  hubId: GlobalHubId;
  currencyCode: string;
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  split: {
    bulkSupplyUsd: number;
    platformFeeUsd: number;
    partnerPayoutUsd: number;
  };
  stripeIntentId: string;
  stripeTransferGroup: string;
  stripeMode: string;
  createdAt: string;
  persistedToBackend: boolean;
}

export interface BackendHealth {
  connected: boolean;
  engine: string;
  stripeConnectMode: string;
  cookLogsEnabled: boolean;
  geminiTtsEnabled?: boolean;
}

export type ApiFetchResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; kind: 'disabled'; status: 503; code: 'COMMERCE_DISABLED'; message?: string }
  | { ok: false; kind: 'http'; status: number; code?: string; message?: string }
  | { ok: false; kind: 'timeout' }
  | { ok: false; kind: 'network'; error: unknown };
// A reachable prototype API is not evidence of authorization or settlement.
export const COMMERCE_PREVIEW_MESSAGE = 'Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.';
export class CommercePreviewError extends Error {
  constructor() {
    super(COMMERCE_PREVIEW_MESSAGE);
    this.name = 'CommercePreviewError';
  }
}

// Pluggable base URL for Web PWA + React Native (iOS/Android)
let configuredApiBase = '/api';

export function configureVaDunuApi(options: { baseUrl?: string }): void {
  if (options.baseUrl) {
    configuredApiBase = options.baseUrl.replace(/\/$/, '');
    configureVoiceEngine({ apiBaseUrl: configuredApiBase });
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<ApiFetchResult<T>> {
  const { timeoutMs = 3500, ...fetchInit } = init || {};
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetch(`${configuredApiBase}${path}`, {
      ...fetchInit,
      headers: {
        'Content-Type': 'application/json',
        ...(fetchInit.headers || {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      let body: Record<string, unknown> | null = null;
      try {
        const parsed = await res.json();
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          body = parsed as Record<string, unknown>;
        }
      } catch {
        // Non-JSON error response body
      }
      const code = typeof body?.code === 'string' ? body.code : undefined;
      const message = typeof body?.error === 'string' ? body.error : undefined;
      if (res.status === 503 && code === 'COMMERCE_DISABLED') {
        return { ok: false, kind: 'disabled', status: 503, code: 'COMMERCE_DISABLED', message };
      }
      return { ok: false, kind: 'http', status: res.status, code, message };
    }
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === 'AbortError')) {
      return { ok: false, kind: 'timeout' };
    }
    return { ok: false, kind: 'network', error };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  const result = await apiFetch<{
    status: string;
    engine: string;
    stripeConnectMode: string;
    demoMode?: boolean;
    cookLogsEnabled?: boolean;
    geminiTtsEnabled?: boolean;
    geminiTtsAuthRequired?: boolean;
  }>('/health');
  if (result.ok && result.data.status === 'ok') {
    const geminiTtsEnabled = Boolean(result.data.geminiTtsEnabled);
    const liveTtsAuthRequired =
      result.data.geminiTtsAuthRequired !== undefined
        ? Boolean(result.data.geminiTtsAuthRequired)
        : !result.data.demoMode;
    configureVoiceEngine({
      apiBaseUrl: configuredApiBase,
      liveTtsEnabled: geminiTtsEnabled,
      liveTtsAuthRequired,
    });
    return {
      connected: true,
      engine: result.data.engine || 'node-sqlite',
      stripeConnectMode: result.data.stripeConnectMode || 'connect_test_mode',
      cookLogsEnabled: Boolean(result.data.cookLogsEnabled),
      geminiTtsEnabled,
    };
  }
  configureVoiceEngine({ liveTtsEnabled: false, liveTtsAuthRequired: true });
  return {
    connected: false,
    engine: 'local-offline-cache',
    stripeConnectMode: 'offline_preview',
    cookLogsEnabled: false,
    geminiTtsEnabled: false,
  };
}
export async function submitForgePreorder(payload: {
  sku: string;
  finish: string;
  paymentPlan: 'deposit' | 'full';
  hubId: GlobalHubId;
  currencyCode: string;
  customerName: string;
  customerEmail: string;
  city: string;
}): Promise<{ reservation: ForgeReservationResult; batches: ForgeBatchStatus[] }> {
  void payload;
  throw new CommercePreviewError();
}

export async function submitCheckoutOrder(payload: {
  hubId: GlobalHubId;
  currencyCode: string;
  items: CartItem[];
  shippingUsd: number;
}): Promise<OrderConfirmation> {
  void payload;
  throw new CommercePreviewError();
}

export async function advanceDispatchOrderStage(
  orderId: string,
  currentOrders: PartnerDispatchOrder[]
): Promise<PartnerDispatchOrder[]> {
  void orderId;
  void currentOrders;
  throw new CommercePreviewError();
}

export async function submitPartnerApplication(payload: {
  kitchenName: string;
  city: string;
  hubId: GlobalHubId;
  email?: string;
}): Promise<{ id: string; persistedToBackend: boolean }> {
  void payload;
  throw new CommercePreviewError();
}

export function verifyQrBatchCode(code: string, signal?: AbortSignal): Promise<LidLookupResult> {
  return fetchLidVerification(configuredApiBase, code, signal);
}

export async function fetchCookLogs(): Promise<Record<string, CookLogEntry> | null> {
  const result = await apiFetch<{ cookLogs: Record<string, CookLogEntry> }>('/cook-logs');
  return result.ok ? result.data?.cookLogs || null : null;
}

export async function syncCookLogToBackend(entry: CookLogEntry): Promise<boolean> {
  const result = await apiFetch<{ saved: boolean }>(
    `/cook-logs/${encodeURIComponent(entry.recipeId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(entry),
    }
  );
  return result.ok && Boolean(result.data?.saved);
}

export async function deleteCookLogFromBackend(recipeId: string): Promise<boolean> {
  const result = await apiFetch<{ deleted: boolean }>(
    `/cook-logs/${encodeURIComponent(recipeId)}`,
    {
      method: 'DELETE',
    }
  );
  return result.ok && Boolean(result.data?.deleted);
}

export interface HostBookingConfirmation {
  id: string;
  partnerId: string;
  partnerName: string;
  occasion: string;
  guests: number;
  eventDate: string;
  serveTime: string;
  totalUsd: number;
  depositUsd: number;
  createdAt: string;
  persistedToBackend: boolean;
}

export async function submitHostBooking(payload: {
  partnerId: string;
  partnerName: string;
  hubId: GlobalHubId;
  city: string;
  occasion: string;
  serviceMode: 'diy-bulk' | 'partner-dropoff' | 'partner-livefire';
  guests: number;
  eventDate: string;
  serveTime: string;
  hostName: string;
  hostEmail: string;
  totalUsd: number;
  depositUsd: number;
}): Promise<HostBookingConfirmation> {
  void payload;
  throw new CommercePreviewError();
}

export interface SubmittedChefReview {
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

export function loadLocalChefReviews(partnerId: string): SubmittedChefReview[] {
  void partnerId;
  // Legacy prototype reviews have no verified transaction provenance.
  return [];
}

export async function submitChefReview(
  partnerId: string,
  payload: {
    hostName: string;
    city: string;
    occasion: string;
    guests: number;
    rating: number;
    quote: string;
    repeatHost?: boolean;
  }
): Promise<SubmittedChefReview> {
  void partnerId;
  void payload;
  throw new CommercePreviewError();
}

export interface CommissaryReservationConfirmation {
  id: string;
  kitchenId: string;
  kitchenName: string;
  partnerName: string;
  planType: 'shift' | 'monthly-pass';
  shiftLabel: string;
  shiftDate: string;
  walkInBulkDrop: boolean;
  totalUsd: number;
  createdAt: string;
  persistedToBackend: boolean;
}

export async function submitCommissaryReservation(payload: {
  kitchenId: string;
  kitchenName: string;
  hubId: GlobalHubId;
  partnerName: string;
  planType: 'shift' | 'monthly-pass';
  shiftLabel: string;
  shiftDate: string;
  walkInBulkDrop: boolean;
  totalUsd: number;
}): Promise<CommissaryReservationConfirmation> {
  void payload;
  throw new CommercePreviewError();
}

// ========================================================
// MEAL KIT VERIFIED COOK REVIEWS
// ========================================================

export interface SubmittedKitReview {
  id: string;
  cookName: string;
  city: string;
  tierCooked: string;
  rating: number;
  quote: string;
  dateLabel: string;
  firstTimeGhanaianCook?: boolean;
}

export function loadLocalKitReviews(kitId: string): SubmittedKitReview[] {
  void kitId;
  // Legacy prototype reviews have no verified transaction provenance.
  return [];
}

export async function submitKitReview(
  kitId: string,
  payload: {
    cookName: string;
    city: string;
    tierCooked: string;
    rating: number;
    quote: string;
    firstTimeGhanaianCook?: boolean;
  }
): Promise<SubmittedKitReview> {
  void kitId;
  void payload;
  throw new CommercePreviewError();
}

