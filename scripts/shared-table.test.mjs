import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyGuestCommand, createSharedTable, editDish, guestMenu, plannedCooking } from '../packages/core/src/gathering/sharedTable.ts';
import { addFamilyDish, applyCourseRecipeSwap, applyLighterMenuOption, applyTableDirection, assignOpenDishToHost, courseRecipeChoices, lighterMenuOptions, oneOvenHandoff } from '../packages/core/src/gathering/composeMenu.ts';
import { menuTimingNotes } from '../packages/core/src/gathering/tableTiming.ts';
import { parseReviewedMenu, reviewedMenu } from '../packages/core/src/gathering/reviewedMenu.ts';
const fixture = () => createSharedTable('Sunday supper', [
  { id: 'rice', dish: 'Party Jollof', recipeRef: 'VD-009', portions: 12, bringBy: '18:00', hostOwned: true },
  { id: 'stew', dish: 'Red Red', recipeRef: 'VD-012', portions: 12, bringBy: '17:45', hostOwned: false },
  { id: 'side', dish: 'Kelewele', recipeRef: 'VD-029', portions: 12, bringBy: '17:45', hostOwned: false },
]);
const vote = { kind: 'vote', slotId: 'stew', revision: 1, vote: 'up' };
const claim = { kind: 'claim', slotId: 'stew', revision: 1, method: 'cook' };
const dispatch = (table, person, cmd) => {
  const r = applyGuestCommand(table, person, cmd);
  assert.equal(r.ok, true, r.reason);
  return r.table;
};
const view = (table, k = 1, person = 'kojo') => guestMenu(table, person).slots[k];
test('a vote is editable and never claims a dish', () => {
  const table = dispatch(fixture(), 'ama', vote);
  assert.equal(view(table).up, 1);
  assert.equal(view(table).coverage, 'open');
  assert.equal(view(dispatch(table, 'ama', { ...vote, vote: null })).up, 0);
});
test('an exclusive slot rejects a second claim and another guest’s release', () => {
  const table = dispatch(fixture(), 'ama', claim);
  for (const [command, reason] of [[claim, 'already-claimed'],
    [{ kind: 'release', slotId: 'stew' }, 'not-your-claim']]) {
    const r = applyGuestCommand(table, 'kojo', command);
    assert.deepEqual(r, { ok: false, reason, table });
  }
  const released = dispatch(table, 'ama', { kind: 'release', slotId: 'stew' });
  assert.equal(view(released).coverage, 'open');
  assert.equal(view(dispatch(released, 'kojo', claim)).mine, true);
});
test('the signature dish rejects guest claims', () => {
  assert.equal(applyGuestCommand(fixture(), 'ama', { ...claim, slotId: 'rice' }).reason, 'dish-unavailable');
});
test('a prepared request is not covered and never enters cook prep', () => {
  let table = dispatch(fixture(), 'ama', claim);
  table = dispatch(table, 'kojo', { ...claim, slotId: 'side', method: 'request-prepared' });
  assert.equal(view(table, 2).coverage, 'cook-not-confirmed');
  assert.deepEqual(plannedCooking(table, { guestId: 'kojo' }), []);
  assert.deepEqual(plannedCooking(table, { guestId: 'ama' }).map(s => s.id), ['stew']);
  assert.deepEqual(plannedCooking(table, { host: true }).map(s => s.id), ['rice']);
});
test('portion and deadline edits invalidate only that commitment until reconfirmed', () => {
  let table = dispatch(fixture(), 'ama', claim);
  table = dispatch(table, 'kojo', { ...claim, slotId: 'side' });
  const changed = editDish(table, 'stew', { ...table.slots[1], portions: 16, bringBy: '17:30' });
  assert.equal(view(changed).coverage, 'needs-reconfirmation');
  assert.equal(view(changed, 2).coverage, 'covered');
  assert.deepEqual(plannedCooking(changed, { guestId: 'ama' }), []);
  assert.equal(applyGuestCommand(changed, 'ama', vote).reason, 'changed');
  const confirmed = dispatch(changed, 'ama', { kind: 'reconfirm', slotId: 'stew', revision: 2 });
  assert.equal(plannedCooking(confirmed, { guestId: 'ama' })[0].portions, 16);
});
test('changing the dish clears its old vote and claim', () => {
  let table = dispatch(fixture(), 'ama', vote);
  table = dispatch(table, 'ama', claim);
  const changed = editDish(table, 'stew', { ...table.slots[1], dish: 'Family stew', recipeRef: null });
  assert.equal(view(changed).up, 0);
  assert.equal(view(changed).coverage, 'open');
});
test('guest-facing data never includes another guest’s identity', () => {
  const table = dispatch(fixture(), 'sensitive-identity', claim);
  assert.equal(JSON.stringify(guestMenu(table, 'kojo')).includes('sensitive-identity'), false);
  assert.equal(view(table).coverage, 'covered');
  assert.equal(view(table).mine, false);
});
test('invalid dish inputs cannot become actionable slots', () => {
  const table = fixture();
  assert.throws(() => editDish(table, 'rice', { ...table.slots[0], portions: 0 }), RangeError);
  assert.throws(() => editDish(table, 'rice', { ...table.slots[0], bringBy: '25:99' }), RangeError);
  assert.throws(() => createSharedTable('Dinner', [table.slots[0], table.slots[0]]), RangeError);
});

