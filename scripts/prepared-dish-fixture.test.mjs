import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(() => vite.close());
const { applyGuestCommand, createSharedTable, editDish, guestMenu, plannedCooking }
  = await vite.ssrLoadModule('/packages/core/src/gathering/sharedTable.ts');
const { bindPreparedRequest, confirmPreparedDish, preparedDishView, progressPreparedDish }
  = await vite.ssrLoadModule('/qualification/shared-table/preparedDishFixture.ts');
const { createHostingRequest, transitionHostingRequest } = await vite.ssrLoadModule('/packages/core/src/hosting/request.ts');

const scope = { tableId:'fixture-supper', slotId:'fixture-kelewele', member:'fixture-guest', preparedRequestId:'fixture-prepared-1' };
const host = { role:'host', subject:'fixture-host' };
const cook = { role:'cook', subject:'fixture-cook' };
const hostRequestActor = { role:'host', id:host.subject };
const business = 'fixture-business';
const cookRequestActor = { role:'cook', id:business };
const now = 1_000;
const requestId = 'fixture-offer-1';
const claim = { kind:'claim', slotId:scope.slotId, revision:1, method:'request-prepared' };
function menu() {
  return createSharedTable('Sunday supper', [
    { id:'fixture-jollof', dish:'Party Jollof', recipeRef:'VD-009', portions:12, bringBy:'18:30', hostOwned:true },
    { id:scope.slotId, dish:'Kelewele', recipeRef:'VD-029', portions:6, bringBy:'18:10', hostOwned:false },
  ]);
}
const pendingMenu = () => applyGuestCommand(menu(), scope.member, claim).table;
function request() {
  return createHostingRequest({ id:requestId, hostId:host.subject, cookId:business, city:'Fixture City',
    guests:12, eventDate:'2027-01-10', service:'dropoff' }, hostRequestActor);
}
function quote() {
  let r = transitionHostingRequest(request(), hostRequestActor, {type:'submit'}, 0, now);
  r = transitionHostingRequest(r, cookRequestActor, {type:'quote',quote:{
    subtotalCents:3500, feesCents:0, taxCents:0, currency:'USD', inclusions:'Synthetic Kelewele · six portions',
    cancellationTerms:'Synthetic fixture, no payment or order', expiresAt:now+100,
  }}, 1, now);
  return r;
}
const accept = r => transitionHostingRequest(r, hostRequestActor, {type:'accept',quoteRevision:1}, 2, now);
const setup = () => {
  const table = pendingMenu();
  return { table, offer:{requestId,quoteRevision:1,binding:bindPreparedRequest(table, scope)} };
};

test('a vote or cook claim is not a prepared dish; a wanted dish is not an accepted quote', () => {
  const voted = applyGuestCommand(menu(), scope.member, {kind:'vote',slotId:scope.slotId,revision:1,vote:'up'}).table;
  assert.throws(() => bindPreparedRequest(voted, scope), {code:'STALE'});
  assert.throws(() => bindPreparedRequest(applyGuestCommand(menu(),scope.member,{...claim,method:'cook'}).table,scope), {code:'STALE'});
  const {table,offer} = setup();
  assert.equal(guestMenu(table, scope.member).slots[1].coverage, 'cook-not-confirmed');
  assert.deepEqual(plannedCooking(table,{guestId:scope.member}), []);
  assert.deepEqual(plannedCooking(table,{host:true}).map(d=>d.dish), ['Party Jollof']);
  assert.throws(() => confirmPreparedDish(offer,table,scope,quote(),host,'fixture-confirm',now), {code:'TRANSITION'});
  assert.throws(() => confirmPreparedDish(offer,table,scope,accept(quote()),cook,'fixture-confirm',now), {code:'FORBIDDEN'});
  assert.throws(() => confirmPreparedDish({...offer, quoteRevision:2},table,scope,accept(quote()),host,'fixture-confirm',now), {code:'STALE'});
});

