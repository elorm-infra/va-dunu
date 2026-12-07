import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer as createTlsServer, get as tlsGet, request as tlsRequest } from 'node:https';
import { once } from 'node:events';
import test, { before } from 'node:test';
import postgres from 'postgres';
import { createServer } from 'vite';
import { createSharedTable } from '../packages/core/src/gathering/sharedTable.ts';
import { createDurableIdentityFixture } from '../qualification/shared-table/durableIdentity.mjs';
import { createProtectedHostVerifier } from '../qualification/shared-table/protectedHostVerifier.mjs';
import { createSupabaseIdentityVerifier } from '../server/hosting/identity.ts';

if (process.env.PGHOST !== '127.0.0.1' || process.env.PGDATABASE !== 'va_dunu_shared_table_fixture') {
  throw new Error('Use an empty disposable Shared Table Postgres database on loopback.');
}
const connect = () => postgres({
  host: '127.0.0.1', port: Number(process.env.PGPORT || 5432),
  database: 'va_dunu_shared_table_fixture', max: 1, connect_timeout: 3, prepare: false, ssl: false,
});
before(async () => {
  const sql = connect();
  try {
    await sql.unsafe(await readFile(new URL('../qualification/shared-table/durable-schema.sql', import.meta.url), 'utf8'));
  } finally {
    await sql.end({ timeout:2 });
  }
});
const hosts = new Map([['verified-a', 'owner-a'], ['verified-b', 'owner-b']]);
const owner = proof => hosts.get(proof);
const draft = title => createSharedTable(title, [
  { id: 'jollof', dish: 'Party Jollof', portions: 12, recipeRef: 'VD-009', bringBy: '18:00', hostOwned: true },
  { id: 'stew', dish: 'Red Red', portions: 6, recipeRef: 'VD-012', bringBy: '17:50', hostOwned: false },
]);
const claim = { kind: 'claim', slotId: 'stew', revision: 1, method: 'cook' };
const release = { kind: 'release', slotId: 'stew' };

