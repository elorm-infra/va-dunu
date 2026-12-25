import assert from 'node:assert/strict';
import test from 'node:test';
import { changeMenuSuggestion, guestMenuSuggestions } from '../packages/core/src/gathering/menuSuggestions.ts';
import { applyGuestCommand, createSharedTable, editDish, guestMenu, plannedCooking } from '../packages/core/src/gathering/sharedTable.ts';

const host = {role:'host'}, ama = {role:'guest',member:'ama'}, kojo = {role:'guest',member:'kojo'};
const serve = {portions:8,bringBy:'17:55'};
const state = () => ({suggestions:[],table:createSharedTable('Sunday supper',[
  {id:'main',dish:'Party Jollof',recipeRef:'VD-009',portions:12,bringBy:'18:00',hostOwned:true},
  {id:'side',dish:'Kelewele',recipeRef:'VD-029',portions:8,bringBy:'17:55',hostOwned:false},
])});
const proposal = {kind:'suggest',id:'cake',dish:'Plantain cake',note:'My auntie’s recipe', offerToBring:true, proposedTerms:serve};
const review = {kind:'review',id:'cake',revision:1,destination:{kind:'add'},terms:serve};
const apply = (data,who,command) => {
  const result = changeMenuSuggestion(data,who,command);
  assert.equal(result.ok,true,result.reason);
  return result.state;
};

test('a private idea never adds a dish; an unchanged accepted offer adds and covers exactly one', () => {
  const original = state();
  const newIdea = apply(original,ama,proposal);
  assert.equal(newIdea.table,original.table);
  assert.equal(guestMenu(newIdea.table,'').slots.length,2);
  assert.deepEqual(guestMenuSuggestions(newIdea,kojo),[]);
  assert.deepEqual(guestMenuSuggestions(newIdea,''),[]);
  const visible = guestMenuSuggestions(newIdea,'ama')[0];
  assert.equal(visible.note,proposal.note);
  assert.equal(Object.hasOwn(visible,'member'),false);
  const accepted = apply(newIdea,host,review);
  const dish = guestMenu(accepted.table,'').slots.at(-1);
  assert.deepEqual([dish.dish,dish.coverage,dish.portions,dish.bringBy],['Plantain cake','covered',8,'17:55']);
  assert.doesNotMatch(JSON.stringify(guestMenu(accepted.table,'')),/My auntie|ama/);
  assert.equal(plannedCooking(accepted.table,{guestId:'ama'}).length,1);
  assert.equal(plannedCooking(accepted.table,{guestId:'kojo'}).length,0);
  assert.equal(changeMenuSuggestion(accepted,host,review).reason,'changed');
  assert.equal(changeMenuSuggestion(newIdea,kojo,review).reason,'unavailable');
});

test('suggestion without an offer can be added but stays open; decline and withdrawal do not touch the menu', () => {
  const initial = state();
  const idea = apply(initial,ama,{...proposal,offerToBring:false,proposedTerms:undefined});
  const added = apply(idea,host,review);
  assert.equal(guestMenu(added.table,'').slots.at(-1).coverage,'open');
  assert.equal(added.table.contributions.length,0);
  assert.equal(apply(idea,host,{kind:'decline',id:'cake',revision:1}).table,initial.table);
  assert.equal(apply(idea,ama,{kind:'withdraw',id:'cake',revision:1}).table,initial.table);
  assert.equal(changeMenuSuggestion(idea,kojo,{kind:'withdraw',id:'cake',revision:1}).reason,'unavailable');
});

test('revised offer remains off the menu until the proposing guest confirms the current exact terms', () => {
  const initial = state();
  const suggested = apply(initial,ama,proposal);
  const counter = apply(suggested,host,{...review,terms:{portions:10,bringBy:'17:50'}});
  assert.equal(counter.table,initial.table);
  const revised = apply(counter,host,{...review,revision:2,terms:{portions:11,bringBy:'17:45'}});
  const confirm = {kind:'confirm',id:'cake',revision:3};
  assert.equal(changeMenuSuggestion(revised,kojo,confirm).reason,'unavailable');
  assert.equal(changeMenuSuggestion(revised,ama,{...confirm,revision:2}).reason,'changed');
  assert.deepEqual(guestMenuSuggestions(revised,'ama')[0].reviewedTerms,{portions:11,bringBy:'17:45'});
  const confirmed = apply(revised,ama,confirm);
  const dish = guestMenu(confirmed.table,'').slots.at(-1);
  assert.deepEqual([dish.coverage,dish.portions,dish.bringBy],['covered',11,'17:45']);
});

