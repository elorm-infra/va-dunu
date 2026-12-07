import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(()=>vite.close());
const {initializeHostingRepository,createHostingService}=await vite.ssrLoadModule('/server/hosting/service.ts');
const input={cookId:'business-a',city:'Washington DC',guests:24,eventDate:'2027-01-10',service:'dropoff'};
const quote={type:'quote',quote:{subtotalCents:45000,inclusions:'Dinner',cancellationTerms:'Refund before cutoff',expiresAt:2000}};
const boundary={verifyIdentity:async token=>['host-a','host-b','cook-a','cook-b'].includes(token)?{subject:token}:null,clock:()=>1000,priceQuote:()=>({feesCents:5000,taxCents:2500})};
function fixture(path=':memory:'){
  const db=new DatabaseSync(path);
  initializeHostingRepository(db);
  db.exec("INSERT INTO hosting_businesses VALUES ('business-a','Washington DC',100,1,1),('business-b','Washington DC',100,0,1),('business-unverified','Washington DC',100,1,0); INSERT INTO hosting_memberships VALUES ('business-a','cook-a',1),('business-b','cook-b',1)");
  db.exec("INSERT INTO hosting_profiles VALUES ('business-a','Fixture A',1),('business-b','Fixture B',1)");
  return {db,api:createHostingService(db,boundary)};
}
const deny=(promise,code)=>assert.rejects(promise,{name:'HostingRuleError',code});
test('authenticated host and assigned verified cook complete request and quote, with durable replay',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'va-dunu-hosting-')); const path=join(dir,'hosting.sqlite');
  let db;
  try {
    const f=fixture(path);db=f.db;let api=f.api;
    const r=await api.create('host-a',input,'create-a');
    assert.equal(r.hostId,'host-a');
    assert.deepEqual(await api.create('host-a',input,'create-a'),r);
    await deny(api.read('cook-a',r.id),'FORBIDDEN');
    const s=await api.act('host-a',r.id,{type:'submit'},0,'submit-a');
    db.exec("UPDATE hosting_profiles SET published=0 WHERE business_id='business-a'");
    assert.deepEqual(await api.create('host-a',input,'create-a'),r);
    assert.deepEqual(await api.act('host-a',r.id,{type:'submit'},0,'submit-a'),s);
    await deny(api.create('host-a',input,'new-draft'),'FORBIDDEN');
    const q=await api.act('cook-a',r.id,quote,s.version,'quote-a');
    assert.equal(q.quotes[0].totalCents,52500);
    const accepted=await api.act('host-a',r.id,{type:'accept',quoteRevision:1},q.version,'accept-a');
    assert.equal(accepted.status,'accepted');
    assert.equal('booking' in accepted,false);
    assert.equal('payment' in accepted,false);
    db.close(); db=new DatabaseSync(path); api=createHostingService(db,boundary);
    assert.deepEqual(await api.read('host-a',r.id),accepted);
    assert.deepEqual(await api.act('host-a',r.id,{type:'accept',quoteRevision:1},q.version,'accept-a'),accepted);
    assert.equal(db.prepare('SELECT count(*) n FROM hosting_audit').get().n,4);
  } finally {db?.close();rmSync(dir,{recursive:true,force:true});}
});
test('identity spoofing, cross-business access, unverified business and forged quote totals are refused',async()=>{
  const {db,api}=fixture();
  try{
    await deny(api.create('invalid',input,'x'),'FORBIDDEN');
    await deny(api.create('host-a',{...input,hostId:'host-b'},'x'),'INVALID');
    await deny(api.create('host-a',{...input,cookId:'business-unverified'},'x'),'FORBIDDEN');
    await deny(api.create('host-a',{...input,city:'Atlanta'},'x'),'FORBIDDEN');
    await deny(api.create('host-a',{...input,guests:101},'x'),'FORBIDDEN');
    const r=await api.create('host-a',input,'c');
    const s=await api.act('host-a',r.id,{type:'submit'},0,'s');
    await deny(api.read('host-b',r.id),'FORBIDDEN');
    await deny(api.read('cook-b',r.id),'FORBIDDEN');
    await deny(api.act('cook-b',r.id,quote,s.version,'q'),'FORBIDDEN');
    await deny(api.act('host-a',r.id,quote,s.version,'q'),'FORBIDDEN');
    await deny(api.act('cook-a',r.id,{...quote,quote:{...quote.quote,taxCents:0}},s.version,'q'),'INVALID');
    await deny(api.act('host-a',r.id,{type:'expire'},s.version,'e'),'INVALID');
    const q=await api.act('cook-a',r.id,quote,s.version,'q');
    db.exec("UPDATE hosting_memberships SET active=0 WHERE subject='cook-a'");
    await deny(api.read('cook-a',r.id),'FORBIDDEN');
    await deny(api.act('cook-a',r.id,quote,s.version,'q'),'FORBIDDEN');
    assert.deepEqual(await api.read('host-a',r.id),q);
  }finally{db.close();}
});
test('stale commands and key reuse fail, and a failed audit write rolls back the state',async()=>{
  const {db,api}=fixture();
  try{
    const r=await api.create('host-a',input,'c');
    await deny(api.create('host-a',{...input,guests:25},'c'),'STALE');
    const s=await api.act('host-a',r.id,{type:'submit'},0,'s');
    const q=await api.act('cook-a',r.id,quote,s.version,'q');
    await deny(api.act('cook-a',r.id,quote,s.version,'different'),'STALE');
    db.exec("CREATE TRIGGER reject_audit BEFORE INSERT ON hosting_audit WHEN NEW.action='accept' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
    await assert.rejects(api.act('host-a',r.id,{type:'accept',quoteRevision:1},q.version,'a'));
    assert.deepEqual(await api.read('host-a',r.id),q);
    assert.equal(db.prepare('SELECT count(*) n FROM hosting_audit').get().n,3);
    db.exec('DROP TRIGGER reject_audit');
    const a=await api.act('host-a',r.id,{type:'accept',quoteRevision:1},q.version,'a');
    assert.equal(a.status,'accepted');
  }finally{db.close();}
});