test('Postgres preserves one-use passes and one winner across independent connections and service restart', async t => {
  const one = connect(), two = connect(), newProcessConnection = connect();
  t.after(async () => { await Promise.all([one, two, newProcessConnection].map(s => s.end({ timeout: 2 }))); });
  const [{ id: firstPid }] = await one`SELECT pg_backend_pid() AS id`;
  const [{ id: secondPid }] = await two`SELECT pg_backend_pid() AS id`;
  assert.notEqual(firstPid, secondPid);
  await one`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu)
    VALUES ('alpha','owner-a',${one.json(draft('Sunday'))}), ('beta','owner-b',${one.json(draft('Monday'))})`;

  const publicationKey = randomBytes(32);
  const a = createDurableIdentityFixture(one, owner, { publicationKey });
  const b = createDurableIdentityFixture(two, owner, { publicationKey });
  const reviewed = { occasion: 'Saturday supper', portions: 8 };
  assert.equal((await a.publishReviewedDraft('beta', 'verified-a', 'share-review', reviewed)).reason, 'host-required');
  const publishes = await Promise.all([
    a.publishReviewedDraft('beta', 'verified-b', 'share-review', reviewed),
    b.publishReviewedDraft('beta', 'verified-b', 'share-review', reviewed),
  ]);
  assert.equal(publishes[0].ok, true);
  assert.deepEqual(publishes[1], publishes[0]);
  const [{ n: publications }] = await one`SELECT count(*)::int AS n FROM shared_table_fixture.publications WHERE table_id='beta'`;
  assert.equal(publications, 1);
  const [bindings] = await one`SELECT read_hash FROM shared_table_fixture.tables WHERE id='beta'`;
  assert.notEqual(bindings.read_hash, publishes[0].readLink);
  const observed = await b.publicMenu(publishes[0].readLink);
  assert.equal(observed.menu.occasion, reviewed.occasion);
  assert.equal(observed.menu.slots[1].portions, reviewed.portions);
  assert.equal((await a.publishReviewedDraft('beta', 'verified-b', 'share-review', {...reviewed, portions: 9})).reason, 'intent-conflict');
  assert.equal((await b.publishReviewedDraft('beta', 'verified-b', 'other-review', reviewed)).reason, 'already-published');
  await a.stopSharing('beta', 'verified-b');
  assert.equal((await b.publishReviewedDraft('beta', 'verified-b', 'share-review', reviewed)).reason, 'publication-no-longer-active');
  assert.equal((await a.publicMenu(publishes[0].readLink)).reason, 'menu-unavailable');
  const fullReview = { occasion:'Family supper', serveAt:'18:25', slots:[
    { ...draft('Draft').slots[0], id:'main' },
    { ...draft('Draft').slots[1], portions:9, revision:2 },
    { id:'cake', dish:'Coconut sponge', recipeRef:null, portions:10, bringBy:'18:10', hostOwned:true, revision:1 },
  ] };
  await one`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu)
    VALUES ('family','owner-b',${one.json({...draft('Draft'), slots:fullReview.slots})})`;
  const noSignature = { ...fullReview, slots:fullReview.slots.slice(1) };
  assert.equal((await a.publishReviewedDraft('family', 'verified-b', 'omit-signature', noSignature)).reason, 'signature-required');
  const family = await b.publishReviewedDraft('family', 'verified-b', 'full-review', {
    ...fullReview, votes:[{ guestId:'private-voter' }], contributions:[{guestId:'private-cook'}],
  });
  assert.equal(family.ok, true);
  const familyMenu = await a.publicMenu(family.readLink);
  assert.equal(familyMenu.menu.serveAt, '18:25');
  assert.deepEqual(familyMenu.menu.slots.map(s=>[s.id,s.portions]), [['main',12],['stew',9],['cake',10]]);
  const [familyRaw] = await one`SELECT menu FROM shared_table_fixture.tables WHERE id='family'`;
  assert.deepEqual(familyRaw.menu.votes, []);
  assert.deepEqual(familyRaw.menu.contributions, []);
  assert.equal(familyRaw.menu.slots[1].revision, 2);
  assert.equal((await a.publish('alpha', 'verified-b')).reason, 'host-required');
  const { readLink } = await a.publish('alpha', 'verified-a');
  await b.publish('beta', 'verified-b');
  assert.deepEqual(Object.keys((await b.publicMenu(readLink)).menu.slots[0]), ['id','dish','portions','bringBy','coverage']);
  assert.equal((await a.redeem('alpha', readLink)).reason, 'pass-unavailable');
  assert.equal((await a.guestAction('alpha', readLink, 'forwarded', claim)).reason, 'guest-required');

  const { guestPass: expired } = await a.issuePass('alpha', 'verified-a', 'expired');
  await one`UPDATE shared_table_fixture.members SET pass_until=clock_timestamp()-interval '1 second' WHERE member_key='expired'`;
  assert.equal((await b.redeem('alpha', expired)).reason, 'pass-unavailable');
  const { guestPass } = await a.issuePass('alpha', 'verified-a', 'first');
  assert.equal((await b.redeem('beta', guestPass)).reason, 'pass-unavailable');
  const race = await Promise.all([a.redeem('alpha', guestPass), b.redeem('alpha', guestPass)]);
  assert.equal(race.filter(r => r.ok).length, 1);
  assert.equal(race.find(r => !r.ok).reason, 'pass-unavailable');
  const first = race.find(r => r.ok).session;
  const { guestPass: secondPass } = await b.issuePass('alpha', 'verified-a', 'second');
  const { session: second } = await b.redeem('alpha', secondPass);
  const attempts = await Promise.all([
    a.guestAction('alpha', first, 'first-claim', claim),
    b.guestAction('alpha', second, 'second-claim', claim),
  ]);
  assert.equal(attempts.filter(r => r.ok).length, 1);
  const winnerIndex = attempts.findIndex(r => r.ok);
  const [mine, other, winningIntent, winningMember] = winnerIndex === 0
    ? [first, second, 'first-claim', 'first'] : [second, first, 'second-claim', 'second'];
  assert.equal((await a.guestAction('alpha', other, 'bad-release', release)).reason, 'not-your-claim');

  // Recreate the service on another connection: there are no in-process grants or receipts.
  await Promise.all([one.end({ timeout: 2 }), two.end({ timeout: 2 })]);
  const restarted = createDurableIdentityFixture(newProcessConnection, owner);
  assert.equal((await restarted.guestMenu('alpha', mine)).menu.slots[1].mine, true);
  assert.deepEqual(await restarted.guestAction('alpha', mine, winningIntent, claim), { ok: true });
  assert.equal((await restarted.guestAction('alpha', mine, winningIntent, release)).reason, 'intent-conflict');
  assert.equal((await restarted.guestAction('beta', mine, 'different-table', release)).reason, 'guest-required');

  // Force receipt persistence to fail after the tentative release. The
  // transaction must retain the claim and allow retrying the same intent.
  await newProcessConnection`ALTER TABLE shared_table_fixture.receipts
    ADD CHECK (intent != 'fail-release')`;
  await assert.rejects(restarted.guestAction('alpha', mine, 'fail-release', release), { code: '23514' });
  assert.equal((await restarted.guestMenu('alpha', mine)).menu.slots[1].mine, true);
  const [{ n }] = await newProcessConnection`SELECT count(*)::int AS n FROM shared_table_fixture.receipts
    WHERE intent='fail-release'`;
  assert.equal(n, 0);

  const recovery = await restarted.issuePass('alpha', 'verified-a', winningMember);
  assert.equal((await restarted.guestAction('alpha', mine, 'old-session', release)).reason, 'guest-required');
  const current = await restarted.redeem('alpha', recovery.guestPass);
  assert.equal((await restarted.guestMenu('alpha', current.session)).menu.slots[1].mine, true);
  await restarted.revokeGuest('alpha', 'verified-a', winningMember);
  assert.equal((await restarted.guestAction('alpha', current.session, 'revoked', release)).reason, 'guest-required');
  assert.equal((await restarted.publicMenu(readLink)).menu.slots[1].coverage, 'covered');
  await restarted.stopSharing('alpha', 'verified-a');
  assert.equal((await restarted.publicMenu(readLink)).reason, 'menu-unavailable');
  assert.equal((await restarted.guestMenu('alpha', other)).reason, 'guest-required');
  const { readLink: newLink } = await restarted.publish('alpha', 'verified-a');
  assert.equal((await restarted.publicMenu(newLink)).menu.slots[1].coverage, 'covered');
  assert.equal((await restarted.guestMenu('alpha', other)).reason, 'guest-required');
});

