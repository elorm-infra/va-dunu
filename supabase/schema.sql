-- Va Dunu Culinary Operating Platform — Production Supabase Postgres Schema
-- Supports Stripe Connect 3-way split settlement, Va Dunu Forge founding-batch pre-orders,
-- QR batch provenance verification, certified partner dispatch QA, and cook log sync.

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

create table if not exists public.orders (
  id text primary key,
  hub_id text not null,
  currency_code text not null,
  items jsonb not null,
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

create table if not exists public.partner_dispatch (
  id text primary key,
  event_name text not null,
  hub_id text not null,
  city text not null,
  partner_name text not null,
  guests integer not null,
  playbook_title text not null,
  event_date_label text not null,
  stage text not null check (stage in ('Bulk kit shipped', 'Prep in progress', 'Temp check verified', 'Dispatched')),
  order_total_usd integer not null,
  bulk_supply_revenue_usd integer not null,
  platform_fee_usd integer not null,
  partner_payout_usd integer not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.partner_applications (
  id text primary key,
  kitchen_name text not null,
  city text not null,
  hub_id text not null,
  email text,
  specialty text,
  status text not null default 'received',
  created_at timestamptz not null default now()
);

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

-- Enable Row-Level Security for public read on catalog/batches and Edge Function / service writes
alter table public.forge_batches enable row level security;
alter table public.qr_batches enable row level security;

create policy "Public read forge batches" on public.forge_batches
  for select using (true);

create policy "Public read qr batches" on public.qr_batches
  for select using (true);
