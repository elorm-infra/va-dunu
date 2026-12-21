-- Va Dunu — Production Supabase Postgres Schema
-- Full parity with server/db.mjs (12 tables) + atomic Forge Batch #001 serial reservation RPC + RLS policies.
-- Run this in Supabase SQL Editor first, then run supabase/seed.sql.

-- 1. Va Dunu Forge founding-batch allocations
create table if not exists public.forge_batches (
  sku text primary key,
  name text not null,
  batch_code text not null default 'Batch #001',
  total_allocation integer not null check (total_allocation > 0),
  reserved_count integer not null default 0 check (reserved_count >= 0),
  full_price_usd integer not null,
  deposit_usd integer not null,
  ship_window text not null,
  updated_at timestamptz not null default now()
);

-- 2. Individual Forge cookware serial reservations
create table if not exists public.preorders (
  id text primary key,
  sku text not null references public.forge_batches(sku),
  serial_number integer not null,
  finish text not null,
  payment_plan text not null check (payment_plan in ('deposit', 'full')),
  amount_charged_usd integer not null,
  hub_id text not null,
  currency_code text not null,
  customer_name text not null,
  customer_email text not null,
  city text not null,
  stripe_intent_id text not null,
  created_at timestamptz not null default now(),
  unique (sku, serial_number)
);
create index if not exists idx_preorders_created_at on public.preorders (created_at desc);

-- 3. Unified store bag & event checkout orders (Stripe Connect 3-way split)
create table if not exists public.orders (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null,
  hub_id text not null,
  currency_code text not null,
  items_json jsonb not null,
  subtotal_usd integer not null,
  shipping_usd integer not null,
  total_usd integer not null,
  bulk_supply_usd integer not null,
  platform_fee_usd integer not null,
  partner_payout_usd integer not null,
  stripe_intent_id text not null,
  stripe_transfer_group text not null,
  status text not null default 'confirmed',
  created_at timestamptz not null default now()
);
create index if not exists idx_orders_created_at on public.orders (created_at desc);

