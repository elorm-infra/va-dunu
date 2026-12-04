-- Inactive qualification contract. Apply only to an isolated disposable DB
-- until the roles, data model and operating policy receive deployment approval.
begin;
create schema forge_ordering;
revoke all on schema forge_ordering from public;

create table forge_ordering.offers (
  sku text not null, market text not null, enabled boolean not null default false,
  policy_revision text not null check (length(policy_revision) between 1 and 80),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  unit_cents integer not null check (unit_cents between 1 and 100000000),
  shipping_cents integer not null check (shipping_cents between 0 and 100000000),
  tax_cents_per_unit integer not null check (tax_cents_per_unit between 0 and 100000000),
  primary key(sku, market)
);
create table forge_ordering.inventory (
  sku text not null, market text not null,
  on_hand integer not null check(on_hand >= 0),
  held integer not null default 0 check(held >= 0 and held <= on_hand),
  primary key(sku, market),
  foreign key(sku, market) references forge_ordering.offers
);
create table forge_ordering.quotes (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null,
  sku text not null, market text not null, quantity integer not null check(quantity between 1 and 4),
  policy_revision text not null, currency text not null,
  subtotal_cents integer not null, shipping_cents integer not null, tax_cents integer not null,
  total_cents integer generated always as (subtotal_cents + shipping_cents + tax_cents) stored,
  expires_at timestamptz not null default clock_timestamp() + interval '5 minutes',
  foreign key(sku, market) references forge_ordering.offers,
  unique(id, owner_id)
);
create type forge_ordering.order_state as enum ('pending_payment','paid','fulfilled','cancelled','expired','refunded');
create table forge_ordering.orders (
  id uuid primary key default gen_random_uuid(), quote_id uuid not null unique,
  owner_id uuid not null, idempotency_key text not null check(idempotency_key ~ '^[A-Za-z0-9_-]{8,80}$'),
  state forge_ordering.order_state not null default 'pending_payment',
  hold_until timestamptz not null default clock_timestamp() + interval '15 minutes',
  foreign key(quote_id, owner_id) references forge_ordering.quotes(id, owner_id),
  unique(owner_id,idempotency_key)
);
create index pending_holds on forge_ordering.orders(hold_until,id) where state='pending_payment';
create table forge_ordering.timeline (
  position bigint generated always as identity primary key,
  order_id uuid not null references forge_ordering.orders,
  state forge_ordering.order_state not null,
  occurred_at timestamptz not null default clock_timestamp()
);
create index timeline_order on forge_ordering.timeline(order_id,position);
create table forge_ordering.reconciled_events (
  event_id text primary key check(event_id ~ '^[A-Za-z0-9_-]{8,120}$'),
  order_id uuid not null references forge_ordering.orders, action text not null
    check(action in ('capture','fulfill','refund')),
  total_cents integer not null, currency text not null
);

-- No client or runtime table access; only the owner of this private schema can
-- seed commercial terms and inventory or inspect all raw orders.
alter table forge_ordering.offers enable row level security;
alter table forge_ordering.inventory enable row level security;
alter table forge_ordering.quotes enable row level security;
alter table forge_ordering.orders enable row level security;
alter table forge_ordering.timeline enable row level security;
alter table forge_ordering.reconciled_events enable row level security;
revoke all on all tables in schema forge_ordering from public;

create function forge_ordering.public_quote(q forge_ordering.quotes) returns jsonb
language sql stable set search_path = pg_catalog, forge_ordering as $$
  select jsonb_build_object('id',q.id,'sku',q.sku,'market',q.market,'quantity',q.quantity,
    'policyRevision',q.policy_revision,'currency',q.currency,'subtotalCents',q.subtotal_cents,
    'shippingCents',q.shipping_cents,'taxCents',q.tax_cents,'totalCents',q.total_cents,'expiresAt',q.expires_at);
$$;
create function forge_ordering.public_order(o forge_ordering.orders) returns jsonb
language sql stable set search_path = pg_catalog, forge_ordering as $$
  select jsonb_build_object('id',o.id,'state',o.state,'holdUntil',o.hold_until,
    'quote',forge_ordering.public_quote(q),
    'history',coalesce((select jsonb_agg(jsonb_build_object('state',t.state,'at',t.occurred_at) order by t.position)
      from forge_ordering.timeline t where t.order_id=o.id),'[]'::jsonb))
  from forge_ordering.quotes q where q.id=o.quote_id;
$$;
create function forge_ordering.record_state(p_id uuid,p_state forge_ordering.order_state) returns forge_ordering.orders
language plpgsql set search_path = pg_catalog, forge_ordering as $$
declare o forge_ordering.orders;
begin
  update forge_ordering.orders set state=p_state where id=p_id returning * into strict o;
  insert into forge_ordering.timeline(order_id,state) values(o.id,o.state);
  return o;
