import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import postgres from 'postgres';
import { createServer } from 'vite';

if(process.env.PGDATABASE!=='va_dunu_qualification'||process.env.PGHOST!=='127.0.0.1')throw new Error('Disposable database only.');
const conn=(username,password)=>postgres({host:'127.0.0.1',port:Number(process.env.PGPORT||5432),database:'va_dunu_qualification',username,password,max:3,prepare:false});
const admin=postgres({max:1}),runtime=conn('va_dunu_qualification_login','qualification-runtime-only'),operator=conn('va_dunu_qualification_operator','qualification-operator-only');
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(async()=>{await runtime.end();await operator.end();await admin.end();await vite.close();});
const {createPostgresHostingService}=await vite.ssrLoadModule('/server/hosting/postgres.ts');
const {createProfessionalOperator}=await vite.ssrLoadModule('/server/hosting/onboarding-operator.ts');
const {createPostgresProfileAmendmentCandidate}=await vite.ssrLoadModule('/server/hosting/postgres-profile-amendment.ts');
const owner='70000000-0000-4000-8000-000000000001',host='70000000-0000-4000-8000-000000000002',reviewer='70000000-0000-4000-8000-000000000003';
const subject=(token)=>token==='owner'?{subject:owner}:token==='host'?{subject:host}:null;
const supervisor=(token)=>token==='operator'?{subject:reviewer}:token==='self-operator'?{subject:owner}:null;
const checks={business:true,foodSafety:true,insurance:true,serviceArea:true};
const review={type:'approve',reference:'qualification-review',checks};
const publish={type:'publish',reference:'qualification-publication'};
const active={displayName:'Amendment Original',city:'Amendment Test City',capacity:30,livefire:true};
const candidate=createPostgresProfileAmendmentCandidate(runtime,operator,async token=>subject(token),async token=>supervisor(token));
const catalog=createPostgresHostingService(runtime,{verifyIdentity:async token=>subject(token),priceQuote:()=>({feesCents:0,taxCents:0})});
const applicationOperator=createProfessionalOperator(operator,async token=>supervisor(token));
const asRuntime=(who,fn)=>runtime.begin(async tx=>{
  await tx`SET LOCAL ROLE va_dunu_hosting_runtime`;
  await tx`SELECT set_config('va_dunu.subject',${who},true)`;
  return fn(tx);
});