-- 4. Certified partner fulfillment dispatch queue
create table if not exists public.partner_dispatch (
  id text primary key,
  event_name text not null,
  hub_id text not null,
  city text not null,
  partner_name text not null,
  guests integer not null,
  playbook_title text not null,
  event_date_label text not null,
  stage text not null check (
    stage in ('Bulk kit shipped', 'Prep in progress', 'Temp check verified', 'Dispatched')
  ),
  order_total_usd integer not null,
  bulk_supply_revenue_usd integer not null,
  platform_fee_usd integer not null,
  partner_payout_usd integer not null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_partner_dispatch_updated_at on public.partner_dispatch (updated_at desc);

-- 5. Chef & caterer partner onboarding applications
create table if not exists public.partner_applications (
  id text primary key,
  kitchen_name text not null,
  city text not null,
  hub_id text not null,
  email text not null default '',
  specialty text not null default 'Full Ghanaian Menu',
  status text not null default 'received',
  created_at timestamptz not null default now()
);
create index if not exists idx_partner_applications_created_at on public.partner_applications (created_at desc);

-- 6. Meal-kit box QR batch provenance registry
create table if not exists public.qr_batches (
  code text primary key,
  product_id text not null,
  recipe_id text not null,
  default_guests integer not null,
  origin_trace text not null,
  packed_at_hub text not null,
  fresh_date text not null,
  heat_profile text not null
);

-- 7. Personal kitchen cook logs (synced across Web PWA and Expo Mobile)
create table if not exists public.cook_logs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id text not null,
  date text not null,
  cook_mode_used text not null,
  guests_cooked_for integer not null,
  rating integer not null check (rating between 1 and 5),
  notes text not null default '',
  verdict text not null default 'Saved',
  updated_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

-- 8. Grocery delivery & Instacart checkout handoffs
create table if not exists public.grocery_handoffs (
  id text primary key,
  mode text not null check (mode in ('recipe', 'shopping_list')),
  provider_id text not null,
  provider_name text not null,
  hub_id text not null,
  title text not null,
  item_count integer not null,
  estimated_grocery_usd integer not null,
  affiliate_est_usd numeric(8,2) not null,
  idp_mode text not null,
  checkout_url text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_grocery_handoffs_created_at on public.grocery_handoffs (created_at desc);

-- 9. Direct host event bookings (closed-loop synced into partner_dispatch)
create table if not exists public.host_bookings (
  id text primary key,
  partner_id text not null,
  partner_name text not null,
  hub_id text not null,
  city text not null,
  occasion text not null,
  service_mode text not null,
  guests integer not null,
  event_date text not null,
  serve_time text not null,
  host_name text not null,
  host_email text not null,
  total_usd integer not null,
  deposit_usd integer not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_host_bookings_created_at on public.host_bookings (created_at desc);

-- 10. Verified host reviews for partner chefs
create table if not exists public.chef_reviews (
  id text primary key,
  partner_id text not null,
  host_name text not null,
  city text not null default '',
  occasion text not null default 'Gathering',
  guests integer not null default 20,
  rating integer not null check (rating between 1 and 5),
  quote text not null,
  repeat_host boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_chef_reviews_partner on public.chef_reviews (partner_id, created_at desc);

-- 11. Partner commercial commissary kitchen reservations
create table if not exists public.commissary_reservations (
  id text primary key,
  kitchen_id text not null,
  kitchen_name text not null,
  hub_id text not null,
  partner_name text not null,
  plan_type text not null,
  shift_label text not null,
  shift_date text not null,
  walk_in_bulk_drop boolean not null default true,
  total_usd integer not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_commissary_reservations_created_at on public.commissary_reservations (created_at desc);

-- 12. Verified home-cook reviews for Va Dunu meal kits
create table if not exists public.kit_reviews (
  id text primary key,
  kit_id text not null,
  cook_name text not null,
  city text not null default 'Verified Kitchen',
  tier_cooked text not null default 'Table Box (4–6)',
  rating integer not null check (rating between 1 and 5),
  quote text not null,
  first_time_cook boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_kit_reviews_kit on public.kit_reviews (kit_id, created_at desc);

-- Atomic serial-number reservation RPC for Va Dunu Forge Batch #001
-- Locks the forge_batches row with FOR UPDATE so concurrent serverless calls never collide on serial_number.
create or replace function public.reserve_forge_preorder(
  p_sku text,
  p_finish text,
  p_payment_plan text,
  p_hub_id text,
  p_currency_code text,
  p_customer_name text,
  p_customer_email text,
  p_city text,
  p_stripe_intent_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_batch public.forge_batches%rowtype;
  v_next_serial integer;
  v_amount integer;
  v_id text;
  v_now timestamptz := now();
begin
  select * into v_batch
  from public.forge_batches
  where sku = p_sku
  for update;

  if not found then
    raise exception 'UNKNOWN_SKU:%', p_sku;
  end if;

  if v_batch.reserved_count >= v_batch.total_allocation then
    raise exception 'SOLD_OUT:%', v_batch.name;
  end if;

  v_next_serial := v_batch.reserved_count + 1;
  v_amount := case when p_payment_plan = 'full' then v_batch.full_price_usd else v_batch.deposit_usd end;
  v_id := 'FRG-' || upper(p_hub_id) || '-' || lpad(v_next_serial::text, 4, '0');

  update public.forge_batches
  set reserved_count = v_next_serial, updated_at = v_now
  where sku = p_sku
  returning * into v_batch;

  insert into public.preorders (
    id, sku, serial_number, finish, payment_plan, amount_charged_usd,
    hub_id, currency_code, customer_name, customer_email, city, stripe_intent_id, created_at
  ) values (
    v_id, p_sku, v_next_serial, p_finish, p_payment_plan, v_amount,
    p_hub_id, p_currency_code, p_customer_name, p_customer_email, p_city, p_stripe_intent_id, v_now
  );

  return jsonb_build_object(
    'id', v_id,
    'sku', p_sku,
    'productName', v_batch.name,
    'serialNumber', v_next_serial,
    'totalAllocation', v_batch.total_allocation,
    'finish', p_finish,
    'paymentPlan', p_payment_plan,
    'amountChargedUsd', v_amount,
    'shipWindow', v_batch.ship_window,
    'stripeIntentId', p_stripe_intent_id,
    'createdAt', v_now,
    'batch', to_jsonb(v_batch)
  );
end;
$$;

revoke all on function public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text) to service_role;

-- Row-Level Security (RLS): enable on all 12 tables.
-- Vercel serverless API uses SUPABASE_SERVICE_ROLE_KEY (bypasses RLS securely server-side).
-- Direct anon browser access is restricted strictly to public catalog & verified review reads.
alter table public.forge_batches enable row level security;
alter table public.preorders enable row level security;
alter table public.orders enable row level security;
alter table public.partner_dispatch enable row level security;
alter table public.partner_applications enable row level security;
alter table public.qr_batches enable row level security;
alter table public.cook_logs enable row level security;
alter table public.grocery_handoffs enable row level security;
alter table public.host_bookings enable row level security;
alter table public.chef_reviews enable row level security;
alter table public.commissary_reservations enable row level security;
alter table public.kit_reviews enable row level security;

drop policy if exists "Public read forge batches" on public.forge_batches;
create policy "Public read forge batches" on public.forge_batches for select using (true);

drop policy if exists "Public read qr batches" on public.qr_batches;
create policy "Public read qr batches" on public.qr_batches for select using (true);

drop policy if exists "Public read chef reviews" on public.chef_reviews;
create policy "Public read chef reviews" on public.chef_reviews for select using (true);

drop policy if exists "Public read kit reviews" on public.kit_reviews;
create policy "Public read kit reviews" on public.kit_reviews for select using (true);

drop policy if exists "Users manage own cook logs" on public.cook_logs;
create policy "Users manage own cook logs" on public.cook_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