end;
$$;

create function forge_ordering.quote(p_owner uuid,p_sku text,p_market text,p_qty integer) returns jsonb
language plpgsql security definer set search_path = pg_catalog, forge_ordering as $$
declare f forge_ordering.offers; q forge_ordering.quotes;
begin
  if p_owner is null or p_qty is null or p_qty not between 1 and 4 or
    coalesce(p_sku,'') !~ '^[A-Za-z0-9_-]{1,40}$' or coalesce(p_market,'') !~ '^[A-Za-z0-9_-]{1,24}$' then
    raise exception 'INVALID_REQUEST';
  end if;
  select o.* into f from forge_ordering.offers o
    join forge_ordering.inventory i using(sku,market)
    where o.sku=p_sku and o.market=p_market and o.enabled and i.on_hand-i.held>=p_qty;
  if not found then raise exception 'OFFER_UNAVAILABLE'; end if;
  insert into forge_ordering.quotes(owner_id,sku,market,quantity,policy_revision,currency,subtotal_cents,shipping_cents,tax_cents)
    values(p_owner,f.sku,f.market,p_qty,f.policy_revision,f.currency,
      f.unit_cents*p_qty,f.shipping_cents,f.tax_cents_per_unit*p_qty) returning * into q;
  return forge_ordering.public_quote(q);
end;
$$;

