import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import postgres from 'postgres';
import { createServer } from 'vite';
if(process.env.PGDATABASE!=='va_dunu_qualification'||process.env.PGHOST!=='127.0.0.1')throw Error('Disposable database only.');
const conn=(username,password)=>postgres({host:'127.0.0.1',port:Number(process.env.PGPORT||5432),database:process.env.PGDATABASE,username,password,max:3,prepare:false});
const admin=postgres({max:1}),runtime=conn('va_dunu_qualification_login','qualification-runtime-only'),moderators=conn('va_dunu_qualification_operator','qualification-operator-only');
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(async()=>{await runtime.end();await moderators.end();await admin.end();await vite.close();});
const {createPostgresHostingService}=await vite.ssrLoadModule('/server/hosting/postgres.ts');
const {createPostgresServiceQualificationCandidate}=await vite.ssrLoadModule('/server/hosting/postgres-service-qualification.ts');
const host='81000000-0000-4000-8000-000000000001',cook='81000000-0000-4000-8000-000000000002',reviewer='81000000-0000-4000-8000-000000000003',stranger='81000000-0000-4000-8000-000000000004';
const verifyParticipant=async token=>({host,cook,stranger}[token]?{subject:{host,cook,stranger}[token]}:null);
const verifyModerator=async token=>token==='reviewer'?{subject:reviewer}:token==='self-reviewer'?{subject:host}:null;
const options={runtime,moderators,verifyParticipant,verifyModerator};
const service=createPostgresHostingService(runtime,{verifyIdentity:verifyParticipant,priceQuote:()=>({feesCents:0,taxCents:0})});
const candidate=createPostgresServiceQualificationCandidate({...options,enabled:true});
const day=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
const cmd=(type)=>({type,evidenceReference:'fixture-'+type});
async function accepted(hint) {
  const draft=await service.create('host',{cookId:'qualification-service-business',city:'Synthetic Service City',guests:20,eventDate:day,service:'livefire'},hint+'-draft');
  const input={type:'confirm',quoteRevision:1,evidenceReference:'fixture-consent'};
  await assert.rejects(candidate.command('host',draft.id,input,0,hint+'-too-early'),{code:'TRANSITION'});
  await service.act('host',draft.id,{type:'submit'},0,hint+'-submit');
  await service.act('cook',draft.id,{type:'quote',quote:{subtotalCents:12345,inclusions:'Synthetic menu',cancellationTerms:'Synthetic terms',expiresAt:Date.now()+3600000}},1,hint+'-quote');
  return service.act('host',draft.id,{type:'accept',quoteRevision:1},2,hint+'-accept');
}