test('Postgres owns the prepared request generation across release, retry and a new claim', async t => {
  const one = connect(), two = connect();
  const vite = await createServer({ configFile:false, server:{ middlewareMode:true, hmr:false } });
  t.after(async () => { await Promise.all([one.end({ timeout:2 }), two.end({ timeout:2 }), vite.close()]); });
  const { bindPreparedRequest, confirmPreparedDish, progressPreparedDish } =
    await vite.ssrLoadModule('/qualification/shared-table/preparedDishFixture.ts');
  const { createHostingRequest, transitionHostingRequest } =
    await vite.ssrLoadModule('/packages/core/src/hosting/request.ts');
  const a = createDurableIdentityFixture(one, owner), b = createDurableIdentityFixture(two, owner);
  const id = 'fixture-supper', slotId = 'fixture-kelewele', member = 'fixture-guest';
  const menu = createSharedTable('Sunday supper', [
    { id:slotId, dish:'Kelewele', portions:6, recipeRef:null, bringBy:'18:10', hostOwned:false },
  ]);
  const claimPrepared = { kind:'claim', slotId, revision:1, method:'request-prepared' };
  const dropPrepared = { kind:'release', slotId };
  const ownerRead = runner => runner.withPreparedRequest(id, 'verified-a', slotId, bindPreparedRequest);
  await one`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu) VALUES (${id},'owner-a',${one.json(menu)}), ('fixture-other','owner-b',${one.json(menu)})`;
  await b.publish('fixture-other', 'verified-b');
  const { readLink } = await a.publish(id, 'verified-a');
  const { guestPass } = await a.issuePass(id, 'verified-a', member);
  const { session } = await b.redeem(id, guestPass);
  assert.equal((await ownerRead(b)).reason, 'prepared-request-unavailable');
  await one`ALTER TABLE shared_table_fixture.receipts ADD CHECK (intent != 'fail-prepared')`;
  await assert.rejects(a.guestAction(id, session, 'fail-prepared', claimPrepared), { code:'23514' });
  assert.equal((await ownerRead(b)).reason, 'prepared-request-unavailable');
  assert.equal((await b.guestMenu(id, session)).menu.slots[0].coverage, 'open');
  assert.deepEqual(await Promise.all([
    a.guestAction(id, session, 'request-1', claimPrepared), b.guestAction(id, session, 'request-1', claimPrepared),
  ]), [{ ok:true }, { ok:true }]);
  const { decision:original } = await ownerRead(b);
  assert.match(original.preparedRequestId, /^fixture-[a-f0-9-]+$/);
  assert.equal(original.portions, 6);
  assert.equal((await a.withPreparedRequest(id, 'verified-b', slotId, bindPreparedRequest)).reason, 'host-required');
  assert.equal((await a.withPreparedRequest('fixture-other', 'verified-b', slotId, bindPreparedRequest)).reason, 'prepared-request-unavailable');
  assert.doesNotMatch(JSON.stringify(await a.publicMenu(readLink)), /preparedRequestId|fixture-guest/);
  assert.doesNotMatch(JSON.stringify(await b.guestMenu(id, session)), /preparedRequestId|fixture-guest/);

  const host = { role:'host', subject:'fixture-host' }, cook = { role:'cook', subject:'fixture-cook' };
  const hostActor = { role:'host', id:host.subject }, business = 'fixture-kitchen';
  const requestId = 'fixture-order', now = 1000;
  let request = createHostingRequest({ id:requestId, hostId:host.subject, cookId:business, city:'Fixture City',
    guests:12, eventDate:'2027-01-10', service:'dropoff' }, hostActor);
  request = transitionHostingRequest(request, hostActor, { type:'submit' }, 0, now);
  request = transitionHostingRequest(request, { role:'cook', id:business }, { type:'quote', quote:{
    subtotalCents:3500, feesCents:0, taxCents:0, currency:'USD', inclusions:'Synthetic Kelewele',
    cancellationTerms:'Rehearsal only', expiresAt:now+100,
  } }, 1, now);
  request = transitionHostingRequest(request, hostActor, { type:'accept', quoteRevision:1 }, 2, now);
  const offer = { requestId, quoteRevision:1, binding:original };
  const decision = (runner, act) => runner.withPreparedRequest(id, 'verified-a', slotId, act);
  const confirm = (table, scope) => confirmPreparedDish(offer, table, scope, request, host, 'fixture-confirm', now);
  let { decision:state } = await decision(a, confirm);
  state = (await decision(b, (table, scope) => progressPreparedDish(state, table, scope, cook, business,
    { type:'prepare', evidence:'fixture-prep' }, 0, now+1))).decision;
  const handoff = { type:'offer-handoff', evidence:'fixture-handoff',
    packageLabel:{ id:'fixture-label-kelewele', preparedRequestId:original.preparedRequestId },
    verifiedPresentReceiver:host.subject };

  await one`ALTER TABLE shared_table_fixture.receipts ADD CHECK (intent != 'fail-drop-prepared')`;
  await assert.rejects(a.guestAction(id, session, 'fail-drop-prepared', dropPrepared), { code:'23514' });
  assert.deepEqual((await ownerRead(b)).decision, original);
  assert.equal((await a.guestAction(id, session, 'drop', dropPrepared)).ok, true);
  assert.equal((await ownerRead(b)).reason, 'prepared-request-unavailable');
  assert.equal((await b.guestAction(id, session, 'request-1', claimPrepared)).ok, true); // receipt only
  assert.equal((await ownerRead(b)).reason, 'prepared-request-unavailable');
  assert.equal((await b.guestAction(id, session, 'request-2', claimPrepared)).ok, true);
  const { decision:current } = await ownerRead(a);
  assert.equal(current.dishRevision, original.dishRevision);
  assert.notEqual(current.preparedRequestId, original.preparedRequestId);
  assert.equal((await a.guestAction(id, session, 'drop', dropPrepared)).ok, true); // receipt only
  assert.deepEqual((await ownerRead(b)).decision, current);
  await assert.rejects(decision(b, confirm), { code:'STALE' });
  await assert.rejects(decision(a, (table, scope) => progressPreparedDish(state, table, scope, cook, business,
    handoff, 1, now+2)), { code:'STALE' });
  const rows = await one`SELECT id,retired_at IS NOT NULL AS retired FROM shared_table_fixture.prepared_intents
    WHERE table_id=${id}`;
  assert.deepEqual(new Map(rows.map(row => [row.id,row.retired])), new Map([
    [original.preparedRequestId,true], [current.preparedRequestId,false],
  ]));
});