create function forge_ordering.place(p_owner uuid,p_quote uuid,p_key text,p_market text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, forge_ordering as $$
declare q forge_ordering.quotes; o forge_ordering.orders;
begin
  if p_owner is null or p_quote is null or coalesce(p_key,'') !~ '^[A-Za-z0-9_-]{8,80}$'
    or coalesce(p_market,'') !~ '^[A-Za-z0-9_-]{1,24}$' then
    raise exception 'INVALID_REQUEST';
  end if;
  -- Serialize retries for this owner/key before loading prior outcome. Any hash
  -- collision can only add contention; canonical uniqueness below is exact.
  perform pg_advisory_xact_lock(hashtextextended('forge-order:'||p_owner::text||':'||p_key,0));
  select * into o from forge_ordering.orders where owner_id=p_owner and idempotency_key=p_key;
  if found then
    if o.quote_id<>p_quote then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    perform 1 from forge_ordering.quotes where id=o.quote_id and market=p_market;
    if not found then raise exception 'QUOTE_NOT_FOUND'; end if;
    return jsonb_build_object('replayed',true,'order',forge_ordering.public_order(o));
  end if;
  select * into q from forge_ordering.quotes where id=p_quote and owner_id=p_owner and market=p_market for update;
  if not found then raise exception 'QUOTE_NOT_FOUND'; end if;
  if q.expires_at<=clock_timestamp() then raise exception 'QUOTE_EXPIRED'; end if;
  if exists(select 1 from forge_ordering.orders where quote_id=q.id) then raise exception 'QUOTE_USED'; end if;
  -- Recheck offer policy under a lock before honoring even a previously issued
  -- quote. No catalog fields can be sent by the client when placing an order.
  perform 1 from forge_ordering.offers where sku=q.sku and market=q.market and enabled
    and policy_revision=q.policy_revision for share;
  if not found then raise exception 'OFFER_UNAVAILABLE'; end if;
  update forge_ordering.inventory set held=held+q.quantity
    where sku=q.sku and market=q.market and on_hand-held>=q.quantity;
  if not found then raise exception 'OUT_OF_STOCK'; end if;
  if q.expires_at<=clock_timestamp() then raise exception 'QUOTE_EXPIRED'; end if;
  insert into forge_ordering.orders(quote_id,owner_id,idempotency_key)
    values(q.id,p_owner,p_key) returning * into o;
  insert into forge_ordering.timeline(order_id,state) values(o.id,o.state);
  return jsonb_build_object('replayed',false,'order',forge_ordering.public_order(o));
end;
$$;

create function forge_ordering.get_order(p_owner uuid,p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, forge_ordering as $$
declare o forge_ordering.orders;
begin
  select * into o from forge_ordering.orders where id=p_id and owner_id=p_owner;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  return forge_ordering.public_order(o);
end;
$$;

create function forge_ordering.release_hold(p_quote uuid,p_fulfill boolean) returns void
language plpgsql set search_path = pg_catalog, forge_ordering as $$
declare q forge_ordering.quotes;
begin
  select * into strict q from forge_ordering.quotes where id=p_quote;
  update forge_ordering.inventory set held=held-q.quantity,
    on_hand=on_hand-(case when p_fulfill then q.quantity else 0 end)
    where sku=q.sku and market=q.market and held>=q.quantity;
  if not found then raise exception 'INVENTORY_INVARIANT'; end if;
end;
$$;
create function forge_ordering.cancel(p_owner uuid,p_id uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, forge_ordering as $$
declare o forge_ordering.orders;
begin
  select * into o from forge_ordering.orders where id=p_id and owner_id=p_owner for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.state='cancelled' then return forge_ordering.public_order(o); end if;
  if o.state<>'pending_payment' then raise exception 'CANCELLATION_UNAVAILABLE'; end if;
  perform forge_ordering.release_hold(o.quote_id,false);
  o:=forge_ordering.record_state(o.id,'cancelled');
  return forge_ordering.public_order(o);
end;
$$;

-- Trusted reconciler input, NOT a payment-provider signature verifier. A late
-- capture is rejected for manual/provider reconciliation; never revive a hold.
create function forge_ordering.reconcile(p_event text,p_id uuid,p_action text,p_total integer,p_currency text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, forge_ordering as $$
declare o forge_ordering.orders; q forge_ordering.quotes; e forge_ordering.reconciled_events;
begin
  if coalesce(p_event,'') !~ '^[A-Za-z0-9_-]{8,120}$' or p_id is null or
    coalesce(p_action,'') not in ('capture','fulfill','refund') or
    p_total is null or p_total<0 or coalesce(p_currency,'') !~ '^[A-Z]{3}$' then raise exception 'INVALID_REQUEST'; end if;
  perform pg_advisory_xact_lock(hashtextextended('forge-event:'||p_event,0));
  select * into e from forge_ordering.reconciled_events where event_id=p_event;
  if found then
    if (e.order_id,e.action,e.total_cents,e.currency)<>(p_id,p_action,p_total,p_currency) then raise exception 'EVENT_CONFLICT'; end if;
    select * into strict o from forge_ordering.orders where id=p_id;
    return jsonb_build_object('replayed',true,'order',forge_ordering.public_order(o));
  end if;
  select * into o from forge_ordering.orders where id=p_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  select * into strict q from forge_ordering.quotes where id=o.quote_id;
  if (q.total_cents,q.currency)<>(p_total,p_currency) then raise exception 'AMOUNT_MISMATCH'; end if;
  if p_action='capture' and o.state in ('pending_payment','expired') and o.hold_until<=clock_timestamp() then
    raise exception 'HOLD_EXPIRED';
  elsif p_action='capture' and o.state='pending_payment' then
    o:=forge_ordering.record_state(o.id,'paid');
  elsif p_action='fulfill' and o.state='paid' then
    perform forge_ordering.release_hold(o.quote_id,true);
    o:=forge_ordering.record_state(o.id,'fulfilled');
  elsif p_action='refund' and o.state in ('paid','fulfilled') then
    if o.state='paid' then perform forge_ordering.release_hold(o.quote_id,false); end if;
    o:=forge_ordering.record_state(o.id,'refunded');
  else raise exception 'INVALID_TRANSITION'; end if;
  insert into forge_ordering.reconciled_events values(p_event,o.id,p_action,p_total,p_currency);
  return jsonb_build_object('replayed',false,'order',forge_ordering.public_order(o));
end;
$$;

create function forge_ordering.expire_holds(p_limit integer) returns integer
language plpgsql security definer set search_path = pg_catalog, forge_ordering as $$
declare o record; n integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 128 then raise exception 'INVALID_REQUEST'; end if;
  for o in select a.id,a.quote_id from forge_ordering.orders a join forge_ordering.quotes q on q.id=a.quote_id
    where a.state='pending_payment' and a.hold_until<=clock_timestamp()
    order by q.sku,q.market,a.id limit p_limit for update of a skip locked
  loop
    perform forge_ordering.release_hold(o.quote_id,false);
    perform forge_ordering.record_state(o.id,'expired');
    n:=n+1;
  end loop;
  return n;
end;
$$;

revoke all on all functions in schema forge_ordering from public;
grant usage on schema forge_ordering to forge_customer_runtime,forge_ops_runtime;
grant execute on function forge_ordering.quote(uuid,text,text,integer),
  forge_ordering.place(uuid,uuid,text,text),forge_ordering.get_order(uuid,uuid),forge_ordering.cancel(uuid,uuid)
  to forge_customer_runtime;
grant execute on function forge_ordering.reconcile(text,uuid,text,integer,text),forge_ordering.expire_holds(integer)
  to forge_ops_runtime;
commit;
