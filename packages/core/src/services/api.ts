import type {
  CartItem,
  CookLogEntry,
  GlobalHubId,
  PartnerDispatchOrder,
} from '../types/cookbook';
import { LIVE_DISPATCH_ORDERS } from '../data/partners';
import { configureVoiceEngine } from '../utils/voiceEngine';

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

export interface QrBatchRecord {
  code: string;
  product_id: string;
  recipe_id: string;
  default_guests: number;
  origin_trace: string;
  packed_at_hub: string;
  fresh_date: string;
  heat_profile: string;
  verifiedByServer?: boolean;
}

export interface BackendHealth {
  connected: boolean;
  engine: string;
  stripeConnectMode: string;
  geminiTtsEnabled?: boolean;
}

export interface GroceryHandoffResult {
  id: string;
  providerId: string;
  providerName: string;
  hubId: GlobalHubId;
  itemCount: number;
  estimatedGroceryUsd: number;
  affiliateEstUsd: number;
  idpMode: string;
  idpEndpoint: string;
  idpPayload: Record<string, unknown>;
  checkoutUrl: string;
  createdAt: string;
  persistedToBackend: boolean;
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

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${configuredApiBase}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  const data = await apiFetch<{
    status: string;
    engine: string;
    stripeConnectMode: string;
    geminiTtsEnabled?: boolean;
  }>('/health');
  if (data && data.status === 'ok') {
    const geminiTtsEnabled = Boolean(data.geminiTtsEnabled);
    configureVoiceEngine({ apiBaseUrl: configuredApiBase, liveTtsEnabled: geminiTtsEnabled });
    return {
      connected: true,
      engine: data.engine || 'node-sqlite',
      stripeConnectMode: data.stripeConnectMode || 'connect_test_mode',
      geminiTtsEnabled,
    };
  }
  configureVoiceEngine({ liveTtsEnabled: false });
  return {
    connected: false,
    engine: 'local-offline-cache',
    stripeConnectMode: 'offline_preview',
    geminiTtsEnabled: false,
  };
}