test('a confirmed subject from an approved check can publish only its own reviewed menu', async t => {
  const sql = connect();
  t.after(()=>sql.end({timeout:2}));
  const subject = '11111111-1111-4111-8111-111111111111';
  const other = '22222222-2222-4222-8222-222222222222';
  const start = 1_800_000_000_000, end = start + 60_000;
  let time = start, lookups = 0;
  const repo = {repository:'elorm-infra/va-dunu',ref:'integration/shared-table-rehearsal',commit:'a'.repeat(40)};
  const origin = 'https://fixture-table-sample.vercel.app', deploymentId = 'dpl_fixture000001', run = '100001-1';
  const envelope = {
    enabled:true,
    approval:{...repo,start,end,origin,deploymentId,run},
    deployment:{...repo,origin,id:deploymentId,target:'preview',protected:true,state:'READY'},
    run:{...repo,id:run,syntheticOnly:true},
  };
  const verifyIdentity = createSupabaseIdentityVerifier({
    projectUrl:'https://fixture-table-sample.supabase.co',publishableKey:'sb_publishable_fixture',
    fetchImpl:async (_url,init)=>{
      lookups++;
      const id = init.headers.Authorization === 'Bearer token.owner.fixture' ? subject : other;
      return Response.json({id,aud:'authenticated',role:'authenticated',is_anonymous:false,
        email_confirmed_at:'2026-01-01T00:00:00Z',user_metadata:{role:'host',owner:subject}});
    },
  });
  const verified = createProtectedHostVerifier({readTrustedAdmission:async()=>envelope,verifyIdentity,now:()=>time});
  const assembly = createDurableIdentityFixture(sql,verified,{publicationKey:randomBytes(32)});
  const review = {occasion:'Reviewed guest menu',portions:8};
  await sql`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu) VALUES
    ('protected-owner',${subject},${sql.json(draft('owner draft'))}),
    ('protected-other',${other},${sql.json(draft('other draft'))})`;
  for (const [id,token] of [['protected-owner','token.other.fixture'],['protected-other','token.owner.fixture']]) {
    assert.deepEqual(await assembly.publishReviewedDraft(id,token,'hearsay',review),{ok:false,reason:'host-required'});
  }
  const found = await assembly.publishReviewedDraft('protected-owner','token.owner.fixture','reviewed',review);
  assert.equal(found.ok,true);
  assert.equal((await assembly.publicMenu(found.readLink)).menu.occasion,review.occasion);
  time = end;
  assert.deepEqual(await assembly.publishReviewedDraft('protected-other','token.other.fixture','expired',review),
    {ok:false,reason:'host-required'});
  assert.deepEqual(await sql`SELECT table_id FROM shared_table_fixture.publications
    WHERE table_id IN ('protected-owner','protected-other')`.then(rows=>[...rows]),[{table_id:'protected-owner'}]);
  assert.equal(lookups,3); // An expired approval must not even call the identity provider.
});

