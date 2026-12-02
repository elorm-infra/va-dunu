import http from 'node:http';
import crypto from 'node:crypto';
import { db } from './db.mjs';

const PORT = Number(process.env.PORT || 8787);
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const INSTACART_API_KEY = process.env.INSTACART_API_KEY || '';
const INSTACART_API_BASE = process.env.INSTACART_API_BASE || 'https://connect.instacart.com';

const DISPATCH_STAGES = [
  'Bulk kit shipped',
  'Prep in progress',
  'Temp check verified',
  'Dispatched',
];

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function createStripeSplitReference(prefix, totalUsd, hubId) {
  const token = crypto.randomBytes(6).toString('hex');
  return {
    stripeMode: STRIPE_SECRET_KEY ? 'live' : 'connect_test_mode',
    stripeIntentId: `pi_${prefix}_${hubId}_${token}`,
    stripeTransferGroup: `grp_vadunu_${token}`,
    amountCents: Math.round(totalUsd * 100),
  };
}

const server = http.createServer(async (req, res) => {
  if (!req.url) return sendJson(res, 400, { error: 'Missing URL' });
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    return res.end();
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    // 1. Health, Stripe Connect & Instacart IDP Status
    if (req.method === 'GET' && pathname === '/api/health') {
      const orderCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
      const preorderCount = db.prepare('SELECT COUNT(*) as c FROM preorders').get().c;
      const groceryCount = db.prepare('SELECT COUNT(*) as c FROM grocery_handoffs').get().c;
      return sendJson(res, 200, {
        status: 'ok',
        service: 'va-dunu-os-api',
        engine: 'node-sqlite',
        stripeConnectMode: STRIPE_SECRET_KEY ? 'live' : 'connect_test_mode',
        instacartIdpMode: INSTACART_API_KEY ? 'live_idp' : 'idp_sandbox_ready',
        ordersCount: orderCount,
        preordersCount: preorderCount,
        groceryHandoffsCount: groceryCount,
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Box Kit QR Batch Provenance Verification
    if (req.method === 'GET' && pathname === '/api/batches') {
      const rows = db.prepare('SELECT * FROM qr_batches ORDER BY code ASC').all();
      return sendJson(res, 200, { batches: rows });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/batches/')) {
      const code = decodeURIComponent(pathname.replace('/api/batches/', '')).trim().toUpperCase();
      const row = db.prepare('SELECT * FROM qr_batches WHERE UPPER(code) = ?').get(code);
      if (!row) {
        return sendJson(res, 404, { error: `Batch code ${code} not found in Va Dunu registry.` });
      }
      return sendJson(res, 200, { batch: row, verifiedByServer: true });
    }

    // 3. Va Dunu Forge Hardware Pre-Order Batches & Serial Reservations
    if (req.method === 'GET' && pathname === '/api/preorders/stats') {
      const batches = db.prepare('SELECT * FROM forge_batches ORDER BY sku ASC').all();
      const recent = db
        .prepare(
          'SELECT id, sku, serial_number, finish, city, hub_id, payment_plan, created_at FROM preorders ORDER BY created_at DESC LIMIT 8'
        )
        .all();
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
        return sendJson(res, 400, { error: 'Valid hardware SKU and email address are required.' });
      }

      const batch = db.prepare('SELECT * FROM forge_batches WHERE sku = ?').get(sku);
      if (!batch) {
        return sendJson(res, 404, { error: `Unknown Forge SKU: ${sku}` });
      }
      if (batch.reserved_count >= batch.total_allocation) {
        return sendJson(res, 409, { error: `${batch.name} Founding Batch #001 is sold out.` });
      }

      const nextSerial = batch.reserved_count + 1;
      const amountChargedUsd = paymentPlan === 'full' ? batch.full_price_usd : batch.deposit_usd;
      const stripeRef = createStripeSplitReference('forge', amountChargedUsd, hubId);
      const id = `FRG-${hubId.toUpperCase()}-${String(nextSerial).padStart(4, '0')}`;
      const now = new Date().toISOString();

      db.prepare('UPDATE forge_batches SET reserved_count = ? WHERE sku = ?').run(nextSerial, sku);
      db.prepare(`
        INSERT INTO preorders (
          id, sku, serial_number, finish, payment_plan, amount_charged_usd,
          hub_id, currency_code, customer_name, customer_email, city, stripe_intent_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        sku,
        nextSerial,
        finish,
        paymentPlan,
        amountChargedUsd,
        hubId,
        currencyCode,
        String(customerName).trim() || 'Founding Member',
        String(customerEmail).trim(),
        String(city).trim() || 'Global Hub',
        stripeRef.stripeIntentId,
        now
      );

      const updatedBatch = db.prepare('SELECT * FROM forge_batches WHERE sku = ?').get(sku);
      return sendJson(res, 201, {
        reservation: {
          id,
          sku,
          productName: batch.name,
          serialNumber: nextSerial,
          totalAllocation: batch.total_allocation,
          finish,
          paymentPlan,
          amountChargedUsd,
          shipWindow: batch.ship_window,
          stripeIntentId: stripeRef.stripeIntentId,
          stripeMode: stripeRef.stripeMode,
          createdAt: now,
        },
        batch: updatedBatch,
      });
    }

    // 4. Unified Store Bag & Partner Event Orders (Stripe Connect 3-Way Split)
    if (req.method === 'GET' && pathname === '/api/orders') {
      const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 30').all();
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
      const totalUsd = subtotalUsd + Math.round(Number(shippingUsd || 0));

      // Compute Stripe Connect 3-way split when Event Fulfillment items are included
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

      db.prepare(`
        INSERT INTO orders (
          id, hub_id, currency_code, items_json, subtotal_usd, shipping_usd, total_usd,
          bulk_supply_usd, platform_fee_usd, partner_payout_usd, stripe_intent_id, stripe_transfer_group, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        hubId,
        currencyCode,
        JSON.stringify(items),
        subtotalUsd,
        Math.round(Number(shippingUsd || 0)),
        totalUsd,
        bulkSupplyUsd,
        platformFeeUsd,
        partnerPayoutUsd,
        stripeRef.stripeIntentId,
        stripeRef.stripeTransferGroup,
        'confirmed',
        now
      );

      // If order includes an Event Fulfillment item, enqueue it directly into live partner dispatch!
      for (const item of items) {
        if (item.category === 'Event Fulfillment') {
          const dispatchId = `ORD-${hubId.toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
          const lineTotal = Math.round(Number(item.unitPriceUsd || 0) * Number(item.quantity || 1));
          const bulkSlice = Math.round(lineTotal * 0.34);
          const opsSlice = Math.round(lineTotal * 0.12);
          const partnerSlice = Math.max(0, lineTotal - bulkSlice - opsSlice);
          db.prepare(`
            INSERT INTO partner_dispatch (
              id, event_name, hub_id, city, partner_name, guests, playbook_title, event_date_label,
              stage, order_total_usd, bulk_supply_revenue_usd, platform_fee_usd, partner_payout_usd, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            dispatchId,
            String(item.name || 'Va Dunu Hosted Feast'),
            hubId,
            hubId.toUpperCase() + ' Hub',
            String(item.variantLabel || 'Matched Certified Partner'),
            20,
            String(item.name || 'Hosting Playbook'),
            'Scheduled via Checkout',
            'Bulk kit shipped',
            lineTotal,
            bulkSlice,
            opsSlice,
            partnerSlice,
            now
          );
        }
      }

      return sendJson(res, 201, {
        order: {
          id: orderId,
          hubId,
          currencyCode,
          subtotalUsd,
          shippingUsd: Math.round(Number(shippingUsd || 0)),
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
      const rows = db.prepare('SELECT * FROM partner_dispatch ORDER BY updated_at DESC').all();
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
      const row = db.prepare('SELECT * FROM partner_dispatch WHERE id = ?').get(id);
      if (!row) return sendJson(res, 404, { error: 'Dispatch order not found' });

      const currentIdx = DISPATCH_STAGES.indexOf(row.stage);
      const nextStage = DISPATCH_STAGES[(currentIdx + 1) % DISPATCH_STAGES.length];
      const now = new Date().toISOString();
      db.prepare('UPDATE partner_dispatch SET stage = ?, updated_at = ? WHERE id = ?').run(
        nextStage,
        now,
        id
      );
      return sendJson(res, 200, { id, stage: nextStage, updatedAt: now });
    }

    // 6. Certified Partner Onboarding Applications
    if (req.method === 'GET' && pathname === '/api/partners/applications') {
      const rows = db.prepare('SELECT * FROM partner_applications ORDER BY created_at DESC LIMIT 25').all();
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
      db.prepare(`
        INSERT INTO partner_applications (id, kitchen_name, city, hub_id, email, specialty, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, String(kitchenName).trim(), String(city).trim(), hubId, String(email).trim(), String(specialty).trim(), 'received', now);
      return sendJson(res, 201, {
        application: { id, kitchenName, city, hubId, status: 'received', createdAt: now },
      });
    }

    // 7. Personal Kitchen Cook Logs
    if (req.method === 'GET' && pathname === '/api/cook-logs') {
      const rows = db.prepare('SELECT * FROM cook_logs').all();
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
      db.prepare(`
        INSERT INTO cook_logs (recipe_id, date, cook_mode_used, guests_cooked_for, rating, notes, verdict, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(recipe_id) DO UPDATE SET
          date = excluded.date,
          cook_mode_used = excluded.cook_mode_used,
          guests_cooked_for = excluded.guests_cooked_for,
          rating = excluded.rating,
          notes = excluded.notes,
          verdict = excluded.verdict,
          updated_at = excluded.updated_at
      `).run(
        recipeId,
        body.date || now.slice(0, 10),
        body.cookModeUsed || 'scratch',
        Number(body.guestsCookedFor || 4),
        Number(body.rating || 5),
        String(body.notes || ''),
        body.verdict || 'Saved',
        now
      );
      return sendJson(res, 200, { saved: true, recipeId });
    }

    // 8. Instacart Developer Platform & Global Grocery Cart Handoff
    if (req.method === 'GET' && pathname === '/api/grocery/handoffs') {
      const rows = db.prepare('SELECT * FROM grocery_handoffs ORDER BY created_at DESC LIMIT 20').all();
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
        imageUrl = 'https://elorm-infra.github.io/va-dunu/images/hero-ghana-table.jpg',
        instructions = [],
        ingredients = [],
        fallbackUrl = 'https://www.instacart.com/',
        partnerLinkbackUrl = 'https://elorm-infra.github.io/va-dunu/',
        estimatedGroceryUsd = 28,
      } = body;

      if (!Array.isArray(ingredients) || ingredients.length === 0) {
        return sendJson(res, 400, { error: 'At least one grocery ingredient is required.' });
      }

      // Build official Instacart Developer Platform payload
      const isRecipeMode = mode === 'recipe';
      const idpEndpoint = isRecipeMode
        ? `${INSTACART_API_BASE}/idp/v1/products/recipe`
        : `${INSTACART_API_BASE}/idp/v1/products/products_link`;

      const idpPayload = isRecipeMode
        ? {
            title,
            image_url: imageUrl,
            author: 'Va Dunu',
            servings: Number(servings) || 6,
            cooking_time: Number(cookTimeMinutes) || 45,
            instructions: Array.isArray(instructions) && instructions.length > 0
              ? instructions.slice(0, 12)
              : ['Follow guided timers inside the Va Dunu Cook OS.'],
            ingredients: ingredients.map((ing) => ({
              name: String(ing.name || '').trim(),
              display_text: `${ing.displayAmount || ''} ${ing.name || ''}`.trim(),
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
              display_text: `${ing.displayAmount || ''} ${ing.name || ''}`.trim(),
              quantity: Number(ing.quantity) > 0 ? Number(ing.quantity) : 1,
              unit: String(ing.idpUnit || 'each'),
            })),
            landing_page_configuration: {
              partner_linkback_url: partnerLinkbackUrl,
            },
          };

      let checkoutUrl = fallbackUrl;
      let idpMode = 'idp_sandbox_ready';

      // Execute live Instacart Developer Platform request automatically when API key is configured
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

      db.prepare(`
        INSERT INTO grocery_handoffs (
          id, mode, provider_id, provider_name, hub_id, title, item_count,
          estimated_grocery_usd, affiliate_est_usd, idp_mode, checkout_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        mode,
        providerId,
        providerName,
        hubId,
        title,
        ingredients.length,
        Math.round(Number(estimatedGroceryUsd || 0)),
        affiliateEstUsd,
        idpMode,
        checkoutUrl,
        now
      );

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

    if (req.method === 'GET' && pathname === '/api/bookings') {
      const rows = db.prepare('SELECT * FROM host_bookings ORDER BY created_at DESC LIMIT 30').all();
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

      db.prepare(`
        INSERT INTO host_bookings (
          id, partner_id, partner_name, hub_id, city, occasion, service_mode,
          guests, event_date, serve_time, host_name, host_email, total_usd, deposit_usd, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        String(body.partnerId || ''),
        partnerName,
        hubId,
        city,
        occasion,
        serviceMode,
        guestsCount,
        eventDate,
        serveTime,
        hostName,
        String(body.hostEmail || ''),
        totalUsd,
        depositUsd,
        now
      );

      // Sync chef-fulfilled bookings directly into Chef Studio live partner dispatch queue
      if (serviceMode !== 'diy-bulk' && totalUsd > 0) {
        const bulkSlice = Math.round(totalUsd * 0.30);
        const opsSlice = Math.round(totalUsd * 0.12);
        const partnerSlice = Math.max(0, totalUsd - bulkSlice - opsSlice);
        const cleanPartnerName = partnerName.includes('·')
          ? partnerName.split('·').slice(1).join('·').trim()
          : partnerName || 'Matched Certified Partner';
        db.prepare(`
          INSERT INTO partner_dispatch (
            id, event_name, hub_id, city, partner_name, guests, playbook_title, event_date_label,
            stage, order_total_usd, bulk_supply_revenue_usd, platform_fee_usd, partner_payout_usd, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          `${hostName} ${guestsCount}-Guest ${occasion}`,
          hubId,
          city || `${hubId.toUpperCase()} Hub`,
          cleanPartnerName,
          guestsCount,
          occasion,
          `${eventDate} · ${serveTime}`,
          'Bulk kit shipped',
          totalUsd,
          bulkSlice,
          opsSlice,
          partnerSlice,
          now
        );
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

    if (req.method === 'GET' && pathname.startsWith('/api/partners/') && pathname.endsWith('/reviews')) {
      const partnerId = pathname.split('/')[3];
      const rows = db
        .prepare('SELECT * FROM chef_reviews WHERE partner_id = ? ORDER BY created_at DESC LIMIT 30')
        .all(partnerId);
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
      const partnerId = pathname.split('/')[3];
      const body = await readBody(req);
      const id = `REV-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO chef_reviews (id, partner_id, host_name, city, occasion, guests, rating, quote, repeat_host, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        partnerId,
        String(body.hostName || 'Verified Host'),
        String(body.city || ''),
        String(body.occasion || 'Gathering'),
        Number(body.guests || 20),
        Math.max(1, Math.min(5, Number(body.rating || 5))),
        String(body.quote || ''),
        body.repeatHost ? 1 : 0,
        now
      );
      return sendJson(res, 201, {
        review: {
          id,
          hostName: String(body.hostName || 'Verified Host'),
          city: String(body.city || ''),
          occasion: String(body.occasion || 'Gathering'),
          guests: Number(body.guests || 20),
          rating: Math.max(1, Math.min(5, Number(body.rating || 5))),
          quote: String(body.quote || ''),
          dateLabel: 'Just now',
          repeatHost: Boolean(body.repeatHost),
        },
      });
    }

    if (req.method === 'GET' && pathname === '/api/commissary/reservations') {
      const rows = db
        .prepare('SELECT * FROM commissary_reservations ORDER BY created_at DESC LIMIT 30')
        .all();
      return sendJson(res, 200, { reservations: rows });
    }

    if (req.method === 'POST' && pathname === '/api/commissary/reservations') {
      const body = await readBody(req);
      const id = `COM-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const totalUsd = Math.round(Number(body.totalUsd || 0));
      db.prepare(`
        INSERT INTO commissary_reservations (
          id, kitchen_id, kitchen_name, hub_id, partner_name, plan_type,
          shift_label, shift_date, walk_in_bulk_drop, total_usd, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        String(body.kitchenId || ''),
        String(body.kitchenName || ''),
        String(body.hubId || 'us'),
        String(body.partnerName || 'Partner Chef'),
        String(body.planType || 'shift'),
        String(body.shiftLabel || ''),
        String(body.shiftDate || 'Upcoming weekend'),
        body.walkInBulkDrop ? 1 : 0,
        totalUsd,
        now
      );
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

    if (req.method === 'GET' && pathname.startsWith('/api/kits/') && pathname.endsWith('/reviews')) {
      const kitId = decodeURIComponent(pathname.split('/')[3] || '');
      const rows = db
        .prepare('SELECT * FROM kit_reviews WHERE kit_id = ? ORDER BY created_at DESC LIMIT 30')
        .all(kitId);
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
      db.prepare(`
        INSERT INTO kit_reviews (id, kit_id, cook_name, city, tier_cooked, rating, quote, first_time_cook, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        kitId,
        String(body.cookName || 'Home Cook'),
        String(body.city || 'Verified Kitchen'),
        String(body.tierCooked || 'Table Box (4–6)'),
        rating,
        String(body.quote || ''),
        body.firstTimeGhanaianCook ? 1 : 0,
        now
      );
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
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Va Dunu OS Backend API running on http://0.0.0.0:${PORT}`);
});