export async function fetchForgeBatchStats(): Promise<{
  batches: ForgeBatchStatus[];
  live: boolean;
}> {
  const data = await apiFetch<{ batches: ForgeBatchStatus[] }>('/preorders/stats');
  if (data?.batches?.length) {
    saveLocal(LOCAL_PREORDER_KEY, data.batches);
    return { batches: data.batches, live: true };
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
  const data = await apiFetch<{
    reservation: Omit<ForgeReservationResult, 'persistedToBackend'>;
    batch: ForgeBatchStatus;
  }>('/preorders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (data?.reservation) {
    const refreshed = await fetchForgeBatchStats();
    return {
      reservation: { ...data.reservation, persistedToBackend: true },
      batches: refreshed.batches,
    };
  }

  const localBatches = loadLocal<ForgeBatchStatus[]>(LOCAL_PREORDER_KEY, DEFAULT_FORGE_BATCHES);
  const target = localBatches.find((b) => b.sku === payload.sku) || localBatches[0];
  const nextSerial = Math.min(target.total_allocation, target.reserved_count + 1);
  const amountChargedUsd =
    payload.paymentPlan === 'full' ? target.full_price_usd : target.deposit_usd;

  return {
    reservation: {
      id: `FRG-${payload.hubId.toUpperCase()}-${String(nextSerial).padStart(4, '0')}`,
      sku: target.sku,
      productName: target.name,
      serialNumber: nextSerial,
      totalAllocation: target.total_allocation,
      finish: payload.finish,
      paymentPlan: payload.paymentPlan,
      amountChargedUsd,
      shipWindow: target.ship_window,
      stripeIntentId: `pi_forge_local_${Math.floor(100000 + Math.random() * 899999)}`,
      stripeMode: 'local_offline_mode',
      createdAt: new Date().toISOString(),
      persistedToBackend: false,
    },
    batches: localBatches,
  };
}

export async function submitCheckoutOrder(payload: {
  hubId: GlobalHubId;
  currencyCode: string;
  items: CartItem[];
  shippingUsd: number;
}): Promise<OrderConfirmation> {
  const data = await apiFetch<{ order: Omit<OrderConfirmation, 'persistedToBackend'> }>('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (data?.order) {
    return { ...data.order, persistedToBackend: true };
  }

  const subtotalUsd = payload.items.reduce((sum, i) => sum + i.unitPriceUsd * i.quantity, 0);
  const totalUsd = subtotalUsd + payload.shippingUsd;
  let bulkSupplyUsd = 0;
  let platformFeeUsd = 0;
  let partnerPayoutUsd = 0;
  for (const item of payload.items) {
    const lineTotal = item.unitPriceUsd * item.quantity;
    if (item.category === 'Event Fulfillment') {
      const bulk = Math.round(lineTotal * 0.34);
      const fee = Math.round(lineTotal * 0.12);
      bulkSupplyUsd += bulk;
      platformFeeUsd += fee;
      partnerPayoutUsd += Math.max(0, lineTotal - bulk - fee);
    } else {
      bulkSupplyUsd += lineTotal;
    }
  }

  return {
    id: `VD-${payload.hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
    hubId: payload.hubId,
    currencyCode: payload.currencyCode,
    subtotalUsd,
    shippingUsd: payload.shippingUsd,
    totalUsd,
    split: { bulkSupplyUsd, platformFeeUsd, partnerPayoutUsd },
    stripeIntentId: `pi_ord_local_${Math.floor(100000 + Math.random() * 899999)}`,
    stripeTransferGroup: `grp_local_${Math.floor(1000 + Math.random() * 8999)}`,
    stripeMode: 'local_offline_mode',
    createdAt: new Date().toISOString(),
    persistedToBackend: false,
  };
}

export async function fetchDispatchQueue(): Promise<PartnerDispatchOrder[]> {
  const data = await apiFetch<{ orders: PartnerDispatchOrder[] }>('/partners/dispatch');
  if (data?.orders?.length) {
    const enriched = data.orders.map((ord, idx) => {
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
  const STAGES: PartnerDispatchOrder['stage'][] = [
    'Bulk kit shipped',
    'Prep in progress',
    'Temp check verified',
    'Dispatched',
  ];
  const data = await apiFetch<{ id: string; stage: PartnerDispatchOrder['stage'] }>(
    `/partners/dispatch/${encodeURIComponent(orderId)}/stage`,
    { method: 'PATCH' }
  );

  const updated = currentOrders.map((ord) => {
    if (ord.id !== orderId) return ord;
    const nextStage =
      data?.stage || STAGES[(STAGES.indexOf(ord.stage) + 1) % STAGES.length];
    return { ...ord, stage: nextStage };
  });
  saveLocal(LOCAL_DISPATCH_KEY, updated);
  return updated;
}

export async function submitPartnerApplication(payload: {
  kitchenName: string;
  city: string;
  hubId: GlobalHubId;
  email?: string;
}): Promise<{ id: string; persistedToBackend: boolean }> {
  const data = await apiFetch<{ application: { id: string } }>('/partners/applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (data?.application?.id) {
    return { id: data.application.id, persistedToBackend: true };
  }
  return {
    id: `APP-${payload.hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
    persistedToBackend: false,
  };
}

export async function verifyQrBatchCode(code: string): Promise<QrBatchRecord | null> {
  const normalized = code.trim().toUpperCase();
  const data = await apiFetch<{ batch: QrBatchRecord; verifiedByServer: boolean }>(
    `/batches/${encodeURIComponent(normalized)}`
  );
  if (data?.batch) {
    return { ...data.batch, verifiedByServer: true };
  }
  return null;
}

export async function fetchCookLogs(): Promise<Record<string, CookLogEntry> | null> {
  const data = await apiFetch<{ cookLogs: Record<string, CookLogEntry> }>('/cook-logs');
  return data?.cookLogs || null;
}

export async function syncCookLogToBackend(entry: CookLogEntry): Promise<boolean> {
  const data = await apiFetch<{ saved: boolean }>(
    `/cook-logs/${encodeURIComponent(entry.recipeId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(entry),
    }
  );
  return Boolean(data?.saved);
}

export async function createGroceryCheckoutHandoff(payload: {
  mode: 'recipe' | 'shopping_list';
  hubId: GlobalHubId;
  providerId: string;
  providerName: string;
  title: string;
  servings: number;
  cookTimeMinutes: number;
  imageUrl?: string;
  instructions?: string[];
  ingredients: {
    name: string;
    quantity: number | null;
    idpUnit: string;
    displayAmount: string;
  }[];
  fallbackUrl: string;
  estimatedGroceryUsd: number;
  partnerLinkbackUrl?: string;
}): Promise<GroceryHandoffResult> {
  const linkback = payload.partnerLinkbackUrl || 'https://elorm-infra.github.io/va-dunu/';
  const data = await apiFetch<{ handoff: Omit<GroceryHandoffResult, 'persistedToBackend'> }>(
    '/grocery/checkout-link',
    {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        partnerLinkbackUrl: linkback,
      }),
    }
  );

  if (data?.handoff) {
    return { ...data.handoff, persistedToBackend: true };
  }

  const isRecipe = payload.mode === 'recipe';
  const idpEndpoint = isRecipe
    ? 'https://connect.instacart.com/idp/v1/products/recipe'
    : 'https://connect.instacart.com/idp/v1/products/products_link';

  const idpPayload = isRecipe
    ? {
        title: payload.title,
        author: 'Va Dunu',
        servings: payload.servings,
        cooking_time: payload.cookTimeMinutes,
        instructions: payload.instructions?.slice(0, 8) || ['Follow step-by-step timers inside Va Dunu.'],
        ingredients: payload.ingredients.map((ing) => ({
          name: ing.name,
          display_text: `${ing.displayAmount} ${ing.name}`.trim(),
          measurements: [{ quantity: ing.quantity && ing.quantity > 0 ? ing.quantity : 1, unit: ing.idpUnit }],
        })),
        landing_page_configuration: {
          partner_linkback_url: linkback,
          enable_pantry_items: true,
        },
      }
    : {
        title: payload.title,
        link_type: 'shopping_list',
        line_items: payload.ingredients.map((ing) => ({
          name: ing.name,
          display_text: `${ing.displayAmount} ${ing.name}`.trim(),
          quantity: ing.quantity && ing.quantity > 0 ? ing.quantity : 1,
          unit: ing.idpUnit,
        })),
        landing_page_configuration: {
          partner_linkback_url: linkback,
        },
      };

  return {
    id: `GRC-${payload.hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
    providerId: payload.providerId,
    providerName: payload.providerName,
    hubId: payload.hubId,
    itemCount: payload.ingredients.length,
    estimatedGroceryUsd: payload.estimatedGroceryUsd,
    affiliateEstUsd: Number((payload.estimatedGroceryUsd * 0.03).toFixed(2)),
    idpMode: 'idp_client_preview',
    idpEndpoint,
    idpPayload,
    checkoutUrl: payload.fallbackUrl,
    createdAt: new Date().toISOString(),
    persistedToBackend: false,
  };
}

// ========================================================
// HOST BOOKINGS, CHEF REVIEWS & COMMISSARY RESERVATIONS
// ========================================================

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
  const res = await apiFetch<{ booking: HostBookingConfirmation }>('/bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res?.booking) return res.booking;

  return {
    id: `BKG-${Math.floor(100000 + Math.random() * 900000)}`,
    partnerId: payload.partnerId,
    partnerName: payload.partnerName,
    occasion: payload.occasion,
    guests: payload.guests,
    eventDate: payload.eventDate,
    serveTime: payload.serveTime,
    totalUsd: payload.totalUsd,
    depositUsd: payload.depositUsd,
    createdAt: new Date().toISOString(),
    persistedToBackend: false,
  };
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

const LOCAL_REVIEWS_KEY = 'va-dunu-v8-chef-reviews';

export function loadLocalChefReviews(partnerId: string): SubmittedChefReview[] {
  const all = loadLocal<Record<string, SubmittedChefReview[]>>(LOCAL_REVIEWS_KEY, {});
  return all[partnerId] || [];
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
  const res = await apiFetch<{ review: SubmittedChefReview }>(
    `/partners/${encodeURIComponent(partnerId)}/reviews`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  const review: SubmittedChefReview = res?.review || {
    id: `REV-${Math.floor(100000 + Math.random() * 900000)}`,
    hostName: payload.hostName || 'Verified Host',
    city: payload.city,
    occasion: payload.occasion,
    guests: payload.guests,
    rating: payload.rating,
    quote: payload.quote,
    dateLabel: 'Just now',
    repeatHost: payload.repeatHost,
  };
  const all = loadLocal<Record<string, SubmittedChefReview[]>>(LOCAL_REVIEWS_KEY, {});
  saveLocal(LOCAL_REVIEWS_KEY, { ...all, [partnerId]: [review, ...(all[partnerId] || [])] });
  return review;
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
  const res = await apiFetch<{ reservation: CommissaryReservationConfirmation }>(
    '/commissary/reservations',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  if (res?.reservation) return res.reservation;

  return {
    id: `COM-${Math.floor(100000 + Math.random() * 900000)}`,
    kitchenId: payload.kitchenId,
    kitchenName: payload.kitchenName,
    partnerName: payload.partnerName,
    planType: payload.planType,
    shiftLabel: payload.shiftLabel,
    shiftDate: payload.shiftDate,
    walkInBulkDrop: payload.walkInBulkDrop,
    totalUsd: payload.totalUsd,
    createdAt: new Date().toISOString(),
    persistedToBackend: false,
  };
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

const LOCAL_KIT_REVIEWS_KEY = 'va-dunu-v11-kit-reviews';

export function loadLocalKitReviews(kitId: string): SubmittedKitReview[] {
  const all = loadLocal<Record<string, SubmittedKitReview[]>>(LOCAL_KIT_REVIEWS_KEY, {});
  return all[kitId] || [];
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
  const res = await apiFetch<{ review: SubmittedKitReview }>(
    `/kits/${encodeURIComponent(kitId)}/reviews`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  const review: SubmittedKitReview = res?.review || {
    id: `KREV-${Math.floor(100000 + Math.random() * 900000)}`,
    cookName: payload.cookName || 'Home Cook',
    city: payload.city || 'Verified Kitchen',
    tierCooked: payload.tierCooked || 'Table Box (4–6)',
    rating: Math.max(1, Math.min(5, payload.rating)),
    quote: payload.quote,
    dateLabel: 'Just now',
    firstTimeGhanaianCook: payload.firstTimeGhanaianCook,
  };
  const all = loadLocal<Record<string, SubmittedKitReview[]>>(LOCAL_KIT_REVIEWS_KEY, {});
  saveLocal(LOCAL_KIT_REVIEWS_KEY, { ...all, [kitId]: [review, ...(all[kitId] || [])] });
  return review;
}