test('suggestions survive reconnect, replay once, and cannot displace a claim or cross a share', async t => {
  const first = connect(), second = connect();
  let firstClosed = false, reopened;
  t.after(async () => {
    await Promise.all([...(firstClosed ? [] : [first]), second, ...(reopened ? [reopened] : [])].map(sql=>sql.end({timeout:2})));
  });
  const table = 'guest-offers';
  await first`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu)
    VALUES (${table},'owner-a',${first.json(draft('Sunday offers'))})`;
  const a = createDurableIdentityFixture(first,owner), b = createDurableIdentityFixture(second,owner);
  const {readLink} = await a.publish(table,'verified-a');
  const admit = async member => {
    const pass = await b.issuePass(table,'verified-a',member);
    return (await b.redeem(table,pass.guestPass)).session;
  };
  const ama = await admit('ama'), kojo = await admit('kojo');
  const terms = {portions:6,bringBy:'17:50'}, revised = {...terms,portions:8};
  const offer = {kind:'suggest',dish:'Plantain cake',note:'Private family note',offerToBring:true,proposedTerms:terms};
  const [start,retry] = await Promise.all([
    a.guestSuggestion(table,ama,'submit-cake',offer),b.guestSuggestion(table,ama,'submit-cake',offer),
  ]);
  assert.equal(start.ok,true);
  assert.deepEqual(retry,start);
  assert.equal((await a.guestSuggestion(table,ama,'submit-cake',{...offer,dish:'Coconut cake'})).reason,'intent-conflict');
  assert.deepEqual((await a.guestSuggestions(table,kojo)).suggestions,[]);
  assert.equal((await a.guestSuggestions(table,ama)).suggestions.length,1);
  assert.equal((await a.hostSuggestions(table,'verified-b')).reason,'host-required');
  assert.equal((await a.hostSuggestion(table,'verified-a','review-cake',
    {kind:'review',id:start.id,revision:1,destination:{kind:'add'},terms:revised})).ok,true);
  assert.equal((await b.publicMenu(readLink)).menu.slots.length,2);
  const finish = {kind:'confirm',id:start.id,revision:2};
  assert.equal((await b.guestSuggestion(table,kojo,'confirm-cake',finish)).reason,'unavailable');
  const accepted = await a.guestSuggestion(table,ama,'confirm-cake',finish);
  assert.equal(accepted.ok,true);
  await first.end({timeout:2}); firstClosed = true;
  reopened = connect();
  const fresh = createDurableIdentityFixture(reopened,owner);
  assert.deepEqual(await fresh.guestSuggestion(table,ama,'confirm-cake',finish),accepted);
  const publicMenu = (await fresh.publicMenu(readLink)).menu;
  assert.deepEqual(publicMenu.slots.map(({dish,portions,coverage})=>[dish,portions,coverage]),[
    ['Party Jollof',12,'host'],['Red Red',6,'open'],['Plantain cake',8,'covered'],
  ]);
  assert.doesNotMatch(JSON.stringify(publicMenu),/Private family note|ama/);
  assert.equal((await fresh.guestSuggestions(table,ama)).suggestions[0].status,'added');

  const next = await fresh.guestSuggestion(table,ama,'submit-greens',{...offer,dish:'Garden egg stew'});
  assert.equal((await fresh.hostSuggestion(table,'verified-a','review-greens',{kind:'review',id:next.id,revision:1,
    destination:{kind:'replace',slotId:'stew',revision:1},terms:revised})).ok,true);
  assert.equal((await b.guestAction(table,kojo,'claim-stew',claim)).ok,true);
  assert.equal((await fresh.guestSuggestion(table,ama,'confirm-greens',{kind:'confirm',id:next.id,revision:2})).reason,
    'dish-unavailable');
  assert.equal((await b.guestMenu(table,kojo)).menu.slots.find(slot=>slot.id==='stew').mine,true);

  const nextShare = await b.publish(table,'verified-a');
  assert.equal((await fresh.publicMenu(readLink)).reason,'menu-unavailable');
  assert.equal((await fresh.guestSuggestions(table,ama)).reason,'guest-required');
  assert.deepEqual((await fresh.hostSuggestions(table,'verified-a')).suggestions,[]);
  assert.equal((await fresh.publicMenu(nextShare.readLink)).menu.slots.at(-1).dish,'Plantain cake');
});

