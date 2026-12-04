import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { createHostingRequest, transitionHostingRequest } = await vite.ssrLoadModule('/packages/core/src/hosting/request.ts');
const {amendmentDirectoryCard,transitionProfileAmendment}=await vite.ssrLoadModule('/server/hosting/profile-amendment.ts');
const host = { role:'host', id:'host-a' };
const cook = { role:'cook', id:'cook-a' };
const other = { role:'cook', id:'cook-b' };
const clock = 1000;
const input = { id:'request-a', hostId:host.id, cookId:cook.id, city:'Washington DC', guests:24, eventDate:'2027-01-10', service:'dropoff' };
const quote = { subtotalCents:45000, feesCents:5000, taxCents:2500, currency:'USD', inclusions:'Meal and delivery', cancellationTerms:'Refund before cutoff', expiresAt:2000 };
const draft = () => createHostingRequest(input, host);
const apply = (r, actor, action, now=clock, version=r.version) => transitionHostingRequest(r,actor,action,version,now);
const submitted = () => apply(draft(),host,{type:'submit'});
const quoted = () => apply(submitted(),cook,{type:'quote',quote});
const refused = (fn,code) => assert.throws(fn,{name:'HostingRuleError',code});
test('host and cook agree to a quote without creating a booking or payment',()=>{
  const original=draft(); const s=apply(original,host,{type:'submit'}); const q=apply(s,cook,{type:'quote',quote});
  const accepted=apply(q,host,{type:'accept',quoteRevision:1});
  assert.equal(accepted.status,'accepted'); assert.equal(accepted.acceptedQuoteRevision,1);
  assert.equal(accepted.quotes[0].totalCents,52500); assert.equal(accepted.version,3);
  assert.equal(original.status,'draft'); assert.equal(s.quotes.length,0);
  assert.equal('payment' in accepted,false); assert.equal('booking' in accepted,false);
});
test('ownership, role, version and illegal transitions are enforced',()=>{
  refused(()=>createHostingRequest(input,other),'FORBIDDEN');
  refused(()=>apply(draft(),cook,{type:'submit'}),'FORBIDDEN');
  refused(()=>apply(submitted(),other,{type:'quote',quote}),'FORBIDDEN');
  refused(()=>apply(quoted(),cook,{type:'accept',quoteRevision:1}),'FORBIDDEN');
  refused(()=>apply(quoted(),{role:'host',id:'host-b'},{type:'accept',quoteRevision:1}),'FORBIDDEN');
  refused(()=>apply(quoted(),host,{type:'accept',quoteRevision:1},clock,1),'STALE');
  refused(()=>apply(draft(),host,{type:'accept',quoteRevision:1}),'TRANSITION');
  refused(()=>apply(quoted(),host,{type:'expire'},2000),'FORBIDDEN');
});
test('revised and expired quotes cannot be accepted; terminal states cannot reopen',()=>{
  const q=quoted(); const revised=apply(q,cook,{type:'quote',quote:{...quote,subtotalCents:50000}});
  assert.equal(revised.quotes.length,2); assert.equal(q.quotes.length,1);
  refused(()=>apply(revised,host,{type:'accept',quoteRevision:1}),'STALE');
  refused(()=>apply(revised,host,{type:'accept',quoteRevision:2},2000),'EXPIRED');
  const expired=apply(revised,{role:'system'},{type:'expire'},2000);
  assert.equal(expired.status,'expired');
  refused(()=>apply(expired,cook,{type:'quote',quote}),'TRANSITION');
  const cancelled=apply(q,host,{type:'cancel'}); assert.equal(cancelled.status,'cancelled');
  refused(()=>apply(cancelled,host,{type:'accept',quoteRevision:1}),'TRANSITION');
  const declined=apply(submitted(),cook,{type:'decline'}); assert.equal(declined.status,'declined');
  const accepted=apply(q,host,{type:'accept',quoteRevision:1});
  refused(()=>apply(accepted,host,{type:'cancel'}),'TRANSITION');
});
test('invalid dates, guest counts, terms and money fail closed',()=>{
  refused(()=>createHostingRequest({...input,eventDate:'2027-02-30'},host),'INVALID');
  refused(()=>createHostingRequest({...input,guests:0},host),'INVALID');
  for(const bad of [{subtotalCents:-1},{feesCents:1.5},{taxCents:NaN},{currency:'EUR'},{expiresAt:clock},{inclusions:''},{cancellationTerms:''},{subtotalCents:Number.MAX_SAFE_INTEGER}]) {
    refused(()=>apply(submitted(),cook,{type:'quote',quote:{...quote,...bad}}),'INVALID');
  }
});

