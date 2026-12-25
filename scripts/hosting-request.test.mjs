import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { createHostingRequest, transitionHostingRequest } = await vite.ssrLoadModule('/packages/core/src/hosting/request.ts');
const {amendmentDirectoryCard,transitionProfileAmendment}=await vite.ssrLoadModule('/server/hosting/profile-amendment.ts');
const {confirmSyntheticService,advanceSyntheticService,serviceQualificationView}=await vite.ssrLoadModule('/packages/core/src/hosting/service-lifecycle.ts');
const {createSyntheticReview,moderateSyntheticReview,syntheticReviewView,repeatServiceDraftInput}=await vite.ssrLoadModule('/packages/core/src/hosting/service-followup.ts');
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

test('profile amendment text validation rejects ASCII controls and preserves space and C1 characters',()=>{
  const active=amend(listed,applicant,change);
  for(const ch of ['\u0000','\u001f','\u007f']) {
    refused(()=>amend(listed,applicant,{type:'submit',fields:{...details,displayName:`Kitchen${ch}A`}}),'INVALID');
    refused(()=>amend(listed,applicant,{type:'submit',fields:{...details,city:`Accra${ch}West`}}),'INVALID');
    refused(()=>amend(active,operator,{...approval,reference:`ref${ch}1`}),'INVALID');
  }
  const c1Fields={...details,displayName:'Kitchen\u0020\u0080\u009fA',city:'Accra\u0020\u0080\u009fWest'};
  const submitted=amend(listed,applicant,{type:'submit',fields:c1Fields});
  const approved=amend(submitted,operator,{...approval,reference:'ref\u0020\u0080\u009f1'});
  assert.equal(approved.amendment.proposed.displayName,c1Fields.displayName);
  assert.equal(approved.amendment.proposed.city,c1Fields.city);
  assert.equal(approved.amendment.reviewed.reference,'ref\u0020\u0080\u009f1');
});

test('synthetic schedule binds the approved quote and only explicit host confirmation can start',()=>{
  const accepted=apply(quoted(),host,{type:'accept',quoteRevision:1});
  const actor={role:'host',subject:host.id};
  refused(()=>confirmSyntheticService(quoted(),actor,1,'fixture-consent',1000),'TRANSITION');
  refused(()=>confirmSyntheticService(accepted,{role:'cook',subject:cook.id},1,'fixture-consent',1000),'FORBIDDEN');
  refused(()=>confirmSyntheticService(accepted,actor,2,'fixture-consent',1000),'STALE');
  refused(()=>confirmSyntheticService(accepted,actor,1,'fixture-consent',2000),'EXPIRED');
  refused(()=>confirmSyntheticService(accepted,actor,1,'private note',1000),'INVALID');
  const service=confirmSyntheticService(accepted,actor,1,'fixture-consent',1000);
  assert.equal(service.status,'schedule_confirmed');
  assert.equal(service.eventDate,accepted.eventDate);
  assert.equal(serviceQualificationView(service).canPlanAgain,false);
});
test('synthetic service evidence requires the assigned party, a current revision, and monotonically ordered time',()=>{
  const accepted=apply(quoted(),host,{type:'accept',quoteRevision:1});
  const hostActor={role:'host',subject:host.id},cookActor={role:'cook',subject:'verified-member'};
  const state=confirmSyntheticService(accepted,hostActor,1,'fixture-consent',1000);
  const cmd=(type)=>({type,evidenceReference:'fixture-evidence'});
  refused(()=>advanceSyntheticService(state,cookActor,'other-cook',cmd('prepare'),0,1001),'FORBIDDEN');
  refused(()=>advanceSyntheticService(state,cookActor,cook.id,cmd('prepare'),0,999),'INVALID');
  refused(()=>advanceSyntheticService(state,cookActor,cook.id,cmd('handoff'),0,1001),'TRANSITION');
  const preparing=advanceSyntheticService(state,cookActor,cook.id,cmd('prepare'),0,1001);
  refused(()=>advanceSyntheticService(preparing,cookActor,cook.id,cmd('handoff'),0,1002),'STALE');
  const handed=advanceSyntheticService(preparing,cookActor,cook.id,cmd('handoff'),1,1002);
  const done=advanceSyntheticService(handed,hostActor,null,cmd('complete'),2,1003);
  const view=serviceQualificationView(done);
  assert.equal(view.canPlanAgain,true);
  assert.deepEqual(view.milestones.map(x=>x.actorRole),['host','cook','cook','host']);
  assert(view.milestones.every(x=>!('subject' in x)));
  refused(()=>advanceSyntheticService(done,hostActor,null,cmd('cancel'),3,1004),'TRANSITION');
});

test('completed service allows one eligible host review with no projection until moderation',()=>{
  const accepted=apply(quoted(),host,{type:'accept',quoteRevision:1});
  const owner={role:'host',subject:host.id},member={role:'cook',subject:cook.id};
  const fixture=confirmSyntheticService(accepted,owner,1,'fixture-host-consent',1000);
  refused(()=>createSyntheticReview(fixture,owner,5,'Fixture early review'),'TRANSITION');
  const ready=advanceSyntheticService(fixture,member,cook.id,{type:'prepare',evidenceReference:'fixture-prep'},0,1001);
  const handed=advanceSyntheticService(ready,member,cook.id,{type:'handoff',evidenceReference:'fixture-handoff'},1,1002);
  const done=advanceSyntheticService(handed,owner,null,{type:'complete',evidenceReference:'fixture-confirmation'},2,1003);
  refused(()=>createSyntheticReview(done,member,5,'Fixture false actor'),'FORBIDDEN');
  refused(()=>createSyntheticReview(done,owner,0,'Fixture bad rating'),'INVALID');
  const review=createSyntheticReview(done,owner,4,'Fixture safe review');
  assert.deepEqual(syntheticReviewView(review,member),{ownStatus:null,published:null});
  assert.equal(syntheticReviewView(review,owner).ownStatus,'pending');
  const moderator={kind:'moderator',subject:'fixture-independent'};
  refused(()=>moderateSyntheticReview(review,{...moderator,subject:owner.subject},'approved','fixture-self-approval',0),'FORBIDDEN');
  const rejected=moderateSyntheticReview(review,moderator,'rejected','fixture-moderation',0);
  assert.equal(syntheticReviewView(rejected,member).published,null);
  refused(()=>moderateSyntheticReview(rejected,moderator,'approved','fixture-locked',1),'TRANSITION');
  const approved=moderateSyntheticReview(review,moderator,'approved','fixture-moderation',0);
  assert.deepEqual(syntheticReviewView(approved,member).published,{mode:'synthetic',rating:4,note:'Fixture safe review'});
  refused(()=>repeatServiceDraftInput(done,owner,done.eventDate,'2026-12-04',3,'Washington DC'),'INVALID');
  refused(()=>repeatServiceDraftInput(done,owner,'2027-02-20','2026-12-04',2,'Washington DC'),'STALE');
  assert.deepEqual(repeatServiceDraftInput(done,owner,'2027-02-20','2026-12-04',3,'Washington DC'),
    {cookId:cook.id,guests:24,city:'Washington DC',service:'dropoff',eventDate:'2027-02-20'});
});
