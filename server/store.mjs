/**
 * Dual-engine persistence store for Va Dunu API.
 * - Production (Vercel / Cloud): Uses Supabase Postgres via PostgREST + RPC when
 *   SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set (zero filesystem writes).
 * - Local Development & Tests: Lazy-loads local Node 22 SQLite (server/db.mjs).
 */

export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

export function isSupabaseConfigured(env = process.env) {
  return Boolean(env.SUPABASE_URL && (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY));
}

function parseContentRangeTotal(header) {
  if (!header) return 0;
  const slashIdx = header.lastIndexOf('/');
  if (slashIdx === -1) return 0;
  const total = Number(header.slice(slashIdx + 1));
  return Number.isFinite(total) ? total : 0;
}

export function createSupabaseStore({ url, serviceRoleKey, fetchImpl = fetch }) {
  const baseUrl = String(url).replace(/\/$/, '');
  const baseHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  async function rest(path, { method = 'GET', body, prefer, extraHeaders } = {}) {
    const headers = { ...baseHeaders, ...extraHeaders };
    if (prefer) headers.Prefer = prefer;
    const res = await fetchImpl(`${baseUrl}/rest/v1/${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.message || errJson?.error || JSON.stringify(errJson);
      } catch {
        detail = await res.text();
      }
      throw new HttpError(res.status >= 400 && res.status < 600 ? res.status : 502, `Supabase error: ${detail}`);
    }
    if (res.status === 204 || method === 'HEAD') {
      return { data: null, headers: res.headers };
    }
    const text = await res.text();
    return { data: text ? JSON.parse(text) : null, headers: res.headers };
  }

  async function countTable(table) {
    const { headers } = await rest(`${table}?select=*`, {
      method: 'HEAD',
      prefer: 'count=exact',
    });
    return parseContentRangeTotal(headers.get('content-range'));
  }

  return {
    engine: 'supabase-postgres',

    async getHealthCounts() {
      const [ordersCount, preordersCount, groceryHandoffsCount] = await Promise.all([
        countTable('orders'),
        countTable('preorders'),
        countTable('grocery_handoffs'),
      ]);
      return { ordersCount, preordersCount, groceryHandoffsCount };
    },

    async listQrBatches() {
      const { data } = await rest('qr_batches?select=*&order=code.asc');
      return data || [];
    },

    async getQrBatch(code) {
      const normalized = String(code).trim().toUpperCase();
      const { data } = await rest(`qr_batches?select=*&code=ilike.${encodeURIComponent(normalized)}&limit=1`);
      return Array.isArray(data) && data.length > 0 ? data[0] : null;
    },

    async getPreorderStats() {
      const [batchesRes, recentRes] = await Promise.all([
        rest('forge_batches?select=*&order=sku.asc'),
        rest('preorders?select=id,sku,serial_number,finish,city,hub_id,payment_plan,created_at&order=created_at.desc&limit=8'),
      ]);
      return {
        batches: batchesRes.data || [],
        recent: recentRes.data || [],
      };
    },

    async reserveForgePreorder({
      sku,
      finish,
      paymentPlan,
      hubId,
      currencyCode,
      customerName,
      customerEmail,
      city,
      stripeIntentId,
    }) {
      try {
        const { data } = await rest('rpc/reserve_forge_preorder', {
          method: 'POST',
          body: {
            p_sku: sku,
            p_finish: finish,
            p_payment_plan: paymentPlan,
            p_hub_id: hubId,
            p_currency_code: currencyCode,
            p_customer_name: customerName,
            p_customer_email: customerEmail,
            p_city: city,
            p_stripe_intent_id: stripeIntentId,
          },
        });
        const { batch, ...reservation } = data || {};
        return { reservation, batch };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('UNKNOWN_SKU:')) {
          throw new HttpError(404, `Unknown Forge SKU: ${sku}`);
        }
        if (msg.includes('SOLD_OUT:')) {
          const name = msg.split('SOLD_OUT:')[1]?.trim() || sku;
          throw new HttpError(409, `${name} Founding Batch #001 is sold out.`);
        }
        throw err;
      }
    },

    async listOrders() {
      const { data } = await rest('orders?select=*&order=created_at.desc&limit=30');
      return data || [];
    },

    async createOrder(row) {
      await rest('orders', {
        method: 'POST',
        prefer: 'return=minimal',
        body: {
          ...row,
          items_json: typeof row.items_json === 'string' ? JSON.parse(row.items_json) : row.items_json,
        },
      });
    },

    async createPartnerDispatch(row) {
      await rest('partner_dispatch', {
        method: 'POST',
        prefer: 'return=minimal',
        body: row,
      });
    },

    async listPartnerDispatch() {
      const { data } = await rest('partner_dispatch?select=*&order=updated_at.desc');
      return data || [];
    },

    async getPartnerDispatch(id) {
      const { data } = await rest(`partner_dispatch?select=*&id=eq.${encodeURIComponent(id)}&limit=1`);
      return Array.isArray(data) && data.length > 0 ? data[0] : null;
    },

    async updatePartnerDispatchStage(id, nextStage, updatedAt) {
      await rest(`partner_dispatch?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: { stage: nextStage, updated_at: updatedAt },
      });
    },

    async listPartnerApplications() {
      const { data } = await rest('partner_applications?select=*&order=created_at.desc&limit=25');
      return data || [];
    },

    async createPartnerApplication(row) {
      await rest('partner_applications', {
        method: 'POST',
        prefer: 'return=minimal',
        body: row,
      });
    },

    async listCookLogs(userId) {
      const rawUserId = typeof userId === 'object' && userId !== null ? userId.userId : userId;
      const scopedUserId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
      if (!scopedUserId) {
        throw new HttpError(400, 'user_id is required to list cook logs in Supabase Postgres.');
      }
      const { data } = await rest(`cook_logs?select=*&user_id=eq.${encodeURIComponent(scopedUserId)}`);
      return data || [];
    },

    async upsertCookLog(row) {
      const userId = typeof row?.user_id === 'string' ? row.user_id.trim() : '';
      if (!userId) {
        throw new HttpError(400, 'user_id is required to save cook logs in Supabase Postgres.');
      }
      await rest('cook_logs?on_conflict=user_id,recipe_id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { ...row, user_id: userId },
      });
    },

    async deleteCookLog(recipeId, userId) {
      const isObj = typeof recipeId === 'object' && recipeId !== null;
      const rawRecipeId = isObj ? recipeId.recipeId ?? recipeId.recipe_id : recipeId;
      const rawUserId = isObj ? recipeId.userId ?? recipeId.user_id : userId;
      const scopedRecipeId = typeof rawRecipeId === 'string' ? rawRecipeId.trim() : '';
      const scopedUserId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
      if (!scopedRecipeId) {
        throw new HttpError(400, 'recipe_id is required to delete cook logs in Supabase Postgres.');
      }
      if (!scopedUserId) {
        throw new HttpError(400, 'user_id is required to delete cook logs in Supabase Postgres.');
      }
      await rest(
        `cook_logs?user_id=eq.${encodeURIComponent(scopedUserId)}&recipe_id=eq.${encodeURIComponent(scopedRecipeId)}`,
        {
          method: 'DELETE',
          prefer: 'return=minimal',
        }
      );
    },

    async listGroceryHandoffs() {
      const { data } = await rest('grocery_handoffs?select=*&order=created_at.desc&limit=20');
      return data || [];
    },

    async createGroceryHandoff(row) {
      await rest('grocery_handoffs', {
        method: 'POST',
        prefer: 'return=minimal',
        body: row,
      });
    },

    async listHostBookings() {
      const { data } = await rest('host_bookings?select=*&order=created_at.desc&limit=30');
      return data || [];
    },

    async createHostBooking(row) {
      await rest('host_bookings', {
        method: 'POST',
        prefer: 'return=minimal',
        body: row,
      });
    },

    async listChefReviews(partnerId) {
      const { data } = await rest(
        `chef_reviews?select=*&partner_id=eq.${encodeURIComponent(partnerId)}&order=created_at.desc&limit=30`
      );
      return data || [];
    },

    async createChefReview(row) {
      await rest('chef_reviews', {
        method: 'POST',
        prefer: 'return=minimal',
        body: { ...row, repeat_host: Boolean(row.repeat_host) },
      });
    },

    async listCommissaryReservations() {
      const { data } = await rest('commissary_reservations?select=*&order=created_at.desc&limit=30');
      return data || [];
    },

    async createCommissaryReservation(row) {
      await rest('commissary_reservations', {
        method: 'POST',
        prefer: 'return=minimal',
        body: { ...row, walk_in_bulk_drop: Boolean(row.walk_in_bulk_drop) },
      });
    },

    async listKitReviews(kitId) {
      const { data } = await rest(
        `kit_reviews?select=*&kit_id=eq.${encodeURIComponent(kitId)}&order=created_at.desc&limit=30`
      );
      return data || [];
    },

    async createKitReview(row) {
      await rest('kit_reviews', {
        method: 'POST',
        prefer: 'return=minimal',
        body: { ...row, first_time_cook: Boolean(row.first_time_cook) },
      });
    },
  };
}

export async function createSqliteStore() {
  const { db } = await import('./db.mjs');

  return {
    engine: 'node-sqlite',

    async getHealthCounts() {
      return {
        ordersCount: db.prepare('SELECT COUNT(*) as c FROM orders').get().c,
        preordersCount: db.prepare('SELECT COUNT(*) as c FROM preorders').get().c,
        groceryHandoffsCount: db.prepare('SELECT COUNT(*) as c FROM grocery_handoffs').get().c,
      };
    },

    async listQrBatches() {
      return db.prepare('SELECT * FROM qr_batches ORDER BY code ASC').all();
    },

    async getQrBatch(code) {
      const normalized = String(code).trim().toUpperCase();
      return db.prepare('SELECT * FROM qr_batches WHERE UPPER(code) = ?').get(normalized) || null;
    },

    async getPreorderStats() {
      const batches = db.prepare('SELECT * FROM forge_batches ORDER BY sku ASC').all();
      const recent = db
        .prepare(
          'SELECT id, sku, serial_number, finish, city, hub_id, payment_plan, created_at FROM preorders ORDER BY created_at DESC LIMIT 8'
        )
        .all();
      return { batches, recent };
    },

    async reserveForgePreorder({
      sku,
      finish,
      paymentPlan,
      hubId,
      currencyCode,
      customerName,
      customerEmail,
      city,
      stripeIntentId,
    }) {
      const batch = db.prepare('SELECT * FROM forge_batches WHERE sku = ?').get(sku);
      if (!batch) {
        throw new HttpError(404, `Unknown Forge SKU: ${sku}`);
      }
      if (batch.reserved_count >= batch.total_allocation) {
        throw new HttpError(409, `${batch.name} Founding Batch #001 is sold out.`);
      }

      const nextSerial = batch.reserved_count + 1;
      const amountChargedUsd = paymentPlan === 'full' ? batch.full_price_usd : batch.deposit_usd;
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
        customerName,
        customerEmail,
        city,
        stripeIntentId,
        now
      );

      const updatedBatch = db.prepare('SELECT * FROM forge_batches WHERE sku = ?').get(sku);
      return {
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
          stripeIntentId,
          createdAt: now,
        },
        batch: updatedBatch,
      };
    },

    async listOrders() {
      return db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 30').all();
    },

    async createOrder(row) {
      db.prepare(`
        INSERT INTO orders (
          id, hub_id, currency_code, items_json, subtotal_usd, shipping_usd, total_usd,
          bulk_supply_usd, platform_fee_usd, partner_payout_usd, stripe_intent_id, stripe_transfer_group, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.hub_id,
        row.currency_code,
        typeof row.items_json === 'string' ? row.items_json : JSON.stringify(row.items_json),
        row.subtotal_usd,
        row.shipping_usd,
        row.total_usd,
        row.bulk_supply_usd,
        row.platform_fee_usd,
        row.partner_payout_usd,
        row.stripe_intent_id,
        row.stripe_transfer_group,
        row.status,
        row.created_at
      );
    },

    async createPartnerDispatch(row) {
      db.prepare(`
        INSERT INTO partner_dispatch (
          id, event_name, hub_id, city, partner_name, guests, playbook_title, event_date_label,
          stage, order_total_usd, bulk_supply_revenue_usd, platform_fee_usd, partner_payout_usd, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.event_name,
        row.hub_id,
        row.city,
        row.partner_name,
        row.guests,
        row.playbook_title,
        row.event_date_label,
        row.stage,
        row.order_total_usd,
        row.bulk_supply_revenue_usd,
        row.platform_fee_usd,
        row.partner_payout_usd,
        row.updated_at
      );
    },

    async listPartnerDispatch() {
      return db.prepare('SELECT * FROM partner_dispatch ORDER BY updated_at DESC').all();
    },

    async getPartnerDispatch(id) {
      return db.prepare('SELECT * FROM partner_dispatch WHERE id = ?').get(id) || null;
    },

    async updatePartnerDispatchStage(id, nextStage, updatedAt) {
      db.prepare('UPDATE partner_dispatch SET stage = ?, updated_at = ? WHERE id = ?').run(
        nextStage,
        updatedAt,
        id
      );
    },

    async listPartnerApplications() {
      return db.prepare('SELECT * FROM partner_applications ORDER BY created_at DESC LIMIT 25').all();
    },

    async createPartnerApplication(row) {
      db.prepare(`
        INSERT INTO partner_applications (id, kitchen_name, city, hub_id, email, specialty, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.kitchen_name,
        row.city,
        row.hub_id,
        row.email,
        row.specialty,
        row.status,
        row.created_at
      );
    },

    async listCookLogs() {
      return db.prepare('SELECT * FROM cook_logs').all();
    },

    async upsertCookLog(row) {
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
        row.recipe_id,
        row.date,
        row.cook_mode_used,
        row.guests_cooked_for,
        row.rating,
        row.notes,
        row.verdict,
        row.updated_at
      );
    },

    async deleteCookLog(recipeId) {
      const rawRecipeId =
        typeof recipeId === 'object' && recipeId !== null
          ? recipeId.recipeId ?? recipeId.recipe_id
          : recipeId;
      const scopedRecipeId = typeof rawRecipeId === 'string' ? rawRecipeId.trim() : '';
      if (!scopedRecipeId) {
        throw new HttpError(400, 'recipe_id is required to delete cook logs.');
      }
      db.prepare('DELETE FROM cook_logs WHERE recipe_id = ?').run(scopedRecipeId);
    },

    async listGroceryHandoffs() {
      return db.prepare('SELECT * FROM grocery_handoffs ORDER BY created_at DESC LIMIT 20').all();
    },

    async createGroceryHandoff(row) {
      db.prepare(`
        INSERT INTO grocery_handoffs (
          id, mode, provider_id, provider_name, hub_id, title, item_count,
          estimated_grocery_usd, affiliate_est_usd, idp_mode, checkout_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.mode,
        row.provider_id,
        row.provider_name,
        row.hub_id,
        row.title,
        row.item_count,
        row.estimated_grocery_usd,
        row.affiliate_est_usd,
        row.idp_mode,
        row.checkout_url,
        row.created_at
      );
    },

    async listHostBookings() {
      return db.prepare('SELECT * FROM host_bookings ORDER BY created_at DESC LIMIT 30').all();
    },

    async createHostBooking(row) {
      db.prepare(`
        INSERT INTO host_bookings (
          id, partner_id, partner_name, hub_id, city, occasion, service_mode,
          guests, event_date, serve_time, host_name, host_email, total_usd, deposit_usd, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.partner_id,
        row.partner_name,
        row.hub_id,
        row.city,
        row.occasion,
        row.service_mode,
        row.guests,
        row.event_date,
        row.serve_time,
        row.host_name,
        row.host_email,
        row.total_usd,
        row.deposit_usd,
        row.created_at
      );
    },

    async listChefReviews(partnerId) {
      return db
        .prepare('SELECT * FROM chef_reviews WHERE partner_id = ? ORDER BY created_at DESC LIMIT 30')
        .all(partnerId);
    },

    async createChefReview(row) {
      db.prepare(`
        INSERT INTO chef_reviews (id, partner_id, host_name, city, occasion, guests, rating, quote, repeat_host, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.partner_id,
        row.host_name,
        row.city,
        row.occasion,
        row.guests,
        row.rating,
        row.quote,
        row.repeat_host ? 1 : 0,
        row.created_at
      );
    },

    async listCommissaryReservations() {
      return db.prepare('SELECT * FROM commissary_reservations ORDER BY created_at DESC LIMIT 30').all();
    },

    async createCommissaryReservation(row) {
      db.prepare(`
        INSERT INTO commissary_reservations (
          id, kitchen_id, kitchen_name, hub_id, partner_name, plan_type,
          shift_label, shift_date, walk_in_bulk_drop, total_usd, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.kitchen_id,
        row.kitchen_name,
        row.hub_id,
        row.partner_name,
        row.plan_type,
        row.shift_label,
        row.shift_date,
        row.walk_in_bulk_drop ? 1 : 0,
        row.total_usd,
        row.created_at
      );
    },

    async listKitReviews(kitId) {
      return db
        .prepare('SELECT * FROM kit_reviews WHERE kit_id = ? ORDER BY created_at DESC LIMIT 30')
        .all(kitId);
    },

    async createKitReview(row) {
      db.prepare(`
        INSERT INTO kit_reviews (id, kit_id, cook_name, city, tier_cooked, rating, quote, first_time_cook, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.kit_id,
        row.cook_name,
        row.city,
        row.tier_cooked,
        row.rating,
        row.quote,
        row.first_time_cook ? 1 : 0,
        row.created_at
      );
    },
  };
}

let cachedStorePromise = null;

export async function getStore(env = process.env) {
  if (cachedStorePromise) return cachedStorePromise;

  if (isSupabaseConfigured(env)) {
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
    cachedStorePromise = Promise.resolve(
      createSupabaseStore({ url: env.SUPABASE_URL, serviceRoleKey })
    );
    return cachedStorePromise;
  }

  // On Vercel serverless without Supabase credentials configured yet, avoid touching read-only local disk
  if (env.VERCEL === '1' || env.VERCEL === 'true') {
    throw new HttpError(
      503,
      'Database not configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel project settings.'
    );
  }

  cachedStorePromise = createSqliteStore();
  return cachedStorePromise;
}