test('held PostgreSQL rehearsal preserves quotes, participant milestones and moderated projections transactionally',async()=>{
  assert.throws(()=>createPostgresServiceQualificationCandidate({...options,enabled:false}),{code:'FORBIDDEN'});
  await admin`INSERT INTO hosting_private.businesses(id,city,capacity,livefire,verified) VALUES ('qualification-service-business','Synthetic Service City',65,true,true)`;
  await admin`INSERT INTO hosting_private.profiles(business_id,display_name,published) VALUES ('qualification-service-business','Synthetic Service Kitchen',true)`;
  await admin`INSERT INTO hosting_private.memberships(business_id,subject,active) VALUES ('qualification-service-business',${cook}::uuid,true)`;
  const request=await accepted('pg-service');
  const id=request.id;
  assert.equal(await candidate.getService('host',id),null);
  await assert.rejects(candidate.getService('stranger',id),{code:'FORBIDDEN'});
  await assert.rejects(candidate.command('cook',id,{type:'confirm',quoteRevision:1,evidenceReference:'fixture-no'},0,'cook-confirm'),{code:'FORBIDDEN'});
  await assert.rejects(candidate.command('host',id,{type:'confirm',quoteRevision:2,evidenceReference:'fixture-stale'},0,'stale-quote'),{code:'STALE'});
  const confirm={type:'confirm',quoteRevision:1,evidenceReference:'fixture-accepted-consent'};
  const scheduled=await candidate.command('host',id,confirm,0,'confirm-consent');
  assert.equal(scheduled.status,'schedule_confirmed');
  await assert.rejects(candidate.review('host',id,4,'Fixture PostgreSQL rehearsal'),{code:'TRANSITION'});
  await assert.rejects(candidate.command('host',id,cmd('prepare'),0,'host-prepare'),{code:'FORBIDDEN'});
  const prepares=await Promise.allSettled(['prepare-1','prepare-2'].map(key=>candidate.command('cook',id,cmd('prepare'),0,key)));
  assert.equal(prepares.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(prepares.find(r=>r.status==='rejected').reason.code,'STALE');
  const replay=await candidate.command('host',id,confirm,0,'confirm-consent');
  assert.deepEqual(replay,scheduled,'lost response replay returns original receipt even after later stages');
  await assert.rejects(candidate.command('host',id,{...confirm,evidenceReference:'fixture-other'},0,'confirm-consent'),{code:'STALE'});
  await candidate.command('cook',id,cmd('handoff'),1,'handoff-cook');
  await assert.rejects(candidate.command('host',id,cmd('cancel'),2,'cancel-too-late'),{code:'TRANSITION'});
  const done=await candidate.command('host',id,cmd('complete'),2,'complete-host');
  assert.equal(done.mode,'synthetic');
  assert.equal(done.canPlanAgain,true);
  assert.deepEqual(done.milestones.map(x=>x.actorRole),['host','cook','cook','host']);
  assert(done.milestones.every(x=>!('subject' in x)));
  assert.deepEqual(await service.read('host',id),request,'rehearsal does not update the original accepted quote or request');
  await assert.rejects(candidate.review('cook',id,4,'Fixture PostgreSQL rehearsal'),{code:'FORBIDDEN'});
  assert.deepEqual(await candidate.review('host',id,4,'Fixture PostgreSQL rehearsal'),{ownStatus:'pending'});
  await assert.rejects(candidate.review('host',id,5,'Fixture duplicate review'),{code:'TRANSITION'});
  assert.deepEqual(await candidate.getReview('cook',id),{ownStatus:null,published:null});
  assert.deepEqual(await candidate.getReview('host',id),{ownStatus:'pending',published:null});
  await assert.rejects(candidate.moderate('self-reviewer',id,'approved','fixture-self-review',0),{code:'FORBIDDEN'});

  // A moderator cannot write an approval event without its projection.
  await assert.rejects(moderators.begin(async tx=>{
    await tx`SET LOCAL ROLE va_dunu_hosting_operator`;
    await tx`INSERT INTO hosting_private.synthetic_service_moderation VALUES (${id}::uuid,${reviewer}::uuid,'approved','fixture-no-projection')`;
  }),{code:'23514'});
  await admin.unsafe("CREATE FUNCTION hosting_private.fail_synthetic_review_projection() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''forced synthetic rollback'' USING ERRCODE=''23514''; END'; CREATE TRIGGER fail_synthetic_review_projection BEFORE INSERT ON hosting_private.synthetic_service_review_projection FOR EACH ROW EXECUTE FUNCTION hosting_private.fail_synthetic_review_projection()");
  try{
    await assert.rejects(candidate.moderate('reviewer',id,'approved','fixture-rollback-moderation',0),{code:'TRANSITION'});
    assert.deepEqual(await candidate.getReview('host',id),{ownStatus:'pending',published:null});
  }finally{
    await admin.unsafe('DROP TRIGGER fail_synthetic_review_projection ON hosting_private.synthetic_service_review_projection; DROP FUNCTION hosting_private.fail_synthetic_review_projection()');
  }
  const moderated=await Promise.allSettled(['fixture-publish-a','fixture-publish-b'].map(reference=>candidate.moderate('reviewer',id,'approved',reference,0)));
  assert.equal(moderated.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(moderated.find(x=>x.status==='rejected').reason.code,'STALE');
  assert.deepEqual(await candidate.getReview('cook',id),{ownStatus:null,published:{rating:4,note:'Fixture PostgreSQL rehearsal',mode:'synthetic'}});
  await assert.rejects(candidate.getReview('stranger',id),{code:'FORBIDDEN'});
  await assert.rejects(runtime.begin(async tx=>{
    await tx`SET LOCAL ROLE va_dunu_hosting_runtime`;
    await tx`SELECT set_config('va_dunu.subject',${host},true)`;
    await tx`SELECT moderator FROM hosting_private.synthetic_service_moderation WHERE request_id=${id}::uuid`;
  }),{code:'42501'});
  assert.equal((await admin`SELECT count(*)::int AS n FROM hosting_private.synthetic_service_events WHERE request_id=${id}::uuid`)[0].n,4);
});