test('published amendment is versioned, independently reviewed and atomic on PostgreSQL',async()=>{
  const initial=await catalog.applyProfessional('owner',{...active,specialty:'Internal menu not exposed',acknowledgesReview:true});
  await applicationOperator('operator',initial.id,{decision:'approved',reviewReference:'initial-review',checks:{...checks,identity:true}},0);
  const original=await applicationOperator('operator',initial.id,{decision:'published',reviewReference:'initial-publication'},1);
  const businessId=original.businessId;
  const card={id:businessId,...active};
  const directory=async()=> (await catalog.discover('host',{city:active.city,guests:24,service:'livefire'})).items;
  assert.deepEqual(await candidate.get('owner'),{listing:card,revision:0,amendment:null});
  assert.deepEqual(await directory(),[card]);
  const enquiry=await catalog.create('host',{cookId:businessId,city:active.city,guests:24,eventDate:'2027-02-15',service:'livefire'},'amendment-old-enquiry');
  await assert.rejects(candidate.get('outsider'),{code:'FORBIDDEN'});
  await assert.rejects(candidate.get('host'),{code:'FORBIDDEN'});
  await assert.rejects(candidate.review('owner',initial.id,review,0),{code:'FORBIDDEN'});
  await assert.rejects(candidate.review('self-operator',initial.id,review,0),{code:'FORBIDDEN'});

  const proposed={...active,capacity:50,displayName:'Profile Update Rolls Back'};
  await candidate.propose('owner',{type:'submit',fields:proposed},0);
  assert.deepEqual(await directory(),[card]);
  assert.equal((await asRuntime(host,tx=>tx`SELECT revision FROM hosting_private.profile_amendment_events WHERE application_id=${initial.id}::uuid`)).length,0);
  await assert.rejects(asRuntime(owner,tx=>tx`UPDATE hosting_private.profile_amendment_events SET status='approved' WHERE application_id=${initial.id}::uuid`),{code:'42501'});
  await assert.rejects(asRuntime(owner,tx=>tx`UPDATE hosting_private.profiles SET display_name='Unreviewed' WHERE business_id=${businessId}`),{code:'42501'});
  await assert.rejects(candidate.review('operator',initial.id,publish,1),{code:'TRANSITION'});
  await candidate.review('operator',initial.id,review,1);
  assert.deepEqual(await directory(),[card]);

  // Synthetic failure after the event append and business UPDATE, while writing the listing.
  // Both prior writes must roll back, without changing the existing enquiry.
  await admin.unsafe(`CREATE FUNCTION hosting_private.qualification_reject_profile_update() RETURNS trigger
    LANGUAGE plpgsql AS 'BEGIN IF NEW.display_name=''Profile Update Rolls Back'' THEN RAISE EXCEPTION ''rollback fixture'' USING ERRCODE=''23514''; END IF; RETURN NEW; END';
    CREATE TRIGGER qualification_reject_profile_update BEFORE UPDATE OF display_name ON hosting_private.profiles
    FOR EACH ROW EXECUTE FUNCTION hosting_private.qualification_reject_profile_update()`);
  try {
    await assert.rejects(candidate.review('operator',initial.id,publish,2),{code:'TRANSITION'});
    assert.deepEqual(await directory(),[card]);
    assert.equal((await candidate.get('owner')).revision,2);
    assert.equal((await candidate.get('owner')).amendment.status,'approved');
  } finally {
    await admin.unsafe('DROP TRIGGER qualification_reject_profile_update ON hosting_private.profiles; DROP FUNCTION hosting_private.qualification_reject_profile_update()');
  }
  await assert.rejects(operator.begin(async tx=>{
    await tx`SET LOCAL ROLE va_dunu_hosting_operator`;
    await tx`INSERT INTO hosting_private.profile_amendment_events(application_id,revision,actor,status,proposed_name,proposed_city,proposed_capacity,proposed_livefire,base_listing,listing_revision,review_reference)
      SELECT application_id,3,${reviewer}::uuid,'published',proposed_name,proposed_city,proposed_capacity,proposed_livefire,base_listing,1,'without-listing'
      FROM hosting_private.profile_amendment_events WHERE application_id=${initial.id}::uuid AND revision=2`;
  }),{code:'23514'});
  const sameVersion=await Promise.allSettled(['one','two'].map(reference=>candidate.review('operator',initial.id,{...publish,reference},2)));
  assert.equal(sameVersion.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(sameVersion.find(x=>x.status==='rejected').reason.code,'STALE');
  assert.deepEqual(await directory(),[{id:businessId,...proposed}]);
  assert.deepEqual(await catalog.read('host',enquiry.id),enquiry);
  const receipts=await admin`SELECT revision,status,actor::text,listing_revision FROM hosting_private.profile_amendment_events WHERE application_id=${initial.id}::uuid ORDER BY revision`;
  assert.deepEqual(receipts.map(x=>[x.revision,x.status,x.actor,x.listing_revision]),[[1,'submitted',owner,0],[2,'approved',reviewer,0],[3,'published',reviewer,1]]);
  await candidate.propose('owner',{type:'submit',fields:{...proposed,capacity:55}},3);
  await candidate.review('operator',initial.id,review,4);
  await admin`UPDATE hosting_private.businesses SET capacity=42 WHERE id=${businessId}`;
  await assert.rejects(candidate.review('operator',initial.id,publish,5),{code:'STALE'});
  assert.equal((await candidate.get('owner')).listing.capacity,42);
  await candidate.propose('owner',{type:'withdraw'},5);
  await candidate.propose('owner',{type:'submit',fields:{...proposed,capacity:55}},6);
  await candidate.review('operator',initial.id,review,7);
  await applicationOperator('operator',initial.id,{decision:'revoked',reviewReference:'synthetic-listing-withdrawal'},2);
  await assert.rejects(candidate.review('operator',initial.id,publish,8),{code:'FORBIDDEN'});
  assert.deepEqual(await directory(),[]);
});