test('unmounted protected HTTP contract separates confirmed host, read-only menu and guest claim', async t => {
  const {createProtectedTableHttp} = await import('../qualification/shared-table/protectedTableHttp.ts');
  const sql = connect(), holder = connect(), observer = connect();
  t.after(() => Promise.all([sql, holder, observer].map(s => s.end({timeout:2}))));
  const id = 'protected_http_table', hostSubject = '31111111-1111-4111-8111-111111111111';
  const outsiderSubject = '41111111-1111-4111-8111-111111111111', preview = 'https://vd-protected-fixture.vercel.app';
  const pin = {repository:'elorm-infra/va-dunu',ref:'integration/shared-table-rehearsal',commit:'d'.repeat(40)};
  const start = Date.UTC(2026,11,6,13), end = start + 60_000;
  const deploymentId = 'dpl_123456789abc', run = '200001-1';
  const admitted = () => ({
    enabled:true, approval:{...pin,origin:preview,start,end,deploymentId,run},
    deployment:{...pin,origin:preview,id:deploymentId,target:'preview',state:'READY',protected:true},
    run:{...pin,id:run,syntheticOnly:true},
  });
  let trusted = admitted(), now = start, verified = 0, calls = 0, revokeDuringRead = false;
  const readTrustedAdmission = async () => trusted;
  const identity = createProtectedHostVerifier({readTrustedAdmission,now:()=>now,verifyIdentity:async token => {
    verified++;
    return {subject:token === 'admitted.fixture.host' ? hostSubject : outsiderSubject};
  }});
  const repo = createDurableIdentityFixture(sql,identity,{publicationKey:randomBytes(32)});
  await sql`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu)
    VALUES (${id},${hostSubject},${sql.json(draft('Unreviewed'))})`;
  const leaseKey = currentRun => JSON.stringify([pin.commit,preview,deploymentId,currentRun,start,end]);
  await sql`INSERT INTO shared_table_fixture.write_admission VALUES
    (${id},${leaseKey(run)},true,clock_timestamp()+interval '10 minutes')`;
  const http = createProtectedTableHttp({readTrustedAdmission,now:()=>now,repository:{
    publish:async (...args) => { calls++; return repo.protectedPublish(id,...args); },
    read:async ref => {
      calls++;
      const result = await repo.publicMenu(ref);
      if (revokeDuringRead) trusted = {...admitted(),enabled:false};
      return result;
    },
    guestMenu:async (...args) => { calls++; return repo.protectedGuestMenu(id,...args); },
    redeem:async (...args) => { calls++; return repo.protectedRedeem(id,...args); },
    claim:async (...args) => { calls++; return repo.protectedClaim(id,...args); },
  }});
  const request = (path,body,{url=preview,origin=preview,token,cookie}={}) =>
    http(new Request(url+'/api/shared-table-rehearsal/'+path,{
      method:'POST', headers:{origin,'content-type':'application/json',
        ...(token ? {authorization:'Bearer '+token} : {}), ...(cookie ? {cookie} : {})},
      body:JSON.stringify(body),
    }));
  const [{pid}] = await sql`SELECT pg_backend_pid() AS pid`;
  const queued = async (op, payload, headers, change, lock) => {
    let response;
    await holder.begin(async tx => {
      if (lock) await lock(tx);
      else await tx`SELECT id FROM shared_table_fixture.tables WHERE id=${id} FOR UPDATE`;
      const [{pid: holderPid}] = await tx`SELECT pg_backend_pid() AS pid`;
      response = request(op,payload,headers);
      const until = performance.now()+3000;
      while (true) {
        const [{ blocked }] = await observer`SELECT ${holderPid}=ANY(pg_blocking_pids(${pid})) AS blocked`;
        if (blocked) break;
        assert.ok(performance.now()<until, 'operation did not wait on expected row lock');
        await new Promise(resolve => setTimeout(resolve,10));
      }
      await change();
    });
    const result = await response;
    assert.equal(result.status,404);
    assert.equal(result.headers.get('set-cookie'),null);
  };
  const extend = () => observer`UPDATE shared_table_fixture.write_admission
    SET enabled=true,expires_at=clock_timestamp()+interval '10 minutes' WHERE table_id=${id}`;
  const reviewed = {occasion:'Reviewed Sunday supper',serveAt:'18:00', slots:[...draft('ignored').slots,{id:'cake',dish:'Coconut cake',recipeRef:null,portions:6,bringBy:'18:00',revision:1,hostOwned:false}]};
  const publish = {intent:'publish-one',menu:reviewed};
  const host = {token:'admitted.fixture.host'};
  trusted.enabled=false;
  assert.equal((await request('publish',{...publish,approval:admitted()},host)).status,404);
  assert.deepEqual([calls,verified],[0,0]);
  trusted = admitted();
  assert.equal((await request('publish',publish,{...host,origin:'https://other.example'})).status,404);
  assert.deepEqual([calls,verified],[0,0]);
  assert.equal((await request('publish',publish,{token:'confirmed.fixture.outsider'})).status,403);
  await queued('publish',publish,host,() => observer`UPDATE shared_table_fixture.write_admission
    SET enabled=false WHERE table_id=${id}`);
  const [unpublished] = await observer`SELECT read_hash,menu,(SELECT count(*)::int
    FROM shared_table_fixture.publications WHERE table_id=${id}) AS receipts
    FROM shared_table_fixture.tables WHERE id=${id}`;
  assert.equal(unpublished.read_hash,null);
  assert.equal(unpublished.menu.occasion,'Unreviewed');
  assert.equal(unpublished.receipts,0);
  await extend();
  const first = await request('publish',publish,host);
  assert.equal(first.status,200);
  const {readLink} = await first.json();
  assert.deepEqual(await (await request('publish',publish,host)).json(),{ok:true,readLink});
  const menu = await request('menu',{readRef:readLink});
  assert.equal(menu.status,200);
  assert.equal(menu.headers.get('cache-control'),'no-store');
  assert.equal(menu.headers.get('set-cookie'),null);
  const publicMenu = (await menu.json()).menu;
  assert.equal(publicMenu.occasion,reviewed.occasion);
  assert.deepEqual(publicMenu.slots.map(slot=>slot.dish),['Party Jollof','Red Red','Coconut cake']);
  assert.deepEqual(Object.keys(publicMenu.slots[0]),['id','dish','portions','bringBy','coverage']);
  assert.equal((await request('join',{pass:readLink})).status,403);
  const claim = {intent:'guest-claim',slotId:'stew',revision:1};
  assert.equal((await request('claim',claim)).status,403);
  const {guestPass} = await repo.issuePass(id,host.token,'guest-1');
  const [unspent] = await observer`SELECT pass_hash,pass_until,session_hash
    FROM shared_table_fixture.members WHERE table_id=${id} AND member_key='guest-1'`;
  // This lock is acquired by redeem only *after* its first lease check.
  // Let the database clock reach the deadline while redeem waits on the write.
  await observer`UPDATE shared_table_fixture.write_admission
    SET expires_at=clock_timestamp()+interval '1500 milliseconds' WHERE table_id=${id}`;
  await queued('join',{pass:guestPass},{},() => observer`SELECT pg_sleep_until(expires_at)
    FROM shared_table_fixture.write_admission WHERE table_id=${id}`,
    tx => tx`SELECT member_key FROM shared_table_fixture.members
      WHERE table_id=${id} AND member_key='guest-1' FOR UPDATE`);
  assert.deepEqual(await observer`SELECT pass_hash,pass_until,session_hash
    FROM shared_table_fixture.members WHERE table_id=${id} AND member_key='guest-1'`.then(rows=>rows[0]),unspent);
  await extend();
  const exchanged = await request('join',{pass:guestPass});
  assert.equal(exchanged.status,200);
  assert.deepEqual(await exchanged.json(),{ok:true});
  const cookie = exchanged.headers.get('set-cookie');
  assert.match(cookie,/^__Host-vd-table-rehearsal=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
  const guest = {cookie:cookie.split(';')[0]};
  assert.equal((await request('join',{pass:guestPass})).status,403);
  assert.equal((await request('claim',claim,{cookie:guest.cookie+'; '+guest.cookie})).status,403);
  assert.equal((await request('guest-menu',{readRef:readLink})).status,403);
  assert.equal((await request('guest-menu',{readRef:'r'.repeat(43)},guest)).status,403);
  const {menu:guestMenu} = await (await request('guest-menu',{readRef:readLink},guest)).json();
  assert.deepEqual(guestMenu.slots[1],{id:'stew',dish:'Red Red',portions:6,bringBy:'17:50',coverage:'open',revision:1,mine:false});

  assert.equal((await request('claim',{...claim,intent:'wrong-revision',revision:2},guest)).status,409);
  await queued('claim',claim,guest,() => observer`UPDATE shared_table_fixture.write_admission
    SET admission_key=${leaseKey('200002-1')} WHERE table_id=${id}`);
  const [{ menu:unclaimed,receipts }] = await observer`SELECT menu,(SELECT count(*)::int
    FROM shared_table_fixture.receipts WHERE table_id=${id} AND intent=${claim.intent}) AS receipts
    FROM shared_table_fixture.tables WHERE id=${id}`;
  assert.deepEqual(unclaimed.contributions,[]);
  assert.equal(receipts,0);
  trusted={...admitted(),approval:{...admitted().approval,run:'200002-1'},run:{...admitted().run,id:'200002-1'}};
  assert.equal((await request('claim',claim,guest)).status,200);
  assert.equal((await request('claim',claim,guest)).status,200);
  const {guestPass: secondPass} = await repo.issuePass(id,host.token,'guest-2');
  const rival = await request('join',{pass:secondPass});
  const rivalCookie = rival.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('claim',claim,{cookie:rivalCookie})).status,409);
  const {menu: covered} = await (await request('menu',{readRef:readLink})).json();
  assert.deepEqual(covered.slots.map(slot=>[slot.dish,slot.coverage]),[['Party Jollof','host'],['Red Red','covered'],['Coconut cake','open']]);
  const {menu:rivalMenu} = await (await request('guest-menu',{readRef:readLink},{cookie:rivalCookie})).json();
  assert.equal(rivalMenu.slots[1].mine,false);
  await repo.revokeGuest(id,host.token,'guest-2');
  assert.equal((await request('guest-menu',{readRef:readLink},{cookie:rivalCookie})).status,403);

  if (process.env.VA_DUNU_RECIPIENT_BROWSER === '1') {
    const {chromium} = await import(process.env.VA_DUNU_PLAYWRIGHT+'/index.mjs');
    const {createRecipientNodeAdapter} = await import('../qualification/shared-table/recipient-node-adapter.mjs');
    const [key,cert] = await Promise.all([readFile(process.env.VA_DUNU_TLS_TEST_KEY),readFile(process.env.VA_DUNU_TLS_TEST_CERT)]);
    const server = createTlsServer({key,cert},createRecipientNodeAdapter({
      readTrustedAdmission,now:()=>now,handleProtectedTableHttp:http,
    }));
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const port = server.address().port;
    const hostName = new URL(preview).host;
    const probe = (host,path,header={}) => new Promise((resolve,reject)=>{
      tlsGet({hostname:'127.0.0.1',port,path,rejectUnauthorized:false,
        headers:{host,...header}},r=>{r.resume();resolve(r);}).once('error',reject);
    });
    let browser;
    try {
      assert.equal((await probe('other.example','/recipient',{'x-forwarded-host':hostName})).statusCode,404);
      assert.equal((await probe(hostName,'/recipient?debug=1')).statusCode,404);
      assert.equal((await probe(hostName,'/api/shared-table-rehearsal/menu')).statusCode,404);
      const good = await probe(hostName,'/recipient');
      assert.equal(good.statusCode,200);
      assert.equal(good.headers['cache-control'],'no-store');
      assert.match(good.headers['content-security-policy'],/frame-ancestors 'none'/);
      trusted={...trusted,enabled:false};
      assert.equal((await probe(hostName,'/recipient')).statusCode,404);
      trusted={...trusted,enabled:true};
      browser = await chromium.launch({...(process.env.VA_DUNU_CHROMIUM
        ? {executablePath:process.env.VA_DUNU_CHROMIUM} : {channel:'chrome'}),
        headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
      const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
      // Browser traffic for this synthetic origin is relayed only to the
      // actual loopback TLS server; no DNS or external browser request.
      await page.route('**/*',async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== preview) return route.abort();
        const headers = await request.allHeaders();
        const response = await new Promise((resolve,reject)=>{
          const out = tlsRequest({hostname:'127.0.0.1',port,path:url.pathname+url.search,
            rejectUnauthorized:false,method:request.method(),headers:{...headers,host:hostName}},r=>{
            const chunks=[];
            r.on('data',chunk=>chunks.push(chunk));
            r.on('error',reject);
            r.on('end',()=>resolve({status:r.statusCode,headers:Object.fromEntries(
              Object.entries(r.headers).map(([name,value])=>[name,Array.isArray(value)?value.join('\n'):value])),
              body:Buffer.concat(chunks)}));
          });
          out.on('error',reject);
          out.end(request.postDataBuffer());
        });
        return route.fulfill(response);
      });
      await page.goto(preview+'/recipient#'+readLink);
      await page.getByRole('heading',{name:reviewed.occasion}).waitFor();
      assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('main')).maxWidth),'576px');
      assert.equal(await page.getByRole('button',{name:'I’ll bring Coconut cake'}).count(),0);
      const {guestPass:browserPass} = await repo.issuePass(id,host.token,'guest-browser');
      await page.getByLabel('Guest pass').fill(browserPass);
      await page.getByRole('button',{name:'Use guest pass'}).click();
      await page.getByRole('button',{name:'I’ll bring Coconut cake'}).click();
      await page.getByText('Confirm Coconut cake for 6 portions by 18:00.').waitFor();
      await observer`UPDATE shared_table_fixture.tables SET menu=jsonb_set(jsonb_set(menu,
        '{slots,2,portions}','8'),'{slots,2,revision}','2') WHERE id=${id}`;
      await page.getByRole('button',{name:'Confirm contribution'}).click();
      await page.getByRole('status').filter({hasText:'Review the current terms'}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Confirm contribution'}).count(),0);
      const [{menu:afterStale}] = await observer`SELECT menu FROM shared_table_fixture.tables WHERE id=${id}`;
      assert.equal(afterStale.contributions.some(c=>c.slotId==='cake'),false);
      await page.getByRole('button',{name:'I’ll bring Coconut cake'}).click();
      await page.getByText('Confirm Coconut cake for 8 portions by 18:00.').waitFor();
      await page.getByRole('button',{name:'Confirm contribution'}).click();
      await page.getByText('You’re bringing this',{exact:true}).waitFor();
      await page.reload();
      await page.getByText('You’re bringing this',{exact:true}).waitFor();
      const [cookie] = await page.context().cookies(preview);
      assert.deepEqual([cookie.name,cookie.secure,cookie.httpOnly,cookie.sameSite],
        ['__Host-vd-table-rehearsal',true,true,'Strict']);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
      const {menu:finalPublic} = await (await request('menu',{readRef:readLink})).json();
      assert.deepEqual(finalPublic.slots[2],{id:'cake',dish:'Coconut cake',portions:8,bringBy:'18:00',coverage:'covered'});
      t.diagnostic('Recipient browser verified over loopback HTTPS against disposable Postgres.');
    } finally {
      await browser?.close();
      await new Promise(resolve=>server.close(resolve));
    }
  }
  revokeDuringRead = true;
  assert.equal((await request('menu',{readRef:readLink})).status,404);
  const before = calls;
  trusted=admitted();
  now=end;
  assert.equal((await request('claim',claim,guest)).status,404);
  assert.equal(calls,before);
});