test('a menu direction preserves a host anchor, family dishes, portions and a pending guest claim', () => {
  let table = addFamilyDish(fixture(), 'Family cake', 10, '17:55');
  table = dispatch(table, 'ama', { ...claim, method: 'request-prepared' });
  const next = applyTableDirection(table, 'comfort');
  assert.deepEqual(next.keptCommitments, ['Red Red']);
  assert.deepEqual(next.table.slots.map(s => [s.dish, s.portions]), [
    ['Party Jollof', 12], ['Red Red', 12], ['Cucumber & lime', 12], ['Family cake', 10],
  ]);
  assert.equal(next.table.slots[0], table.slots[0]);
  assert.equal(next.table.contributions[0], table.contributions[0]);
  assert.equal(next.table.slots.at(-1).bringBy, '17:55');
});

test('authored oven cue only applies to a host-owned pair and resets after material edits', () => {
  const table = fixture();
  assert.equal(oneOvenHandoff(table), null);
  const hostPair = assignOpenDishToHost(table, 'side');
  assert.ok(oneOvenHandoff(hostPair));
  const changed = editDish(hostPair, 'rice', { ...hostPair.slots[0], portions: 16 });
  assert.notEqual(oneOvenHandoff(changed), oneOvenHandoff(hostPair));
  const held = dispatch(table, 'ama', { ...claim, slotId: 'side' });
  assert.equal(assignOpenDishToHost(held, 'side'), held);
});


test('reviewed menu keeps family dish and slot revisions without publishing local actors', () => {
  let table = addFamilyDish(fixture(), 'Coconut cake', 9, '18:10');
  table = dispatch(table, 'ama', vote);
  table = dispatch(table, 'kojo', claim);
  table = editDish(table, 'stew', { ...table.slots[1], portions: 8 });
  const snapshot = reviewedMenu(table, '18:30');
  assert.deepEqual(parseReviewedMenu(snapshot), snapshot);
  assert.equal(snapshot.slots[1].revision, 2);
  assert.equal(snapshot.slots[1].portions, 8);
  assert.equal(snapshot.slots.at(-1).recipeRef, null);
  assert.equal(snapshot.slots.at(-1).hostOwned, true);
  assert.equal(Object.hasOwn(snapshot, 'votes'), false);
  assert.equal(Object.hasOwn(snapshot, 'contributions'), false);
  assert.equal(parseReviewedMenu({ ...snapshot, slots:[snapshot.slots[0], snapshot.slots[0]] }), null);
  assert.equal(parseReviewedMenu({ ...snapshot, serveAt: '18:90' }), null);
});

test('a lighter-menu review swaps only the selected open dish and preserves quantities and deadlines', () => {
  const table = addFamilyDish(fixture(), 'Family cake', 10, '17:55');
  const [side, stew] = lighterMenuOptions(table);
  assert.deepEqual([side.to.dish, stew.to.dish], ['Cucumber & lime', 'Goat Light Soup']);
  const updated = applyLighterMenuOption(table, side);
  assert.deepEqual(updated.slots.map(s => s.dish), ['Party Jollof', 'Red Red', 'Cucumber & lime', 'Family cake']);
  assert.equal(updated.slots[2].portions, table.slots[2].portions);
  assert.equal(updated.slots[2].bringBy, table.slots[2].bringBy);
  assert.equal(updated.slots[1], table.slots[1]);
  assert.equal(updated.slots[3], table.slots[3]);
  assert.equal(applyLighterMenuOption(updated, side), updated);
});

