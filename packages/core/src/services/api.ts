import type {
  CartItem,
  CookLogEntry,
  GlobalHubId,
  PartnerDispatchOrder,
} from '../types/cookbook';
import { LIVE_DISPATCH_ORDERS } from '../data/partners';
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

// Pluggable base URL & in-memory/web storage adapter for Web PWA + React Native (iOS/Android)
let configuredApiBase = '/api';
const memoryCache = new Map<string, string>();

export function configureVaDunuApi(options: { baseUrl?: string }): void {
  if (options.baseUrl) {
    configuredApiBase = options.baseUrl.replace(/\/$/, '');
    configureVoiceEngine({ apiBaseUrl: configuredApiBase });
  }
}

export const DEFAULT_FORGE_BATCHES: ForgeBatchStatus[] = [
  {
    sku: 'FORGE-01',
    name: 'FORGE 01: Wide-Floor Jollof Dutch Oven (7.5 qt)',
    batch_code: 'Batch #001',
    total_allocation: 500,
    reserved_count: 318,
    full_price_usd: 185,
    deposit_usd: 45,
    ship_window: 'Ships Q2 2027',
  },
  {
    sku: 'FORGE-02',
    name: 'FORGE 02: Kpando Ribbed Asanka & Tapoli Vessel',
    batch_code: 'Batch #001',
    total_allocation: 300,
    reserved_count: 204,
    full_price_usd: 68,
    deposit_usd: 20,
    ship_window: 'Ships Q2 2027',
  },
  {
    sku: 'FORGE-03',
    name: 'FORGE 03: Two-Zone Fire & Whole-Fish Grill Kit',
    batch_code: 'Batch #001',
    total_allocation: 250,
    reserved_count: 162,
    full_price_usd: 94,
    deposit_usd: 25,
    ship_window: 'Ships Q2 2027',
  },
  {
    sku: 'FORGE-04',
    name: 'FORGE 04: Banku Ta Hardwood Paddle & Crisp-Fry Rack',
    batch_code: 'Batch #001',
    total_allocation: 400,
    reserved_count: 241,
    full_price_usd: 46,
    deposit_usd: 15,
    ship_window: 'Ships Q2 2027',
  },
  {
    sku: 'FORGE-05',
    name: 'FORGE 05: Volta Damascus Chef Knife (8 in)',
    batch_code: 'Batch #001',
    total_allocation: 350,
    reserved_count: 211,
    full_price_usd: 148,
    deposit_usd: 35,
    ship_window: 'Ships Q2 2027',
  },
  {
    sku: 'FORGE-06',
    name: 'FORGE 06: End-Grain Iroko & Walnut Cutting Board',
    batch_code: 'Batch #001',
    total_allocation: 300,
    reserved_count: 176,
    full_price_usd: 128,
    deposit_usd: 30,
    ship_window: 'Ships Q2 2027',
  },
  {
    sku: 'FORGE-SUITE',
    name: 'FORGE COMPLETE: Founding Chef 6-Piece Suite',
    batch_code: 'Founder #001',
    total_allocation: 100,
    reserved_count: 64,
    full_price_usd: 569,
    deposit_usd: 135,
    ship_window: 'Priority Q2 2027',
  },
];

const LOCAL_PREORDER_KEY = 'va-dunu-v4-forge-batches';
const LOCAL_DISPATCH_KEY = 'va-dunu-v4-dispatch';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as T;
    }
    const mem = memoryCache.get(key);
    return mem ? (JSON.parse(mem) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, value: T): void {
  const serialized = JSON.stringify(value);
  memoryCache.set(key, serialized);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, serialized);
    }
  } catch {
    // ignore storage errors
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

export async function fetchForgeBatchStats(): Promise<{
  batches: ForgeBatchStatus[];
  live: boolean;
}> {
  const result = await apiFetch<{ batches: ForgeBatchStatus[] }>('/preorders/stats');
  if (result.ok && result.data?.batches?.length) {
    saveLocal(LOCAL_PREORDER_KEY, result.data.batches);
    return { batches: result.data.batches, live: true };
  }
  return {
    batches: loadLocal<ForgeBatchStatus[]>(LOCAL_PREORDER_KEY, DEFAULT_FORGE_BATCHES),
    live: false,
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

export async function fetchDispatchQueue(): Promise<PartnerDispatchOrder[]> {
  const result = await apiFetch<{ orders: PartnerDispatchOrder[] }>('/partners/dispatch');
  if (result.ok && result.data?.orders?.length) {
    const enriched = result.data.orders.map((ord, idx) => {
      const seedMatch = LIVE_DISPATCH_ORDERS.find((s) => s.id === ord.id) || LIVE_DISPATCH_ORDERS[idx % LIVE_DISPATCH_ORDERS.length];
      return {
        ...ord,
        hostName: ord.hostName || seedMatch?.hostName || 'Verified Host',
        repeatClientNote: ord.repeatClientNote || seedMatch?.repeatClientNote,
      };
    });
    saveLocal(LOCAL_DISPATCH_KEY, enriched);
    return enriched;
  }
  return loadLocal<PartnerDispatchOrder[]>(LOCAL_DISPATCH_KEY, LIVE_DISPATCH_ORDERS);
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

