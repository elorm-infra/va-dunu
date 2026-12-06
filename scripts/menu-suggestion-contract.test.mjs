import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGuestSuggestion, parseHostSuggestion, privateSuggestions, publicSuggestionMenu } from '../qualification/shared-table/menuSuggestionContract.ts';
import { changeMenuSuggestion } from '../packages/core/src/gathering/menuSuggestions.ts';
import { createSharedTable } from '../packages/core/src/gathering/sharedTable.ts';

const terms = {portions:6,bringBy:'17:50'};
const offer = {kind:'suggest',dish:' Plantain cake ',note:'Family notebook',offerToBring:true,proposedTerms:terms};
const review = {kind:'review',id:'issued-id',revision:1,destination:{kind:'add'},terms:{...terms,portions:8}};
const first = {role:'guest',member:'guest-a',tableKey:'sunday',epoch:2};
const second = {role:'guest',member:'guest-b',tableKey:'sunday',epoch:2};
const host = {role:'host',tableKey:'sunday',epoch:2};

test('forwarded suggestion rehearsal separates guest and host input from trusted identity', () => {
  assert.equal(parseGuestSuggestion(review),null);
  assert.equal(parseHostSuggestion(offer),null);
  for (const field of ['id','role','member','tableId','epoch']) {
    assert.equal(parseGuestSuggestion({...offer,[field]:'unexpected'}),null);
  }
  assert.equal(parseHostSuggestion({...review,member:'unexpected'}),null);
  for (const invalid of [null,[],{portions:'6',bringBy:'17:50'},{...terms,portions:41},
    {...terms,bringBy:'24:00'},{...terms,extra:true}]) {
    assert.equal(parseGuestSuggestion({...offer,proposedTerms:invalid}),null);
    assert.equal(parseHostSuggestion({...review,terms:invalid}),null);
  }
  assert.equal(parseGuestSuggestion({...offer,offerToBring:false}),null);
  assert.equal(parseHostSuggestion({...review,destination:{kind:'replace',slotId:'side'}}),null);
  assert.equal(parseHostSuggestion({...review,destination:{kind:'add',slotId:'side'}}),null);
});

test('normalizes line breaks only in bounded optional notes', () => {
  const sample = 'Family notebook\r\n\n Bringing it warm ';
  assert.equal(parseGuestSuggestion({...offer,note:sample}).note,'Family notebook Bringing it warm');
  assert.equal(parseGuestSuggestion({...offer,note:'\n\r\n'}).note,'');
  for (const note of ['tab\tinside','control\u0000','x'.repeat(180)+'\n',null]) {
    assert.equal(parseGuestSuggestion({...offer,note}),null);
  }
  assert.equal(parseGuestSuggestion({...offer,dish:'Plantain\ncake'}),null);
});

test('serialized forwarded menu excludes pending suggestions; only the original guest can accept a change', () => {
  const initial = {table:createSharedTable('Sunday',[{
    id:'main',dish:'Party Jollof',recipeRef:'VD-009',portions:12,bringBy:'18:00',hostOwned:true,
  }]),suggestions:[]};
  const submitted = changeMenuSuggestion(initial,first,{...parseGuestSuggestion(offer),id:'issued-id'});
  assert.equal(submitted.ok,true);
  const revised = changeMenuSuggestion(submitted.state,host,parseHostSuggestion(review));
  assert.equal(revised.ok,true);
  const snapshot = {tableKey:'sunday',epoch:2,state:revised.state};
  assert.deepEqual(publicSuggestionMenu(snapshot.state),publicSuggestionMenu(initial));
  assert.deepEqual(privateSuggestions(snapshot,second),[]);
  assert.equal(privateSuggestions(snapshot,{...first,epoch:1}),null);
  assert.equal(privateSuggestions(snapshot,{...host,epoch:1}),null);
  assert.equal(privateSuggestions(snapshot,{...host,tableKey:'other-table'}),null);
  assert.equal(privateSuggestions(snapshot,{...first,tableKey:'other-table'}),null);
  assert.equal(privateSuggestions(snapshot,first)[0].reviewedTerms.portions,8);
  assert.doesNotMatch(JSON.stringify(privateSuggestions(snapshot,host)),/guest-a/);
  assert.match(JSON.stringify(privateSuggestions(snapshot,host)),/Family notebook/);
  const confirm = parseGuestSuggestion({kind:'confirm',id:'issued-id',revision:2});
  assert.equal(changeMenuSuggestion(snapshot.state,second,confirm).ok,false);
  const accepted = changeMenuSuggestion(snapshot.state,first,confirm);
  assert.equal(accepted.ok,true);
  assert.equal(changeMenuSuggestion(accepted.state,first,confirm).ok,false);
  const output = publicSuggestionMenu(accepted.state);
  assert.deepEqual(output.slots.map(s=>[s.dish,s.portions,s.coverage]),[
    ['Party Jollof',12,'host'],['Plantain cake',8,'covered'],
  ]);
  assert.doesNotMatch(JSON.stringify(output),/Family notebook|guest-a|reviewedTerms/);
});