const listed={businessId:'cook-a',ownerId:'cook-owner',visibility:'published',current:{displayName:'Current kitchen',city:'Accra',capacity:20,livefire:false,specialty:'Not public'},listingRevision:3,revision:10,amendment:null};
const applicant={kind:'applicant',id:'cook-owner'};
const operator={kind:'operator',id:'review-operator'};
const details={displayName:'Updated kitchen',city:'Tema',capacity:28,livefire:true};
const change={type:'submit',fields:details};
const approval={type:'approve',reference:'qualification-review',checks:{business:true,foodSafety:true,insurance:true,serviceArea:true}};
const publish={type:'publish',reference:'qualification-publish'};
const amend=(state,actor,action,version=state.revision)=>transitionProfileAmendment(state,actor,action,version);

test('a published cook can propose a revision; only explicit publication changes the directory',()=>{
  const submitted=amend(listed,applicant,change);
  const approved=amend(submitted,operator,approval);
  const original={id:'cook-a',displayName:'Current kitchen',city:'Accra',capacity:20,livefire:false};
  assert.deepEqual(amendmentDirectoryCard(submitted),original);
  assert.deepEqual(amendmentDirectoryCard(approved),original);
  assert.equal(approved.amendment.baseListingRevision,3);
  const published=amend(approved,operator,publish);
  assert.deepEqual(amendmentDirectoryCard(published),{id:'cook-a',...details});
  assert.equal(published.listingRevision,4);
  assert.equal(published.amendment.reviewed.reference,'qualification-review');
  assert.equal(published.amendment.published.reference,'qualification-publish');
  assert.deepEqual(amendmentDirectoryCard(listed),original);
});

test('profile amendment checks ownership, independent review, required evidence and newest revisions',()=>{
  const active=amend(listed,applicant,change);
  refused(()=>amend(listed,{kind:'applicant',id:'other-cook'},change),'FORBIDDEN');
  refused(()=>amend(active,{kind:'operator',id:'COOK-OWNER'},approval),'FORBIDDEN');
  refused(()=>amend(active,applicant,approval),'FORBIDDEN');
  refused(()=>amend(active,{kind:'other',id:'host'},publish),'FORBIDDEN');
  refused(()=>amend(active,operator,publish),'TRANSITION');
  refused(()=>amend(active,operator,{...approval,checks:{...approval.checks,insurance:false}}),'INVALID');
  refused(()=>amend(active,operator,approval,listed.revision),'STALE');
  const approved=amend(active,operator,approval);
  refused(()=>amend({...approved,listingRevision:4},operator,publish),'STALE');
  refused(()=>amend(active,applicant,change),'TRANSITION');
  refused(()=>amend(listed,applicant,{type:'submit',fields:{...details,operatorId:'forged'}}),'INVALID');
});

test('a rejected or withdrawn proposal leaves the public listing intact and cannot be published',()=>{
  const active=amend(listed,applicant,change);
  const rejected=amend(active,operator,{type:'reject',reference:'qualification-refusal'});
  assert.deepEqual(amendmentDirectoryCard(rejected),amendmentDirectoryCard(listed));
  refused(()=>amend(rejected,operator,publish),'TRANSITION');
  const next=amend(rejected,applicant,change);
  const approved=amend(next,operator,approval);
  const cancelled=amend(approved,applicant,{type:'withdraw'});
  assert.deepEqual(amendmentDirectoryCard(cancelled),amendmentDirectoryCard(listed));
  refused(()=>amend(cancelled,operator,publish),'TRANSITION');
  const hidden={...approved,visibility:'withdrawn'};
  assert.equal(amendmentDirectoryCard(hidden),null);
  refused(()=>amend(hidden,operator,publish),'TRANSITION');
});
