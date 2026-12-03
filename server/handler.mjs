import crypto from 'node:crypto';
import { getStore, HttpError } from './store.mjs';
import {
  DEFAULT_LIVE_TTS_MODEL,
  DEFAULT_VOICE_NAME,
  synthesizeGeminiSpeech,
} from './geminiTts.mjs';

const ttsCache = new Map();
const TTS_CACHE_LIMIT = 120;

const DISPATCH_STAGES = [
  'Bulk kit shipped',
  'Prep in progress',
  'Temp check verified',
  'Dispatched',
];

function sendJson(res, statusCode, payload, headers = {}) {
  res.writeHead(statusCode, {
    ...headers,
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try {
      return Promise.resolve(req.body ? JSON.parse(req.body) : {});
    } catch {
      return Promise.reject(new HttpError(400, 'Invalid JSON payload'));
    }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new HttpError(413, 'Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function createStripeSplitReference(prefix, totalUsd, hubId) {
  const token = crypto.randomBytes(6).toString('hex');
  return {
    stripeMode: 'connect_test_mode',
    stripeIntentId: `pi_${prefix}_${hubId}_${token}`,
    stripeTransferGroup: `grp_vadunu_${token}`,
    amountCents: Math.round(totalUsd * 100),
  };
}

export async function handleApiRequest(req, res, options = {}) {
  const env = options.env || process.env;
  // Existing transactional endpoints are prototype-only until authorization and payment integration ship.
  const localDemo = env.VA_DUNU_ENABLE_LOCAL_DEMO_API === 'true' &&
    env.NODE_ENV !== 'production' && !env.VERCEL && !env.VERCEL_ENV && !env.VERCEL_URL &&
    !env.SUPABASE_URL && !env.SUPABASE_SERVICE_ROLE_KEY && !env.STRIPE_SECRET_KEY;
  const INSTACART_API_KEY = env.INSTACART_API_KEY || '';
  const INSTACART_API_BASE = env.INSTACART_API_BASE || 'https://connect.instacart.com';
  const GEMINI_API_KEY = env.GEMINI_API_KEY || '';
  const PUBLIC_SITE_URL = (
    env.PUBLIC_SITE_URL ||
    (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : 'https://elorm-infra.github.io/va-dunu')
  ).replace(/\/$/, '');

  if (!req.url) return sendJson(res, 400, { error: 'Missing URL' });
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    return res.end();
  }

  const parsedUrl = new URL(req.url, 'http://localhost');
  const pathname = parsedUrl.pathname.startsWith('/api')
    ? parsedUrl.pathname
    : `/api${parsedUrl.pathname.startsWith('/') ? '' : '/'}${parsedUrl.pathname}`;

  try {
    // 0. Live Gemini 3.8 TTS synthesis (non-commerce, optional, cached in memory; works without DB)
    if (req.method === 'POST' && pathname === '/api/tts') {
      if (!GEMINI_API_KEY) {
        return sendJson(res, 503, { error: 'Gemini live TTS is not configured on this server.' });
      }
      const body = await readBody(req);
      const text = String(body.text || '').trim();
      const style = String(body.style || '').trim();
      if (!text || text.length > 900) {
        return sendJson(res, 400, { error: 'Text must be between 1 and 900 characters.' });
      }
      const model = env.GEMINI_TTS_LIVE_MODEL || DEFAULT_LIVE_TTS_MODEL;
      const voiceName = env.GEMINI_VOICE_NAME || DEFAULT_VOICE_NAME;
      const voiceId = env.GEMINI_VOICE_ID || '';
      const cacheKey = `${model}|${voiceId || voiceName}|${style}|${text}`;

      let cached = ttsCache.get(cacheKey);
      if (!cached) {
        cached = await synthesizeGeminiSpeech({
          apiKey: GEMINI_API_KEY,
          text,
          style: style || undefined,
          model,
          voiceName,
          voiceId,
          fetchImpl: options.fetchImpl || fetch,
        });
        if (ttsCache.size >= TTS_CACHE_LIMIT) {
          const oldestKey = ttsCache.keys().next().value;
          if (oldestKey) ttsCache.delete(oldestKey);
        }
        ttsCache.set(cacheKey, cached);
      }

      res.writeHead(200, {
        'Content-Type': cached.contentType,
        'Content-Length': String(cached.audioBuffer.length),
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
      });
      return res.end(cached.audioBuffer);
    }

    if (!localDemo) {
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'va-dunu-api',
          engine: 'disabled',
          stripeConnectMode: 'disabled',
          commerceEnabled: false,
          geminiTtsEnabled: Boolean(GEMINI_API_KEY),
        });
      }
      if (req.method === 'GET' && (pathname === '/api/batches' || pathname.startsWith('/api/batches/'))) {
        return sendJson(res, 503, { status: 'unavailable' }, { 'Cache-Control': 'no-store' });
      }
      return sendJson(res, 503, { error: 'Prototype API unavailable. Live commerce has not been enabled.', code: 'COMMERCE_DISABLED' });
    }

    const store = options.store || (await getStore(env));

    // 1. Health, Stripe Connect, Instacart IDP & Gemini TTS Status
    if (req.method === 'GET' && pathname === '/api/health') {
      const counts = await store.getHealthCounts();
      return sendJson(res, 200, {
        status: 'ok',
        service: 'va-dunu-api',
        engine: store.engine,
        stripeConnectMode: 'connect_test_mode',
        commerceEnabled: false,
        demoMode: true,
        instacartIdpMode: INSTACART_API_KEY ? 'live_idp' : 'idp_sandbox_ready',
        geminiTtsEnabled: Boolean(GEMINI_API_KEY),
        ordersCount: counts.ordersCount,
        preordersCount: counts.preordersCount,
        groceryHandoffsCount: counts.groceryHandoffsCount,
        timestamp: new Date().toISOString(),
      });
    }

    // These routes are reachable only in the local demo; seeded rows are not registry evidence.
    if (req.method === 'GET' && pathname === '/api/batches') {
      const rows = await store.listQrBatches();
      return sendJson(res, 200, { batches: rows, demoMode: true, verifiedByServer: false }, { 'Cache-Control': 'no-store' });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/batches/')) {
      const code = decodeURIComponent(pathname.slice('/api/batches/'.length)).trim().toUpperCase();
      const noStore = { 'Cache-Control': 'no-store' };
      if (!/^VD-[A-Z]{3}-\d{4}$/.test(code)) return sendJson(res, 400, { status: 'invalid' }, noStore);
      const row = await store.getQrBatch(code);
      return sendJson(res, row ? 200 : 404, {
        code,
        status: 'demo',
        demoMode: true,
        verifiedByServer: false,
      }, noStore);
    }

    // 3. Va Dunu Forge Cookware Pre-Order Batches & Serial Reservations
    if (req.method === 'GET' && pathname === '/api/preorders/stats') {
      const { batches, recent } = await store.getPreorderStats();
      return sendJson(res, 200, { batches, recent });
    }

    if (req.method === 'POST' && pathname === '/api/preorders') {
      const body = await readBody(req);
      const {
        sku,
        finish = 'Volta Forest Matte',
        paymentPlan = 'deposit',
        hubId = 'us',
        currencyCode = 'USD',
        customerName = 'Founding Member',
        customerEmail = '',
        city = 'Global Hub',
      } = body;

      if (!sku || !customerEmail || !String(customerEmail).includes('@')) {
        return sendJson(res, 400, { error: 'Valid cookware SKU and email address are required.' });
      }

      const stripeRef = createStripeSplitReference('forge', 0, hubId);
      const { reservation, batch } = await store.reserveForgePreorder({
        sku,
        finish,
        paymentPlan: paymentPlan === 'full' ? 'full' : 'deposit',
        hubId,
        currencyCode,
        customerName: String(customerName).trim() || 'Founding Member',
        customerEmail: String(customerEmail).trim(),
        city: String(city).trim() || 'Global Hub',
        stripeIntentId: stripeRef.stripeIntentId,
      });

      return sendJson(res, 201, {
        reservation: {
          ...reservation,
          stripeMode: stripeRef.stripeMode,
        },
        batch,
      });
    }

    // 4. Unified Store Bag & Partner Event Orders (Stripe Connect 3-Way Split)
    if (req.method === 'GET' && pathname === '/api/orders') {
      const rows = await store.listOrders();
      return sendJson(res, 200, { orders: rows });
    }

    if (req.method === 'POST' && pathname === '/api/orders') {
      const body = await readBody(req);
      const { hubId = 'us', currencyCode = 'USD', items = [], shippingUsd = 0 } = body;
      if (!Array.isArray(items) || items.length === 0) {
        return sendJson(res, 400, { error: 'Cart must contain at least one item.' });
      }

      const subtotalUsd = items.reduce(
        (sum, item) => sum + Math.round(Number(item.unitPriceUsd || 0) * Number(item.quantity || 1)),
        0
      );
      const roundedShipping = Math.round(Number(shippingUsd || 0));
      const totalUsd = subtotalUsd + roundedShipping;

      let bulkSupplyUsd = 0;
      let platformFeeUsd = 0;
      let partnerPayoutUsd = 0;
      for (const item of items) {
        const lineTotal = Math.round(Number(item.unitPriceUsd || 0) * Number(item.quantity || 1));
        if (item.category === 'Event Fulfillment') {
          const bulkSlice = Math.round(lineTotal * 0.34);
          const opsSlice = Math.round(lineTotal * 0.12);
          bulkSupplyUsd += bulkSlice;
          platformFeeUsd += opsSlice;
          partnerPayoutUsd += Math.max(0, lineTotal - bulkSlice - opsSlice);
        } else {
          bulkSupplyUsd += lineTotal;
        }
      }

      const stripeRef = createStripeSplitReference('ord', totalUsd, hubId);
      const orderId = `VD-${hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();

      await store.createOrder({
        id: orderId,
        hub_id: hubId,
        currency_code: currencyCode,
        items_json: items,
        subtotal_usd: subtotalUsd,
        shipping_usd: roundedShipping,
        total_usd: totalUsd,
        bulk_supply_usd: bulkSupplyUsd,
        platform_fee_usd: platformFeeUsd,
        partner_payout_usd: partnerPayoutUsd,
        stripe_intent_id: stripeRef.stripeIntentId,
        stripe_transfer_group: stripeRef.stripeTransferGroup,
        status: 'confirmed',
        created_at: now,
      });

      for (const item of items) {
        if (item.category === 'Event Fulfillment') {
          const dispatchId = `ORD-${hubId.toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
          const lineTotal = Math.round(Number(item.unitPriceUsd || 0) * Number(item.quantity || 1));
          const bulkSlice = Math.round(lineTotal * 0.34);
          const opsSlice = Math.round(lineTotal * 0.12);
          const partnerSlice = Math.max(0, lineTotal - bulkSlice - opsSlice);
          await store.createPartnerDispatch({
            id: dispatchId,
            event_name: String(item.name || 'Va Dunu Hosted Feast'),
            hub_id: hubId,
            city: `${hubId.toUpperCase()} Hub`,
            partner_name: String(item.variantLabel || 'Matched Certified Partner'),
            guests: 20,
            playbook_title: String(item.name || 'Hosting Playbook'),
            event_date_label: 'Scheduled via Checkout',
            stage: 'Bulk kit shipped',
            order_total_usd: lineTotal,
            bulk_supply_revenue_usd: bulkSlice,
            platform_fee_usd: opsSlice,
            partner_payout_usd: partnerSlice,
            updated_at: now,
          });
        }
      }

      return sendJson(res, 201, {
        order: {
          id: orderId,
          hubId,
          currencyCode,
          subtotalUsd,
          shippingUsd: roundedShipping,
          totalUsd,
          split: {
            bulkSupplyUsd,
            platformFeeUsd,
            partnerPayoutUsd,
          },
          stripeIntentId: stripeRef.stripeIntentId,
          stripeTransferGroup: stripeRef.stripeTransferGroup,
          stripeMode: stripeRef.stripeMode,
          createdAt: now,
        },
      });
    }

    // 5. Certified Partner Fulfillment Dispatch Queue
    if (req.method === 'GET' && pathname === '/api/partners/dispatch') {
      const rows = await store.listPartnerDispatch();
      const orders = rows.map((r) => ({
        id: r.id,
        eventName: r.event_name,
        hubId: r.hub_id,
        city: r.city,
        partnerName: r.partner_name,
        guests: r.guests,
        playbookTitle: r.playbook_title,
        eventDateLabel: r.event_date_label,
        stage: r.stage,
        orderTotalUsd: r.order_total_usd,
        bulkSupplyRevenueUsd: r.bulk_supply_revenue_usd,
        platformFeeUsd: r.platform_fee_usd,
        partnerPayoutUsd: r.partner_payout_usd,
      }));
      return sendJson(res, 200, { orders });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/partners/dispatch/') && pathname.endsWith('/stage')) {
      const id = decodeURIComponent(
        pathname.replace('/api/partners/dispatch/', '').replace('/stage', '')
      );
      const row = await store.getPartnerDispatch(id);
      if (!row) return sendJson(res, 404, { error: 'Dispatch order not found' });

      const currentIdx = DISPATCH_STAGES.indexOf(row.stage);
      const nextStage = DISPATCH_STAGES[(currentIdx + 1) % DISPATCH_STAGES.length];
      const now = new Date().toISOString();
      await store.updatePartnerDispatchStage(id, nextStage, now);
      return sendJson(res, 200, { id, stage: nextStage, updatedAt: now });
    }

    // 6. Certified Partner Onboarding Applications
    if (req.method === 'GET' && pathname === '/api/partners/applications') {
      const rows = await store.listPartnerApplications();
      return sendJson(res, 200, { applications: rows });
    }

    if (req.method === 'POST' && pathname === '/api/partners/applications') {
      const body = await readBody(req);
      const { kitchenName, city, hubId = 'us', email = '', specialty = 'Full Ghanaian Menu' } = body;
      if (!kitchenName || !city) {
        return sendJson(res, 400, { error: 'Kitchen name and metro city are required.' });
      }
      const id = `APP-${hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();
      await store.createPartnerApplication({
        id,
        kitchen_name: String(kitchenName).trim(),
        city: String(city).trim(),
        hub_id: hubId,
        email: String(email).trim(),
        specialty: String(specialty).trim(),
        status: 'received',
        created_at: now,
      });
      return sendJson(res, 201, {
        application: { id, kitchenName, city, hubId, status: 'received', createdAt: now },
      });
    }

    // 7. Personal Kitchen Cook Logs
    if (req.method === 'GET' && pathname === '/api/cook-logs') {
      const rows = await store.listCookLogs();
      const map = {};
      for (const r of rows) {
        map[r.recipe_id] = {
          recipeId: r.recipe_id,
          date: r.date,
          cookModeUsed: r.cook_mode_used,
          guestsCookedFor: r.guests_cooked_for,
          rating: r.rating,
          notes: r.notes,
          verdict: r.verdict,
        };
      }
      return sendJson(res, 200, { cookLogs: map });
    }

    if (req.method === 'PUT' && pathname.startsWith('/api/cook-logs/')) {
      const recipeId = decodeURIComponent(pathname.replace('/api/cook-logs/', ''));
      const body = await readBody(req);
      const now = new Date().toISOString();
      await store.upsertCookLog({
        recipe_id: recipeId,
        date: body.date || now.slice(0, 10),
        cook_mode_used: body.cookModeUsed || 'scratch',
        guests_cooked_for: Number(body.guestsCookedFor || 4),
        rating: Number(body.rating || 5),
        notes: String(body.notes || ''),
        verdict: body.verdict || 'Saved',
        updated_at: now,
      });
      return sendJson(res, 200, { saved: true, recipeId });
    }

    // 8. Instacart Developer Platform & Global Grocery Cart Handoff
    if (req.method === 'GET' && pathname === '/api/grocery/handoffs') {
      const rows = await store.listGroceryHandoffs();
      return sendJson(res, 200, { handoffs: rows });
    }

    if (req.method === 'POST' && pathname === '/api/grocery/checkout-link') {
      const body = await readBody(req);
      const {
        mode = 'recipe',
        hubId = 'us',
        providerId = 'instacart-us',
        providerName = 'Instacart',
        title = 'Va Dunu Ghanaian Meal',
        servings = 6,
        cookTimeMinutes = 45,
        imageUrl = `${PUBLIC_SITE_URL}/images/hero-ghana-table.jpg`,
        instructions = [],
        ingredients = [],
        fallbackUrl = 'https://www.instacart.com/',
        partnerLinkbackUrl = `${PUBLIC_SITE_URL}/`,
        estimatedGroceryUsd = 28,
      } = body;

      if (!Array.isArray(ingredients) || ingredients.length === 0) {
        return sendJson(res, 400, { error: 'At least one grocery ingredient is required.' });
      }

      const isRecipeMode = mode === 'recipe';
      const idpEndpoint = isRecipeMode
        ? `${INSTACART_API_BASE}/idp/v1/products/recipe`
        : `${INSTACART_API_BASE}/idp/v1/products/products_link`;

      const formatLineDisplay = (ing) => {
        if (ing.displayText && String(ing.displayText).trim()) {
          return String(ing.displayText).trim();
        }
        const amt = String(ing.displayAmount || '').trim();
        const nm = String(ing.name || '').trim();
        if (amt && nm && amt.toLowerCase().includes(nm.toLowerCase())) return amt;
        return `${amt} ${nm}`.trim();
      };

      const idpPayload = isRecipeMode
        ? {
            title,
            image_url: imageUrl,
            author: 'Va Dunu',
            servings: Number(servings) || 6,
            cooking_time: Number(cookTimeMinutes) || 45,
            instructions:
              Array.isArray(instructions) && instructions.length > 0
                ? instructions.slice(0, 12)
                : ['Follow step-by-step timers inside Va Dunu.'],
            ingredients: ingredients.map((ing) => ({
              name: String(ing.name || '').trim(),
              display_text: formatLineDisplay(ing),
              measurements: [
                {
                  quantity: Number(ing.quantity) > 0 ? Number(ing.quantity) : 1,
                  unit: String(ing.idpUnit || 'each'),
                },
              ],
            })),
            landing_page_configuration: {
              partner_linkback_url: partnerLinkbackUrl,
              enable_pantry_items: true,
            },
          }
        : {
            title,
            link_type: 'shopping_list',
            line_items: ingredients.map((ing) => ({
              name: String(ing.name || '').trim(),
              display_text: formatLineDisplay(ing),
              quantity: Number(ing.quantity) > 0 ? Number(ing.quantity) : 1,
              unit: String(ing.idpUnit || 'each'),
            })),
            landing_page_configuration: {
              partner_linkback_url: partnerLinkbackUrl,
            },
          };

      let checkoutUrl = fallbackUrl;
      let idpMode = 'idp_sandbox_ready';

      if (INSTACART_API_KEY && String(providerId).startsWith('instacart')) {
        try {
          const idpRes = await fetch(idpEndpoint, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              Authorization: `Bearer ${INSTACART_API_KEY}`,
            },
            body: JSON.stringify(idpPayload),
          });
          if (idpRes.ok) {
            const idpJson = await idpRes.json();
            if (idpJson?.products_link_url) {
              checkoutUrl = idpJson.products_link_url;
              idpMode = 'live_instacart_idp';
            }
          }
        } catch {
          // Graceful fallback to retail deep-link if upstream unreachable
        }
      }

      const id = `GRC-${hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const affiliateEstUsd = Number((Number(estimatedGroceryUsd || 0) * 0.03).toFixed(2));
      const now = new Date().toISOString();

      await store.createGroceryHandoff({
        id,
        mode,
        provider_id: providerId,
        provider_name: providerName,
        hub_id: hubId,
        title,
        item_count: ingredients.length,
        estimated_grocery_usd: Math.round(Number(estimatedGroceryUsd || 0)),
        affiliate_est_usd: affiliateEstUsd,
        idp_mode: idpMode,
        checkout_url: checkoutUrl,
        created_at: now,
      });

      return sendJson(res, 201, {
        handoff: {
          id,
          providerId,
          providerName,
          hubId,
          itemCount: ingredients.length,
          estimatedGroceryUsd: Math.round(Number(estimatedGroceryUsd || 0)),
          affiliateEstUsd,
          idpMode,
          idpEndpoint,
          idpPayload,
          checkoutUrl,
          createdAt: now,
        },
      });
    }

    // 9. Host Bookings (closed-loop synced into Partner Dispatch)
    if (req.method === 'GET' && pathname === '/api/bookings') {
      const rows = await store.listHostBookings();
      return sendJson(res, 200, { bookings: rows });
    }

    if (req.method === 'POST' && pathname === '/api/bookings') {
      const body = await readBody(req);
      const id = `BKG-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const totalUsd = Math.round(Number(body.totalUsd || 0));
      const depositUsd = Math.round(Number(body.depositUsd || Math.round(totalUsd * 0.25)));
      const serviceMode = String(body.serviceMode || 'partner-dropoff');
      const guestsCount = Number(body.guests || 20);
      const occasion = String(body.occasion || 'Gathering');
      const partnerName = String(body.partnerName || '');
      const hubId = String(body.hubId || 'us');
      const city = String(body.city || '');
      const eventDate = String(body.eventDate || 'Upcoming weekend');
      const serveTime = String(body.serveTime || '18:30');
      const hostName = String(body.hostName || 'Va Dunu Host');

      await store.createHostBooking({
        id,
        partner_id: String(body.partnerId || ''),
        partner_name: partnerName,
        hub_id: hubId,
        city,
        occasion,
        service_mode: serviceMode,
        guests: guestsCount,
        event_date: eventDate,
        serve_time: serveTime,
        host_name: hostName,
        host_email: String(body.hostEmail || ''),
        total_usd: totalUsd,
        deposit_usd: depositUsd,
        created_at: now,
      });

      if (serviceMode !== 'diy-bulk' && totalUsd > 0) {
        const bulkSlice = Math.round(totalUsd * 0.30);
        const opsSlice = Math.round(totalUsd * 0.12);
        const partnerSlice = Math.max(0, totalUsd - bulkSlice - opsSlice);
        const cleanPartnerName = partnerName.includes('·')
          ? partnerName.split('·').slice(1).join('·').trim()
          : partnerName || 'Matched Certified Partner';
        await store.createPartnerDispatch({
          id,
          event_name: `${hostName} ${guestsCount}-Guest ${occasion}`,
          hub_id: hubId,
          city: city || `${hubId.toUpperCase()} Hub`,
          partner_name: cleanPartnerName,
          guests: guestsCount,
          playbook_title: occasion,
          event_date_label: `${eventDate} · ${serveTime}`,
          stage: 'Bulk kit shipped',
          order_total_usd: totalUsd,
          bulk_supply_revenue_usd: bulkSlice,
          platform_fee_usd: opsSlice,
          partner_payout_usd: partnerSlice,
          updated_at: now,
        });
      }

      return sendJson(res, 201, {
        booking: {
          id,
          partnerId: String(body.partnerId || ''),
          partnerName,
          occasion,
          guests: guestsCount,
          eventDate,
          serveTime,
          totalUsd,
          depositUsd,
          createdAt: now,
          persistedToBackend: true,
        },
      });
    }

    // 10. Verified Partner Chef Reviews
    if (req.method === 'GET' && pathname.startsWith('/api/partners/') && pathname.endsWith('/reviews')) {
      const partnerId = decodeURIComponent(pathname.split('/')[3] || '');
      const rows = await store.listChefReviews(partnerId);
      return sendJson(res, 200, {
        reviews: rows.map((r) => ({
          id: r.id,
          hostName: r.host_name,
          city: r.city,
          occasion: r.occasion,
          guests: r.guests,
          rating: r.rating,
          quote: r.quote,
          dateLabel: 'Verified host',
          repeatHost: Boolean(r.repeat_host),
        })),
      });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/partners/') && pathname.endsWith('/reviews')) {
      const partnerId = decodeURIComponent(pathname.split('/')[3] || '');
      const body = await readBody(req);
      const id = `REV-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const rating = Math.max(1, Math.min(5, Number(body.rating || 5)));
      await store.createChefReview({
        id,
        partner_id: partnerId,
        host_name: String(body.hostName || 'Verified Host'),
        city: String(body.city || ''),
        occasion: String(body.occasion || 'Gathering'),
        guests: Number(body.guests || 20),
        rating,
        quote: String(body.quote || ''),
        repeat_host: Boolean(body.repeatHost),
        created_at: now,
      });
      return sendJson(res, 201, {
        review: {
          id,
          hostName: String(body.hostName || 'Verified Host'),
          city: String(body.city || ''),
          occasion: String(body.occasion || 'Gathering'),
          guests: Number(body.guests || 20),
          rating,
          quote: String(body.quote || ''),
          dateLabel: 'Just now',
          repeatHost: Boolean(body.repeatHost),
        },
      });
    }

    // 11. Commercial Commissary Kitchen Reservations
    if (req.method === 'GET' && pathname === '/api/commissary/reservations') {
      const rows = await store.listCommissaryReservations();
      return sendJson(res, 200, { reservations: rows });
    }

    if (req.method === 'POST' && pathname === '/api/commissary/reservations') {
      const body = await readBody(req);
      const id = `COM-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const totalUsd = Math.round(Number(body.totalUsd || 0));
      await store.createCommissaryReservation({
        id,
        kitchen_id: String(body.kitchenId || ''),
        kitchen_name: String(body.kitchenName || ''),
        hub_id: String(body.hubId || 'us'),
        partner_name: String(body.partnerName || 'Partner Chef'),
        plan_type: String(body.planType || 'shift'),
        shift_label: String(body.shiftLabel || ''),
        shift_date: String(body.shiftDate || 'Upcoming weekend'),
        walk_in_bulk_drop: Boolean(body.walkInBulkDrop),
        total_usd: totalUsd,
        created_at: now,
      });
      return sendJson(res, 201, {
        reservation: {
          id,
          kitchenId: String(body.kitchenId || ''),
          kitchenName: String(body.kitchenName || ''),
          partnerName: String(body.partnerName || 'Partner Chef'),
          planType: String(body.planType || 'shift'),
          shiftLabel: String(body.shiftLabel || ''),
          shiftDate: String(body.shiftDate || 'Upcoming weekend'),
          walkInBulkDrop: Boolean(body.walkInBulkDrop),
          totalUsd,
          createdAt: now,
          persistedToBackend: true,
        },
      });
    }

    // 12. Verified Home-Cook Meal Kit Reviews
    if (req.method === 'GET' && pathname.startsWith('/api/kits/') && pathname.endsWith('/reviews')) {
      const kitId = decodeURIComponent(pathname.split('/')[3] || '');
      const rows = await store.listKitReviews(kitId);
      const reviews = rows.map((r) => ({
        id: r.id,
        cookName: r.cook_name,
        city: r.city,
        tierCooked: r.tier_cooked,
        rating: r.rating,
        quote: r.quote,
        dateLabel: 'Verified cook',
        firstTimeGhanaianCook: Boolean(r.first_time_cook),
      }));
      return sendJson(res, 200, { reviews });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/kits/') && pathname.endsWith('/reviews')) {
      const kitId = decodeURIComponent(pathname.split('/')[3] || '');
      const body = await readBody(req);
      const id = `KREV-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const rating = Math.max(1, Math.min(5, Number(body.rating || 5)));
      await store.createKitReview({
        id,
        kit_id: kitId,
        cook_name: String(body.cookName || 'Home Cook'),
        city: String(body.city || 'Verified Kitchen'),
        tier_cooked: String(body.tierCooked || 'Table Box (4–6)'),
        rating,
        quote: String(body.quote || ''),
        first_time_cook: Boolean(body.firstTimeGhanaianCook),
        created_at: now,
      });
      return sendJson(res, 201, {
        review: {
          id,
          cookName: String(body.cookName || 'Home Cook'),
          city: String(body.city || 'Verified Kitchen'),
          tierCooked: String(body.tierCooked || 'Table Box (4–6)'),
          rating,
          quote: String(body.quote || ''),
          dateLabel: 'Just now',
          firstTimeGhanaianCook: Boolean(body.firstTimeGhanaianCook),
        },
      });
    }

    return sendJson(res, 404, { error: `Unknown endpoint: ${req.method} ${pathname}` });
  } catch (err) {
    if (err instanceof HttpError) {
      return sendJson(res, err.statusCode, { error: err.message });
    }
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
}
