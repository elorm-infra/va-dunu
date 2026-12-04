import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import postgres from 'postgres';
import { createForgePostgresRepository } from '../server/forge/order-postgres.mjs';
import { createForgePaymentFixture } from '../server/forge/payment-fixture.mjs';
import { createProtectedForgeOrderHttp } from '../server/forge/order-protected-http.mjs';
import { fixtureAuthority } from './fixtures/forge-order-session.mjs';

const ONLY_DATABASE = 'va_dunu_forge_ci';
const actors = ['77777777-0000-4000-8000-000000000001', '77777777-0000-4000-8000-000000000002'];
const sample = { sku: 'fixture-sku', market: 'test-us', quantity: 1 };
const contracts = [
  'forge_ordering.quote(uuid,text,text,integer)', 'forge_ordering.place(uuid,uuid,text,text)',
  'forge_ordering.get_order(uuid,uuid)', 'forge_ordering.cancel(uuid,uuid)',
  'forge_ordering.reconcile(text,uuid,text,integer,text)', 'forge_ordering.expire_holds(integer)',
];

test('Forge PostgreSQL: authorization, snapshots, concurrent inventory, event replay and expiry', { timeout: 40_000 }, async t => {
  if (process.env.VA_DUNU_FORGE_PG_QUALIFICATION !== 'disposable' || process.env.PGHOST !== '127.0.0.1' ||
      process.env.PGDATABASE !== ONLY_DATABASE || !/^\d{4,5}$/.test(process.env.PGPORT || '')) {
    throw new Error('Use the named disposable localhost Forge qualification database only.');
  }
  const db = postgres({ host: '127.0.0.1', port: Number(process.env.PGPORT), database: ONLY_DATABASE,
    username: process.env.PGUSER, password: process.env.PGPASSWORD, ssl: false, max: 8, onnotice: () => {} });
  t.after(() => db.end({ timeout: 4 }));
  const [before] = await db`select current_database() as name,
    to_regnamespace('forge_ordering') as existing,
    current_setting('server_version_num')::int as version`;
  assert.equal(before.name, ONLY_DATABASE);
  assert.equal(before.existing, null, 'do not reuse a previously-bootstrapped DB');
  assert(before.version >= 170000);
  await db.unsafe('create role forge_customer_runtime nologin; create role forge_ops_runtime nologin; create role forge_outsider nologin;');
  // Static trusted SQL file; no arguments, provider data or production directories.
  const migration = await db.reserve();
  try { await migration.unsafe(await readFile(new URL('../server/forge/order-postgres.sql',import.meta.url),'utf8')); }
  finally { migration.release(); }
  await db`insert into forge_ordering.offers values
    ('fixture-sku','test-us',true,'fixture-rev-1','USD',12345,1200,54),
    ('fixture-hold','test-us',true,'fixture-rev-1','USD',12345,1200,54),
    ('fixture-rev','test-us',true,'fixture-rev-1','USD',12345,1200,54),
    ('fixture-http','test-us',true,'fixture-rev-1','USD',12345,1200,54)`;
  await db`insert into forge_ordering.inventory(sku,market,on_hand) values
    ('fixture-sku','test-us',3),('fixture-hold','test-us',1),('fixture-rev','test-us',1),('fixture-http','test-us',1)`;
  const customer = (parts,...params) => db.begin(async tx => {
    await tx`set local role forge_customer_runtime`;
    return tx(parts,...params);
  });
  const operator = (parts,...params) => db.begin(async tx => {
    await tx`set local role forge_ops_runtime`;
    return tx(parts,...params);
  });
  const outsider = (parts,...params) => db.begin(async tx => {
    await tx`set local role forge_outsider`;
    return tx(parts,...params);
  });
  const repo = createForgePostgresRepository({ customerSql: customer, opsSql: operator });
  const place = (actorId,order) => repo.place(actorId,{market:sample.market,...order});
  const [a,b] = actors;
  const is = code => err => err.code === code;
  const event = (order, action, eventId, extra = {}) => repo.reconcile({
    eventId, orderId: order.id, action, totalCents: order.quote.totalCents, currency: order.quote.currency, ...extra,
  });
  const stock = async sku => (await db`select on_hand,held from forge_ordering.inventory where sku=${sku}`)[0];

  for (const name of contracts) {
    const [priv] = await db`select has_function_privilege('forge_outsider',${name},'EXECUTE') as exposed`;
    assert.equal(priv.exposed, false, name);
  }
  await assert.rejects(outsider`select forge_ordering.quote(${a}::uuid,'fixture-sku','test-us',1)`, is('42501'));
  await assert.rejects(customer`select * from forge_ordering.orders`, is('42501'));
  await assert.rejects(operator`select * from forge_ordering.reconciled_events`, is('42501'));
  await assert.rejects(repo.quote(a,{ ...sample, quantity: 0 }), is('INVALID_REQUEST'));
  const repriced = await repo.quote(a,{ ...sample, sku: 'fixture-rev' });
  await db`update forge_ordering.offers set policy_revision='fixture-rev-2',unit_cents=12346 where sku='fixture-rev'`;
  await assert.rejects(place(a,{quoteId:repriced.id,key:'repriced-1'}),is('OFFER_UNAVAILABLE'));
  assert.deepEqual(await stock('fixture-rev'),{on_hand:1,held:0});

  const q = await repo.quote(a,{...sample,quantity:2});
  assert.deepEqual([q.currency,q.subtotalCents,q.shippingCents,q.taxCents,q.totalCents],['USD',24690,1200,108,25998]);
  await assert.rejects(place(b,{quoteId:q.id,key:'other-owner'}),is('QUOTE_NOT_FOUND'));
  const same = await Promise.all([place(a,{quoteId:q.id,key:'same-key'}),place(a,{quoteId:q.id,key:'same-key'})]);
  assert.deepEqual(same.map(x=>x.replayed).sort(),[false,true]);
  assert.equal(same[0].order.id,same[1].order.id);
  assert.deepEqual(same[0].order.history.map(x=>x.state),['pending_payment']);
  assert.equal(JSON.stringify(same[0]).includes(a),false,'receipt must not contain owner ID');
  await assert.rejects(repo.get(b,same[0].order.id),is('ORDER_NOT_FOUND'));
  await assert.rejects(repo.cancel(b,same[0].order.id),is('ORDER_NOT_FOUND'));
  await assert.rejects(place(a,{quoteId:q.id,key:'other-key'}),is('QUOTE_USED'));
  const lastQuotes = await Promise.all([repo.quote(a,sample),repo.quote(b,sample)]);
  await assert.rejects(place(a,{quoteId:lastQuotes[0].id,key:'same-key'}),is('IDEMPOTENCY_CONFLICT'));
  const race = await Promise.allSettled(lastQuotes.map((quote,i)=>place(actors[i],{quoteId:quote.id,key:'last-unit'})));
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(race.find(x=>x.status==='rejected').reason.code,'OUT_OF_STOCK');
  assert.deepEqual(await stock('fixture-sku'),{on_hand:3,held:3});

  const first = same[0].order;
  await assert.rejects(customer`select forge_ordering.reconcile('fixture-evil',${first.id}::uuid,'capture',25998,'USD')`,is('42501'));
  await assert.rejects(operator`select forge_ordering.get_order(${a}::uuid,${first.id}::uuid)`,is('42501'));
  await assert.rejects(event(first,'capture','fixture-amount',{totalCents:1}),is('AMOUNT_MISMATCH'));
  await assert.rejects(event(first,'fulfill','fixture-unpaid'),is('INVALID_TRANSITION'));
  const paid = await Promise.all([event(first,'capture','fixture-capture-1'),event(first,'capture','fixture-capture-1')]);
  assert.deepEqual(paid.map(x=>x.replayed).sort(),[false,true]);
  await assert.rejects(event(first,'refund','fixture-capture-1'),is('EVENT_CONFLICT'));
  await assert.rejects(repo.cancel(a,first.id),is('CANCELLATION_UNAVAILABLE'));
  assert.equal((await event(first,'fulfill','fixture-fulfill-1')).order.state,'fulfilled');
  assert.deepEqual(await stock('fixture-sku'),{on_hand:1,held:1});
  assert.equal((await event(first,'refund','fixture-refund-1')).order.state,'refunded');
  assert.deepEqual(await stock('fixture-sku'),{on_hand:1,held:1},'no assumed return restock');

  const winnerIndex = race.findIndex(x=>x.status==='fulfilled'), win = race[winnerIndex].value.order;
  const canceled = await Promise.all([repo.cancel(actors[winnerIndex],win.id),repo.cancel(actors[winnerIndex],win.id)]);
  assert.deepEqual(canceled.map(x=>x.state),['cancelled','cancelled']);
  assert.deepEqual(await stock('fixture-sku'),{on_hand:1,held:0});

  const h = await repo.quote(a,{...sample,sku:'fixture-hold'});
  const held = (await place(a,{quoteId:h.id,key:'expire-1'})).order;
  await db`update forge_ordering.orders set hold_until=clock_timestamp()-interval '1 minute' where id=${held.id}`;
  await assert.rejects(event(held,'capture','late-capture-1'),is('HOLD_EXPIRED'));
  const expiries = await Promise.all([repo.expireHolds(1),repo.expireHolds(1)]);
  assert.deepEqual(expiries.sort(),[0,1]);
  assert.equal((await repo.get(a,held.id)).state,'expired');
  assert.deepEqual(await stock('fixture-hold'),{on_hand:1,held:0});
  await assert.rejects(event(held,'capture','late-capture-1'),is('HOLD_EXPIRED'));
  const next = await repo.quote(a,{...sample,sku:'fixture-hold'});
  const retry = (await place(a,{quoteId:next.id,key:'expire-2'})).order;
  await event(retry,'capture','fixture-capture-2');
  assert.equal((await event(retry,'refund','fixture-refund-2')).order.state,'refunded');
  assert.deepEqual(await stock('fixture-hold'),{on_hand:1,held:0});
  const old = await repo.quote(a,{...sample,sku:'fixture-hold'});
  await db`update forge_ordering.quotes set expires_at=clock_timestamp()-interval '1 minute' where id=${old.id}`;
  await assert.rejects(place(a,{quoteId:old.id,key:'quote-timeout'}),is('QUOTE_EXPIRED'));
  const payment = createForgePaymentFixture();
  const send = (order, action, eventId, over = {}) => payment.apply(payment.sign({
    orderId: order.id, type: 'forge.fixture.payment.' + action, eventId,
    currency: order.quote.currency, totalCents: order.quote.totalCents, ...over,
  }), repo);
  const signedQuote = await repo.quote(a,{...sample,sku:'fixture-hold'});
  const signedOrder = (await place(a,{quoteId:signedQuote.id,key:'signed-order'})).order;
  const rejectedEarly = await send(signedOrder,'refunded','fixture_evt_refund_01');
  assert.equal(rejectedEarly.reason,'out_of_sequence');
  assert.equal(rejectedEarly.status,'needs_review');
  assert.equal((await repo.get(a,signedOrder.id)).state,'pending_payment');
  const wrong = await send(signedOrder,'captured','fixture_evt_mismatch_01',{currency:'EUR'});
  assert.equal(wrong.reason,'amount_or_currency_mismatch');
  assert.equal(wrong.owner,'payment_operations');
  assert.equal((await repo.get(a,signedOrder.id)).state,'pending_payment');
  const correctlySigned = await Promise.all([
    send(signedOrder,'captured','fixture_evt_capture_01'),send(signedOrder,'captured','fixture_evt_capture_01'),
  ]);
  assert.deepEqual(correctlySigned.map(x=>x.status).sort(),['applied','duplicate']);
  assert.equal((await send(signedOrder,'refunded','fixture_evt_capture_01')).reason,'conflicting_event_id');
  assert.equal((await send(signedOrder,'refunded','fixture_evt_refund_01')).orderState,'refunded');
  assert.equal((await send(signedOrder,'refunded','fixture_evt_refund_01')).status,'duplicate');
  assert.deepEqual(await stock('fixture-hold'),{on_hand:1,held:0});
  const signedLate = await send(held,'captured','fixture_evt_late_001');
  assert.equal(signedLate.reason,'late_capture');
  assert.equal(signedLate.caseKey,'forge-payment-fixture:fixture_evt_late_001');
  assert.equal((await repo.get(a,held.id)).state,'expired');
  assert.deepEqual(await stock('fixture-hold'),{on_hand:1,held:0});

  // Exercise real signed synthetic claims through the default-off adapter;
  // no provider, public router, deployment or real account is involved.
  const auth = fixtureAuthority();
  const protectedHandler = createProtectedForgeOrderHttp({ ...auth, enabled:true, repository:repo });
  const http = async (path, token, body, key) => {
    const response = await protectedHandler(new Request(auth.origin+'/api/forge/private/v1'+path,{
      method:body===undefined ? 'GET' : 'POST',
      headers:{ Authorization:'Bearer '+token, ...(key?{'Idempotency-Key':key}:{}),
        ...(body===undefined?{}:{'Content-Type':'application/json',Origin:auth.origin}) },
      ...(body===undefined?{}:{body:JSON.stringify(body)}),
    }));
    assert.equal(response.headers.get('cache-control'),'no-store');
    return { status:response.status,...await response.json() };
  };
  const shopper = auth.issue(a), outsiderToken = auth.issue(b), wrongMarket = auth.issue(a,{market:'other-market'});
  const httpQuote = await http('/quotes',shopper,{sku:'fixture-http',quantity:1});
  assert.equal(httpQuote.status,201);
  assert.equal(httpQuote.quote.market,'test-us');
  assert.equal(httpQuote.quote.totalCents,13599);
  const submit = {quoteId:httpQuote.quote.id};
  assert.equal((await http('/orders',outsiderToken,submit,'same-retry')).code,'QUOTE_NOT_FOUND');
  assert.equal((await http('/orders',wrongMarket,submit,'same-retry')).code,'QUOTE_NOT_FOUND');
  const attempts = await Promise.all([http('/orders',shopper,submit,'same-retry'),http('/orders',shopper,submit,'same-retry')]);
  assert.deepEqual(attempts.map(x=>x.status).sort(),[200,201]);
  assert.equal(attempts[0].order.id,attempts[1].order.id);
  assert.equal((await http('/orders',wrongMarket,submit,'same-retry')).code,'QUOTE_NOT_FOUND');
  const path = '/orders/'+attempts[0].order.id;
  assert.equal((await http(path,outsiderToken)).code,'ORDER_NOT_FOUND');
  assert.equal((await http(path+'/cancel',outsiderToken,{})).code,'ORDER_NOT_FOUND');
  assert.equal((await http(path,shopper)).order.state,'pending_payment');
  assert.deepEqual(await stock('fixture-http'),{on_hand:1,held:1});
  assert.equal((await http(path+'/cancel',shopper,{})).order.state,'cancelled');
  assert.equal((await http(path+'/cancel',shopper,{})).order.state,'cancelled');
  assert.deepEqual(await stock('fixture-http'),{on_hand:1,held:0});

});