test('a replacement cannot touch signature or claimed dishes, even if the slot changes during guest review', () => {
  const suggested = apply(state(),ama,proposal);
  const replace = {...review,destination:{kind:'replace',slotId:'side',revision:1}};
  const signature = changeMenuSuggestion(suggested,host,{...replace,destination:{...replace.destination,slotId:'main'}});
  assert.equal(signature.reason,'dish-unavailable');
  const counter = apply(suggested,host,{...replace,terms:{portions:10,bringBy:'17:50'}});
  const newClaim = applyGuestCommand(counter.table,'kojo',{kind:'claim',slotId:'side',revision:1,method:'request-prepared'});
  assert.equal(newClaim.ok,true);
  const claimed = {...counter,table:newClaim.table};
  const result = changeMenuSuggestion(claimed,ama,{kind:'confirm',id:'cake',revision:2});
  assert.equal(result.reason,'dish-unavailable');
  assert.equal(result.state,claimed);
  const changed = {...counter,table:editDish(counter.table,'side',{...counter.table.slots[1],portions:9})};
  assert.equal(changeMenuSuggestion(changed,ama,{kind:'confirm',id:'cake',revision:2}).reason,'dish-unavailable');
  const accepted = apply(suggested,host,replace);
  assert.equal(accepted.table.slots[0],suggested.table.slots[0]);
  assert.equal(accepted.table.slots.length,2);
  assert.equal(accepted.table.slots[1].dish,'Plantain cake');
  assert.equal(accepted.table.slots[1].revision,2);
});

test('duplicate or invalid suggestions do not create public dishes or another pending offer', () => {
  const data = state();
  assert.equal(changeMenuSuggestion(data,ama,{...proposal,dish:'  PARTY  Jollof '}).reason,'dish-unavailable');
  assert.equal(changeMenuSuggestion(data,ama,{...proposal,dish:' \u0007Cake'}).reason,'invalid');
  assert.equal(changeMenuSuggestion(data,host,proposal).reason,'unavailable');
  const offered = apply(data,ama,proposal);
  assert.equal(changeMenuSuggestion(offered,ama,{...proposal,id:'duplicate',dish:'Plantain  Cake'}).reason,'dish-unavailable');
  const offerWithoutTerms = apply(data,ama,{...proposal,proposedTerms:undefined});
  const pending = apply(offerWithoutTerms,host,review);
  assert.equal(pending.table,data.table);
  assert.equal(guestMenuSuggestions(pending,'ama')[0].status,'awaiting-guest');
});

test('the reducer stores a single private paragraph without discarding text', () => {
  const note = 'Family notebook\n Bringing it warm ';
  const added = apply(state(),ama,{...proposal,note});
  assert.equal(guestMenuSuggestions(added,ama.member)[0].note,'Family notebook Bringing it warm');
  assert.equal(changeMenuSuggestion(state(),ama,{...proposal,note:'\tRejected'}).reason,'invalid');
});

test('dish and note validation rejects ASCII control boundaries but preserves space and C1 characters', () => {
  const data = state();
  for (const ch of ['\u0000', '\u001f', '\u007f']) {
    assert.equal(changeMenuSuggestion(data, ama, { ...proposal, dish: `Cake${ch}slice` }).reason, 'invalid');
    assert.equal(changeMenuSuggestion(data, ama, { ...proposal, note: `Warm${ch}note` }).reason, 'invalid');
  }
  const allowedDish = 'Cake\u0020\u0080\u009fslice';
  const allowedNote = 'Warm\u0020\u0080\u009fnote';
  const accepted = apply(data, ama, { ...proposal, dish: allowedDish, note: allowedNote });
  const visible = guestMenuSuggestions(accepted, ama.member)[0];
  assert.equal(visible.dish, allowedDish);
  assert.equal(visible.note, allowedNote);
});