test('lighter advice does not reuse stale reviews or replace any host, current or pending guest assignment', () => {
  const table = fixture();
  const [side, stew] = lighterMenuOptions(table);
  const revised = editDish(table, 'side', { ...table.slots[2], portions: 8 });
  assert.equal(applyLighterMenuOption(revised, side), revised);
  const hostSide = assignOpenDishToHost(table, 'side');
  assert.deepEqual(lighterMenuOptions(hostSide).map(row => row.id), ['brothy-course']);
  assert.equal(applyLighterMenuOption(hostSide, side), hostSide);
  assert.equal(applyTableDirection(hostSide, 'cool').table, hostSide);
  for (const method of ['cook', 'request-prepared']) {
    const guestStew = dispatch(hostSide, 'ama', { ...claim, method });
    assert.deepEqual(lighterMenuOptions(guestStew), []);
    assert.equal(applyLighterMenuOption(guestStew, stew), guestStew);
    const stale = editDish(guestStew, 'stew', { ...guestStew.slots[1], portions: 8 });
    assert.deepEqual(lighterMenuOptions(stale), []);
  }
});

test('reviewed catalog swap changes only an open course, preserving portions and deadline', () => {
  const initial = dispatch(fixture(),'ama',{ ...vote,slotId:'side' });
  const before = initial.slots.find(slot => slot.id === 'side');
  const catalog = { 'VD-017':{title:'Ampesi'}, 'VD-009':{title:'Party Jollof'} };
  const choice = courseRecipeChoices(initial,'side',catalog).find(row => row.recipeId === 'VD-017');
  assert.ok(choice);
  assert.equal(courseRecipeChoices(initial,'rice',catalog).length,0);
  const review = {slotId:'side',recipeId:choice.recipeId,revision:choice.revision};
  const changed = applyCourseRecipeSwap(initial,review,catalog);
  const after = changed.slots.find(slot => slot.id === 'side');
  assert.deepEqual(after,{...before,recipeRef:'VD-017',dish:choice.title,revision:before.revision + 1});
  assert.equal(changed.slots[0],initial.slots[0]);
  assert.equal(changed.slots[1],initial.slots[1]);
  assert.equal(changed.votes.length,0);
  for (const table of [changed,editDish(initial,'side',{...before,portions:8}),
    dispatch(initial,'ama',{...claim,slotId:'side'}),
    dispatch(initial,'ama',{...claim,slotId:'side',method:'request-prepared'}),
    assignOpenDishToHost(initial,'side'),
    addFamilyDish(initial,choice.title,8,'17:35'),
  ]) assert.equal(applyCourseRecipeSwap(table,review,catalog),table);
  assert.equal(applyCourseRecipeSwap(initial,{...review,recipeId:'VD-009'},catalog),initial);
});

test('share preflight distinguishes dates from estimates and never repurposes a guest commitment', () => {
  const original = fixture();
  const red = original.slots[1];
  const late = editDish(original,'stew',{ ...red,bringBy:'18:05' });
  const held = dispatch(late,'ama',{...claim,revision:2,method:'request-prepared'});
  const samples = [
    {slotKey:'rice:1',startBeforeServe:1080}, // exactly midnight, still the serving day
    {slotKey:'rice:0',startBeforeServe:1500}, // stale prior revision
    {slotKey:'stew:2',startBeforeServe:1500}, // not the host's cooking plan
  ];
  const before = structuredClone(held);
  assert.deepEqual(menuTimingNotes(held,'18:00',samples),{
    afterServe:[{id:'stew',dish:'Red Red',bringBy:'18:05',canEditDirectly:false}],startBeforeDay:[],
  });
  assert.deepEqual(menuTimingNotes(held,'18:00',[...samples,{slotKey:'rice:1',startBeforeServe:1081}]).startBeforeDay,
    [{id:'rice',dish:'Party Jollof'}]);
  assert.deepEqual(menuTimingNotes(late,'18:00',[]).afterServe,
    [{id:'stew',dish:'Red Red',bringBy:'18:05',canEditDirectly:true}]);
  assert.deepEqual(menuTimingNotes(held,'25:00',samples),{afterServe:[],startBeforeDay:[]});
  assert.deepEqual(held,before);
});
