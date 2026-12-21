import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import postgres from 'postgres';
import { createServer } from 'vite';
if(process.env.PGDATABASE!=='va_dunu_qualification'||process.env.PGHOST!=='127.0.0.1')throw new Error('Refusing non-disposable database.');
const admin=postgres({max:1});
const runtime=postgres({host:'127.0.0.1',port:Number(process.env.PGPORT||5432),database:'va_dunu_qualification',username:'va_dunu_qualification_login',password:'qualification-runtime-only',max:4,prepare:false});
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(async()=>{await runtime.end({timeout:2});await admin.end({timeout:2});await vite.close();});
const {createPostgresHostingService}=await vite.ssrLoadModule('/server/hosting/postgres.ts');
const {createHostingRequestHandler}=await vite.ssrLoadModule('/server/hosting/http.ts');
const host='11111111-1111-4111-8111-111111111111',cook='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const subjects={host,cook,other};
const service=createPostgresHostingService(runtime,{verifyIdentity:async token=>subjects[token]?{subject:subjects[token]}:null,priceQuote:()=>({feesCents:5000,taxCents:2500})});
const handler=createHostingRequestHandler(service,{enabled:true});
const root='https://staging.invalid/api/hosting/v1/requests';
const req=(method,url,who,payload,key='key')=>new Request(url,{method,headers:{authorization:'Bearer '+who,...(payload===undefined?{}:{'content-type':'application/json','idempotency-key':key})},...(payload===undefined?{}:{body:JSON.stringify(payload)})});
const input={cookId:'pg-business',city:'Washington DC',guests:24,eventDate:'2027-01-10',service:'dropoff'};
const quote={type:'quote',quote:{subtotalCents:45000,inclusions:'Dinner',cancellationTerms:'Refund before cutoff',expiresAt:Date.now()+3600000}};
test('real Postgres HTTP journey, concurrent retries, tenant isolation and rollback',async()=>{
  await admin`INSERT INTO hosting_private.businesses VALUES ('pg-business','Washington DC',100,true,true)`;
  await admin`INSERT INTO hosting_private.profiles VALUES ('pg-business','Qualification Kitchen',true)`;
  await admin`INSERT INTO hosting_private.businesses VALUES ('hidden-business','Washington DC',100,true,true),('unverified-business','Washington DC',100,true,false),('small-business','Washington DC',10,false,true)`;
  await admin`INSERT INTO hosting_private.profiles VALUES ('hidden-business','Hidden',false),('unverified-business','Unverified',true),('small-business','Small',true)`;
  const directory='https://staging.invalid/api/hosting/v1/directory?city=Washington+DC&guests=24&service=dropoff';
  const visible=await handler(req('GET',directory,'host'));
  assert.equal(visible.status,200);
  assert.deepEqual((await visible.json()).items.map(b=>b.id),['pg-business']);
  assert.equal((await handler(req('GET',directory,'invalid'))).status,403);
  const list=async who=>(await (await handler(req('GET',root+'?scope='+ (who==='host'?'host':'cook'),who))).json()).items;
  await admin`INSERT INTO hosting_private.memberships VALUES ('pg-business',${cook}::uuid,true)`;
  // Runtime login has no direct schema usage until it assumes its restricted role.
  await assert.rejects(runtime`SELECT * FROM hosting_private.requests`,{code:'42501'});
  const created=await Promise.all([handler(req('POST',root,'host',input,'create')),handler(req('POST',root,'host',input,'create'))]);
  for(const response of created)assert.equal(response.status,201);
  const [a,b]=await Promise.all(created.map(async r=>(await r.json()).request));
  assert.equal(a.id,b.id);
  const [receipt]=await admin`SELECT jsonb_typeof(response) AS kind FROM hosting_private.idempotency WHERE request_id=${a.id}::uuid`;
  assert.equal(receipt.kind,'object');
  const url=root+'/'+a.id;
  assert.deepEqual((await list('host')).filter(r=>r.cookId==='pg-business').map(r=>r.id),[a.id]);assert.equal((await list('cook')).length,0);
  assert.equal((await handler(req('GET',url,'cook'))).status,403);
  assert.equal((await handler(req('GET',url,'other'))).status,403);
  assert.equal((await handler(req('POST',url+'/actions','host',{expectedVersion:0,action:{type:'submit'}},'submit'))).status,200);
  assert.equal((await handler(req('POST',url+'/actions','other',{expectedVersion:1,action:quote},'other-quote'))).status,403);
  assert.equal((await list('cook'))[0].id,a.id);assert.equal((await list('other')).length,0);
  assert.equal('hostId' in (await list('cook'))[0],false);
  const q=await handler(req('POST',url+'/actions','cook',{expectedVersion:1,action:quote},'quote'));
  assert.equal(q.status,200);
  assert.equal((await q.json()).request.quotes[0].totalCents,52500);
  const action={expectedVersion:2,action:{type:'accept',quoteRevision:1}};
  const attempts=await Promise.all([handler(req('POST',url+'/actions','host',action,'accept-a')),handler(req('POST',url+'/actions','host',action,'accept-b'))]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
  const accepted=(await attempts.find(r=>r.status===200).json()).request;
  assert.equal(accepted.status,'accepted');
  assert.equal('payment' in accepted,false);
  assert.equal('booking' in accepted,false);
  const [audit]=await admin`SELECT count(*)::int AS n FROM hosting_private.audit WHERE request_id=${a.id}::uuid`;
  assert.equal(audit.n,4);
  await admin`UPDATE hosting_private.memberships SET active=false WHERE business_id='pg-business'`;
  assert.equal((await handler(req('GET',url,'cook'))).status,403);
  assert.equal((await list('cook')).length,0);
  assert.equal((await handler(req('GET',url,'host'))).status,200);
  // Reuse the pooled connection with another identity: transaction-local GUC must not leak.
  assert.equal((await handler(req('GET',url,'other'))).status,403);
  await admin`UPDATE hosting_private.memberships SET active=true WHERE business_id='pg-business'`;
  const draft=(await (await handler(req('POST',root,'host',input,'create-rollback'))).json()).request;
  await admin.unsafe("CREATE FUNCTION hosting_private.qualification_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $test$ BEGIN IF NEW.action='submit' THEN RAISE EXCEPTION 'qualification audit failure'; END IF; RETURN NEW; END $test$");
  await admin.unsafe('CREATE TRIGGER qualification_reject_audit BEFORE INSERT ON hosting_private.audit FOR EACH ROW EXECUTE FUNCTION hosting_private.qualification_reject_audit()');
  try{
    assert.equal((await handler(req('POST',root+'/'+draft.id+'/actions','host',{expectedVersion:0,action:{type:'submit'}},'rollback'))).status,503);
    assert.equal((await service.read('host',draft.id)).status,'draft');
  }finally{
    await admin.unsafe('DROP TRIGGER qualification_reject_audit ON hosting_private.audit');
    await admin.unsafe('DROP FUNCTION hosting_private.qualification_reject_audit()');
  }
  assert.equal((await handler(req('POST',root+'/'+draft.id+'/actions','host',{expectedVersion:0,action:{type:'submit'}},'rollback'))).status,200);
});

test('keyset pagination across multiple pages and EXPLAIN index scans on seeded data',async()=>{
  const seedHost='10000000-0000-4000-8000-000000000001';
  const seedCook='20000000-0000-4000-8000-000000000001';
  subjects['seed-host']=seedHost;
  subjects['seed-cook']=seedCook;
  try{
    await admin.unsafe(`
      INSERT INTO hosting_private.businesses (id, city, capacity, livefire, verified)
      SELECT
        'idx-biz-' || lpad(g::text, 5, '0'),
        'SeedCity-' || lpad(((g - 1) % 20 + 1)::text, 2, '0'),
        CASE WHEN g % 11 = 0 THEN 10 ELSE 100 END,
        (g % 2 = 0),
        (g % 13 <> 0)
      FROM generate_series(1, 1000) g;

      INSERT INTO hosting_private.profiles (business_id, display_name, published)
      SELECT
        'idx-biz-' || lpad(g::text, 5, '0'),
        'Seed Kitchen ' || g,
        (g % 7 <> 0)
      FROM generate_series(1, 1000) g;

      INSERT INTO hosting_private.memberships (business_id, subject, active)
      SELECT
        'idx-biz-' || lpad(g::text, 5, '0'),
        ('20000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
        (g % 10 <> 2)
      FROM generate_series(1, 1000) g;

      INSERT INTO hosting_private.requests (id, host_id, business_id, city, guests, event_date, service, status, version)
      SELECT
        ('30000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
        ('10000000-0000-4000-8000-' || lpad(((g - 1) % 200 + 1)::text, 12, '0'))::uuid,
        'idx-biz-' || lpad(((g - 1) % 200 + 1)::text, 5, '0'),
        'SeedCity-' || lpad(((g - 1) % 20 + 1)::text, 2, '0'),
        20,
        date '2027-02-01' + (g % 60),
        CASE WHEN g % 2 = 0 THEN 'livefire' ELSE 'dropoff' END,
        CASE WHEN ((g - 1) / 200) % 5 = 0 THEN 'draft' ELSE 'submitted' END,
        CASE WHEN ((g - 1) / 200) % 5 = 0 THEN 0 ELSE 1 END
      FROM generate_series(1, 10000) g;

      ANALYZE hosting_private.businesses;
      ANALYZE hosting_private.profiles;
      ANALYZE hosting_private.memberships;
      ANALYZE hosting_private.requests;
    `);

    const collectPages=async(baseUrl,who)=>{
      const ids=[];
      let cursor=null,pages=0;
      while(true){
        const url=cursor?`${baseUrl}&cursor=${encodeURIComponent(cursor)}`:baseUrl;
        const res=await handler(req('GET',url,who));
        assert.equal(res.status,200);
        const page=await res.json();
        pages++;
        for(const item of page.items)ids.push(item.id);
        if(page.nextCursor===null)break;
        assert.equal(page.items.length,20);
        assert.equal(page.nextCursor,page.items[page.items.length-1].id);
        cursor=page.nextCursor;
      }
      assert.ok(pages>=2,'Expected at least 2 pages');
      assert.equal(new Set(ids).size,ids.length,'Expected no duplicate IDs across pages');
      for(let i=1;i<ids.length;i++)assert.ok(ids[i]>ids[i-1],'Expected strictly ascending ID order');
      return ids;
    };

    // discover() multi-page pagination with case-insensitive city matching
    const expectedBiz=(await admin`SELECT b.id FROM hosting_private.businesses b JOIN hosting_private.profiles p ON p.business_id=b.id WHERE b.id LIKE 'idx-biz-%' AND b.verified AND p.published AND lower(b.city)='seedcity-01' AND b.capacity>=24 ORDER BY b.id`).map(r=>r.id);
    assert.ok(expectedBiz.length>20,'Expected >20 matching businesses in SeedCity-01');
    const dirIds=await collectPages('https://staging.invalid/api/hosting/v1/directory?city=sEeDcItY-01&guests=24&service=dropoff','seed-host');
    assert.deepEqual(dirIds,expectedBiz);

    // list(scope='host') multi-page pagination (includes host's drafts, excludes other hosts)
    const expectedHostReqs=(await admin`SELECT id FROM hosting_private.requests WHERE host_id=${seedHost}::uuid ORDER BY id`).map(r=>r.id);
    assert.equal(expectedHostReqs.length,50);
    const hostIds=await collectPages(root+'?scope=host','seed-host');
    assert.deepEqual(hostIds,expectedHostReqs);

    // list(scope='cook') multi-page pagination (excludes drafts and other businesses)
    const expectedCookReqs=(await admin`SELECT id FROM hosting_private.requests WHERE business_id='idx-biz-00001' AND status<>'draft' ORDER BY id`).map(r=>r.id);
    assert.equal(expectedCookReqs.length,40);
    const cookIds=await collectPages(root+'?scope=cook','seed-cook');
    assert.deepEqual(cookIds,expectedCookReqs);

    // Invalid cursor still rejected with 400
    assert.equal((await handler(req('GET',root+'?scope=host&cursor=not-a-uuid','seed-host'))).status,400);

    // Verify EXPLAIN (FORMAT JSON) uses targeted indexes with zero sequential scans
    const walkPlan=(node,out={nodes:[],indexes:new Set(),seqScans:[]})=>{
      out.nodes.push(node['Node Type']);
      if(node['Index Name'])out.indexes.add(node['Index Name']);
      if(node['Node Type']==='Seq Scan')out.seqScans.push(node['Relation Name']);
      for(const child of node.Plans??[])walkPlan(child,out);
      return out;
    };
    const explainAs=async(who,queryFn)=>runtime.begin('isolation level read committed read only',async tx=>{
      await tx`SELECT set_config('role','va_dunu_hosting_runtime',true),set_config('statement_timeout','5s',true),set_config('lock_timeout','2s',true),set_config('va_dunu.subject',${who},true)`;
      const [row]=await queryFn(tx);
      return walkPlan(row['QUERY PLAN'][0].Plan);
    });

    const discoverPlan=await explainAs(seedHost,tx=>tx`
      EXPLAIN (FORMAT JSON)
      SELECT b.id,p.display_name AS "displayName",b.city,b.capacity,b.livefire
      FROM hosting_private.businesses b
      JOIN hosting_private.profiles p ON p.business_id=b.id
      WHERE b.verified AND p.published AND b.city_lower=lower(${'SeedCity-01'}) AND b.capacity>=${24} AND (${'dropoff'}<>'livefire' OR b.livefire) AND b.id>${''}
      ORDER BY b.id LIMIT ${21}
    `);
    assert.deepEqual(discoverPlan.seqScans,[],'discover() must not sequential scan');
    assert.ok(discoverPlan.indexes.has('businesses_verified_city_id_idx'),'discover() must use businesses_verified_city_id_idx');

    const hostPlan=await explainAs(seedHost,tx=>tx`
      EXPLAIN (FORMAT JSON)
      SELECT r.id,r.business_id AS "cookId",r.city,r.guests,r.event_date::text AS "eventDate",r.service,r.status,r.version
      FROM hosting_private.requests r
      WHERE r.host_id=${seedHost}::uuid AND r.id>${'00000000-0000-0000-0000-000000000000'}::uuid
      ORDER BY r.id LIMIT ${21}
    `);
    assert.deepEqual(hostPlan.seqScans,[],'list(host) must not sequential scan');
    assert.ok(hostPlan.indexes.has('requests_host_id_idx'),'list(host) must use requests_host_id_idx');

    const cookPlan=await explainAs(seedCook,tx=>tx`
      EXPLAIN (FORMAT JSON)
      SELECT r.id,r.business_id AS "cookId",r.city,r.guests,r.event_date::text AS "eventDate",r.service,r.status,r.version
      FROM hosting_private.requests r
      JOIN hosting_private.memberships m ON m.business_id=r.business_id
      WHERE m.subject=${seedCook}::uuid AND m.active AND r.status<>'draft' AND r.id>${'00000000-0000-0000-0000-000000000000'}::uuid
      ORDER BY r.id LIMIT ${21}
    `);
    assert.deepEqual(cookPlan.seqScans,[],'list(cook) must not sequential scan');
    assert.ok(cookPlan.indexes.has('memberships_active_subject_business_idx'),'list(cook) must use memberships_active_subject_business_idx');
    assert.ok(cookPlan.indexes.has('requests_business_non_draft_id_idx'),'list(cook) must use requests_business_non_draft_id_idx');
  }finally{
    delete subjects['seed-host'];
    delete subjects['seed-cook'];
    await admin.unsafe(`
      DELETE FROM hosting_private.requests WHERE business_id LIKE 'idx-biz-%';
      DELETE FROM hosting_private.memberships WHERE business_id LIKE 'idx-biz-%';
      DELETE FROM hosting_private.profiles WHERE business_id LIKE 'idx-biz-%';
      DELETE FROM hosting_private.businesses WHERE id LIKE 'idx-biz-%';
    `);
  }
});

test('query-count budgets per endpoint and single-transaction qualification authorization',async()=>{
  let queries=0,txBegins=0;
  const wrapTx=tx=>new Proxy(tx,{
    apply(target,thisArg,args){queries++;return Reflect.apply(target,thisArg,args);},
    get(target,prop,receiver){
      const value=Reflect.get(target,prop,receiver);
      if(prop==='unsafe')return(...args)=>{queries++;return value.apply(target,args);};
      return value;
    }
  });
  const countedSql=new Proxy(runtime,{
    apply(target,thisArg,args){queries++;return Reflect.apply(target,thisArg,args);},
    get(target,prop,receiver){
      const value=Reflect.get(target,prop,receiver);
      if(prop==='begin')return(...args)=>{
        txBegins++;
        queries++;
        const fnIndex=typeof args[0]==='function'?0:1;
        const orig=args[fnIndex];
        args[fnIndex]=async tx=>{
          try{const res=await orig(wrapTx(tx));queries++;return res;}
          catch(err){queries++;throw err;}
        };
        return value.apply(target,args);
      };
      return value;
    }
  });
  const counted=createPostgresHostingService(countedSql,{verifyIdentity:async token=>subjects[token]?{subject:subjects[token]}:null,priceQuote:()=>({feesCents:5000,taxCents:2500})});
  const measure=async fn=>{queries=0;txBegins=0;const value=await fn();return {value,queries,txBegins};};

  const created=await measure(()=>counted.create('host',input,'budget-create-1'));
  assert.ok(created.queries<=8,`create used ${created.queries} queries (expected <= 8)`);
  assert.equal(created.txBegins,1);

  const submitted=await measure(()=>counted.act('host',created.value.id,{type:'submit'},0,'budget-submit-1'));
  assert.ok(submitted.queries<=8,`act(submit) used ${submitted.queries} queries (expected <= 8)`);

  const quoted=await measure(()=>counted.act('cook',created.value.id,quote,1,'budget-quote-1'));
  assert.ok(quoted.queries<=8,`act(quote) used ${quoted.queries} queries (expected <= 8)`);

  const accepted=await measure(()=>counted.act('host',created.value.id,{type:'accept',quoteRevision:1},2,'budget-accept-1'));
  assert.ok(accepted.queries<=8,`act(accept) used ${accepted.queries} queries (expected <= 8)`);

  const forDecline=await counted.create('host',input,'budget-create-2');
  await counted.act('host',forDecline.id,{type:'submit'},0,'budget-submit-2');
  const declined=await measure(()=>counted.act('cook',forDecline.id,{type:'decline'},1,'budget-decline-2'));
  assert.ok(declined.queries<=8,`act(decline) used ${declined.queries} queries (expected <= 8)`);

  const forCancel=await counted.create('host',input,'budget-create-3');
  const cancelled=await measure(()=>counted.act('host',forCancel.id,{type:'cancel'},0,'budget-cancel-3'));
  assert.ok(cancelled.queries<=8,`act(cancel) used ${cancelled.queries} queries (expected <= 8)`);

  const appRead=await measure(()=>counted.getApplication('host'));
  assert.ok(appRead.queries<=4,`getApplication used ${appRead.queries} queries (expected <= 4)`);

  const disc=await measure(()=>counted.discover('host',{city:'Washington DC',guests:24,service:'dropoff'}));
  assert.ok(disc.queries<=4,`discover used ${disc.queries} queries (expected <= 4)`);

  const listed=await measure(()=>counted.list('host','host'));
  assert.ok(listed.queries<=4,`list used ${listed.queries} queries (expected <= 4)`);

  const detail=await measure(()=>counted.read('host',created.value.id));
  assert.ok(detail.queries<=4,`read used ${detail.queries} queries (expected <= 4)`);

  // Verify transaction-scoped authorization executes inside the single endpoint transaction with runtime role active.
  let authAllowed=true;
  const authService=createPostgresHostingService(countedSql,{
    verifyIdentity:async token=>subjects[token]?{subject:subjects[token]}:null,
    authorizeTransaction:async(tx,who)=>{
      const [row]=await tx`SELECT current_user::text AS role, current_setting('va_dunu.subject',true) AS actor`;
      assert.equal(row.role,'va_dunu_hosting_runtime');
      assert.equal(row.actor,who);
      return authAllowed;
    },
    priceQuote:()=>({feesCents:5000,taxCents:2500})
  });
  const allowedRead=await measure(()=>authService.read('host',created.value.id));
  assert.equal(allowedRead.txBegins,1);
  assert.equal(allowedRead.value.id,created.value.id);

  authAllowed=false;
  queries=0;txBegins=0;
  await assert.rejects(authService.read('host',created.value.id),{code:'FORBIDDEN'});
  assert.equal(txBegins,1);
  // Uninvited callers submitting malformed inputs must always receive FORBIDDEN, never INVALID.
  await assert.rejects(authService.discover('host',null),{code:'FORBIDDEN'});
  await assert.rejects(authService.list('host','bad-scope','not-a-uuid'),{code:'FORBIDDEN'});
  await assert.rejects(authService.applyProfessional('host',null),{code:'FORBIDDEN'});
  await assert.rejects(authService.editProfessional('host',-1,null),{code:'FORBIDDEN'});
  await assert.rejects(authService.create('host',null,''),{code:'FORBIDDEN'});
  await assert.rejects(authService.act('host','not-a-uuid',null,-1,''),{code:'FORBIDDEN'});

  // DB permission/auth error inside authorizeTransaction must fail closed as FORBIDDEN.
  const failingAuthService=createPostgresHostingService(countedSql,{
    verifyIdentity:async token=>subjects[token]?{subject:subjects[token]}:null,
    authorizeTransaction:async()=>{const err=new Error('permission denied');err.code='42501';throw err;},
    priceQuote:()=>({feesCents:5000,taxCents:2500})
  });
  await assert.rejects(failingAuthService.discover('host',null),{code:'FORBIDDEN'});
});