test('quantity changes, replacement and release/re-request cannot resurrect an earlier approval', () => {
  const {table,offer} = setup(), accepted = accept(quote());
  const next = editDish(table, scope.slotId, {...table.slots[1], portions:8});
  assert.throws(() => confirmPreparedDish(offer,next,scope,accepted,host,'fixture-confirm',now), {code:'STALE'});
  const reconfirmed = applyGuestCommand(next,scope.member,{kind:'reconfirm',slotId:scope.slotId,revision:2}).table;
  assert.throws(() => confirmPreparedDish(offer,reconfirmed,scope,accepted,host,'fixture-confirm',now), {code:'STALE'});
  const released = applyGuestCommand(table,scope.member,{kind:'release',slotId:scope.slotId}).table;
  const rerequested = applyGuestCommand(released,scope.member,claim).table;
  const nextScope = {...scope,preparedRequestId:'fixture-prepared-2'};
  assert.throws(() => confirmPreparedDish(offer,rerequested,nextScope,accepted,host,'fixture-confirm',now), {code:'STALE'});
});

test('direct dropoff requires the assigned cook, a label, named receiver and independent receipt', () => {
  const {table,offer} = setup();
  let state = confirmPreparedDish(offer,table,scope,accept(quote()),host,'fixture-confirm',now);
  assert.equal(preparedDishView(state).status,'schedule_confirmed');
  state = progressPreparedDish(state,table,scope,cook,business,{type:'prepare',evidence:'fixture-prep'},0,now+1);
  const handoff = {type:'offer-handoff',evidence:'fixture-handoff',packageLabel:{id:'fixture-label-kelewele',preparedRequestId:scope.preparedRequestId},verifiedPresentReceiver:host.subject};
  assert.throws(() => progressPreparedDish(state,table,scope,cook,'fixture-other-business',handoff,1,now+2), {code:'FORBIDDEN'});
  assert.throws(() => progressPreparedDish(state,table,scope,cook,business,{...handoff,packageLabel:null},1,now+2), {code:'INVALID'});
  assert.throws(() => progressPreparedDish(state,table,scope,cook,business,{...handoff,packageLabel:{...handoff.packageLabel,preparedRequestId:'fixture-prepared-elsewhere'}},1,now+2), {code:'STALE'});
  assert.throws(() => progressPreparedDish(state,table,scope,cook,business,{...handoff,verifiedPresentReceiver:null},1,now+2), {code:'TRANSITION'});
  assert.equal(preparedDishView(state).custody,'cook');
  assert.equal(preparedDishView(state).status,'in_preparation');
  state = progressPreparedDish(state,table,scope,cook,business,handoff,1,now+3);
  assert.equal(preparedDishView(state).status,'handed_off');
  const receipt = {type:'confirm-received',evidence:'fixture-receipt',handoffEvidence:handoff.evidence};
  assert.throws(() => progressPreparedDish(state,table,scope, {role:'host',subject:'fixture-other'},null,receipt,2,now+4), {code:'FORBIDDEN'});
  assert.throws(() => progressPreparedDish(state,table,scope,host,null,{...receipt,handoffEvidence:'fixture-different'},2,now+4), {code:'STALE'});
  assert.throws(() => progressPreparedDish(state,table,scope,host,null,receipt,1,now+4), {code:'STALE'});
  // A later menu change cannot rewrite a package already handed off.
  const edited = editDish(table,scope.slotId,{...table.slots[1],portions:8});
  const received = progressPreparedDish(state,edited,scope,host,null,receipt,2,now+5);
  assert.equal(guestMenu(edited,scope.member).slots[1].coverage, 'needs-reconfirmation');
  assert.deepEqual(preparedDishView(received),{dish:'Kelewele',portions:6,bringBy:'18:10',revision:3,status:'received',custody:'receiver'});
  assert.doesNotMatch(JSON.stringify(preparedDishView(received)),/fixture-|payment|address|subject/);
});
