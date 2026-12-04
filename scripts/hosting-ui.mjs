import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Explicit local-only entry point; never imported by the public app or deployment.
const port=4178,origin='http://127.0.0.1:'+port;
let handler,amendment,booking,followup;
const amendmentsEnabled=process.env.VA_DUNU_PROFILE_AMENDMENT_QUALIFICATION==='true';
const bookingsEnabled=process.env.VA_DUNU_BOOKING_QUALIFICATION==='true';
const planningEnabled=process.env.VA_DUNU_PLANNING_MENU_QUALIFICATION==='true';
// Do not share a dependency optimization cache between isolated checkouts or
// between the default-off and explicitly enabled browser test processes.
const cacheDir=mkdtempSync(join(tmpdir(),'va-dunu-hosting-vite-'));
const vite=await createServer({configFile:false,cacheDir,define:{__VA_DUNU_LOCAL_AMENDMENT__:JSON.stringify(amendmentsEnabled),__VA_DUNU_LOCAL_BOOKING__:JSON.stringify(bookingsEnabled),__VA_DUNU_LOCAL_PLANNING__:JSON.stringify(planningEnabled)},plugins:[react(),{
  name:'local-hosting-qualification',
  configureServer(server){
    // Register before Vite's HTML/404 middleware.
    server.middlewares.use(async(req,res,next)=>{
      if(!req.url?.startsWith('/api/hosting/v1/'))return next();
      // Allow only the explicitly enabled local Expo web dev origin (no LAN origins).
      const expoOrigin=process.env.VA_DUNU_NATIVE_QUALIFICATION==='true'?'http://127.0.0.1:8081':null;
      const allowedOrigin=req.headers.origin===origin||!!expoOrigin&&req.headers.origin===expoOrigin;
      if(req.headers.host!=='127.0.0.1:'+port||(req.headers.origin&&!allowedOrigin)){
        res.writeHead(403);res.end();return;
      }
      if(req.headers.origin&&allowedOrigin){res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, Idempotency-Key, Accept');}
      if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
      if(!handler){res.writeHead(503);res.end();return;}
      try{
        const method=req.method||'GET';
        const headers=new Headers();
        for(const [key,value] of Object.entries(req.headers))if(typeof value==='string')headers.set(key,value);
        const request=new Request(origin+req.url,{method,headers,...(method==='GET'||method==='HEAD'?{}:{body:Readable.toWeb(req),duplex:'half'})});
        const response=await amendment?.(request)??await booking?.(request)??await followup?.(request)??await handler(request);
        res.writeHead(response.status,Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
      }catch{res.writeHead(503);res.end();}
    });
  }
}],server:{host:'127.0.0.1',port,strictPort:true,cors:false},appType:'mpa'});
const {initializeHostingRepository,createHostingService}=await vite.ssrLoadModule('/server/hosting/service.ts');
const {createHostingRequestHandler}=await vite.ssrLoadModule('/server/hosting/http.ts');
const db=new DatabaseSync(':memory:');
initializeHostingRepository(db);
db.prepare('INSERT INTO hosting_businesses VALUES (?,?,?,?,?)').run('qualification-business','Washington DC',100,1,1);
db.prepare('INSERT INTO hosting_profiles VALUES (?,?,?)').run('qualification-business','Sample — Accra Table Kitchen',1);
db.exec("INSERT INTO hosting_businesses VALUES ('qualification-dropoff','Washington DC',30,0,1),('qualification-hidden','Washington DC',100,1,1),('qualification-unverified','Washington DC',100,1,0); INSERT INTO hosting_profiles VALUES ('qualification-dropoff','Sample — Coast & Spice',1),('qualification-hidden','Hidden example',0),('qualification-unverified','Unverified example',1)");
db.prepare('INSERT INTO hosting_memberships VALUES (?,?,?)').run('qualification-business','qualification-cook',1);
const identities={'fixture-host':'qualification-host','fixture-cook':'qualification-cook','fixture-applicant':'qualification-applicant'};
const service=createHostingService(db,{allowPlanningMenu:planningEnabled,verifyIdentity:async token=>Object.hasOwn(identities,token)?{subject:identities[token]}:null,priceQuote:({subtotalCents})=>({feesCents:Math.round(subtotalCents*0.1),taxCents:Math.round(subtotalCents*0.06)})});
handler=createHostingRequestHandler(service,{enabled:true});
if(amendmentsEnabled){
  const {createAmendmentFixture}=await vite.ssrLoadModule('/qualification/hosting/profile-amendment-fixture.ts');
  amendment=createAmendmentFixture(db);
}
if(bookingsEnabled){
  const {createServiceLifecycleFixture}=await vite.ssrLoadModule('/qualification/hosting/service-lifecycle-fixture.ts');
  booking=createServiceLifecycleFixture(db,service);
  const {createServiceFollowupFixture}=await vite.ssrLoadModule('/qualification/hosting/service-followup-fixture.ts');
  followup=createServiceFollowupFixture(db,service);
}
await vite.listen();
console.log('Local synthetic workspace: '+origin+'/qualification/hosting/');
async function stop(){await vite.close();db.close();rmSync(cacheDir,{recursive:true,force:true});process.exit(0);}
process.once('SIGINT',stop);process.once('SIGTERM',stop);
