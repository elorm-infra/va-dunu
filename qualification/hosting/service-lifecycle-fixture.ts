import type { DatabaseSync } from 'node:sqlite';
import { advanceSyntheticService, confirmSyntheticService, serviceQualificationView, type QualifiedService, type ServiceActor, type ServiceCommand } from '../../packages/core/src/hosting/service-lifecycle.ts';
import { HostingRuleError, type HostingRequest } from '../../packages/core/src/hosting/request.ts';
import { digest } from '../../server/hosting/service.ts';

type FixtureService = { read(token: string, requestId: string): Promise<HostingRequest> };
const path = /^\/api\/hosting\/v1\/qualification\/service\/([0-9a-f-]{36})$/;
const tokenSubjects = new Map([['fixture-host','qualification-host'],['fixture-cook','qualification-cook']]);

export function createServiceLifecycleFixture(db: DatabaseSync, service: FixtureService) {
  db.exec(`
    CREATE TABLE qualification_services (request_id TEXT PRIMARY KEY REFERENCES hosting_requests(id), revision INTEGER NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE qualification_service_commands (actor TEXT NOT NULL, command_key TEXT NOT NULL, fingerprint TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(actor,command_key));
  `);
  const load = db.prepare('SELECT payload FROM qualification_services WHERE request_id=?');
  const receipt = db.prepare('SELECT * FROM qualification_service_commands WHERE actor=? AND command_key=?');
  const ok=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
  const fail=(status:number,error:string)=>ok(status,{error});
  return async (req: Request): Promise<Response|null> => {
    const url=new URL(req.url),match=path.exec(url.pathname);
    if(!match)return null;
    if(url.search)return fail(400,'Invalid query.');
    if(req.method!=='GET'&&req.method!=='POST')return fail(405,'Method not allowed.');
    const token=/^Bearer ([a-z-]+)$/.exec(req.headers.get('authorization')??'')?.[1];
    if(!token)return fail(401,'Authentication required.');
    const subject=tokenSubjects.get(token);
    if(!subject)return fail(403,'Service unavailable.');
    try {
      const request=await service.read(token,match[1]); // Authoritatively checks the request and active cook membership.
      const actor:ServiceActor={role:request.hostId===subject?'host':'cook',subject};
      if(req.method==='GET'){
        const previous=load.get(request.id);
        return ok(200,{service:previous?serviceQualificationView(JSON.parse(String(previous.payload)) as QualifiedService):null});
      }
      const key=req.headers.get('idempotency-key')??'';
      if(!/^[a-zA-Z0-9_-]{1,100}$/.test(key)||req.headers.get('content-type')?.split(';')[0]!=='application/json')return fail(400,'Expected a versioned synthetic command.');
      // The surrounding fixture is loopback-only. Even there, cap body size.
      const stream=req.body?.getReader();
      if(!stream)return fail(400,'Expected JSON.');
      let input:Record<string, unknown>;
      try {
        const decoder=new TextDecoder('utf-8',{fatal:true});
        let bytes=0,text='';
        for(;;){
          const {value,done}=await stream.read();
          if(done)break;
          bytes+=value.byteLength;
          if(bytes>4096){await stream.cancel();return fail(413,'Command is too large.');}
          text+=decoder.decode(value,{stream:true});
        }
        input=JSON.parse(text+decoder.decode());
        if(!input||typeof input!=='object'||Array.isArray(input))return fail(400,'Expected JSON.');
      } catch {return fail(400,'Expected JSON.');}
      finally {stream.releaseLock();}
      const type=input.type;
      const version=type==='confirm'?input.quoteRevision:input.expectedRevision;
      if(typeof input.evidenceReference!=='string'||typeof version!=='number'||!Number.isSafeInteger(version)||version<0||
        Object.keys(input).sort().join(',')!==(type==='confirm'?'evidenceReference,quoteRevision,type':'evidenceReference,expectedRevision,type')||
        !['confirm','prepare','handoff','complete','cancel'].includes(String(type)))return fail(400,'Invalid synthetic command.');
      const fingerprint=digest([request.id,type,version,input.evidenceReference]);
      db.exec('BEGIN IMMEDIATE');
      try {
        const replay=receipt.get(actor.subject,key);
        if(replay){
          if(replay.fingerprint!==fingerprint)throw new HostingRuleError('STALE','Command reference was already used.');
          db.exec('COMMIT');
          return ok(200,JSON.parse(String(replay.response)));
        }
        const now=Date.now(), previous=load.get(request.id);
        let next:QualifiedService;
        if(type==='confirm'){
          if(previous)throw new HostingRuleError('TRANSITION','This accepted quote already has a service fixture.');
          next=confirmSyntheticService(request,actor,version,input.evidenceReference,now);
          db.prepare('INSERT INTO qualification_services VALUES (?,?,?)').run(request.id,next.revision,JSON.stringify(next));
        }else{
          if(!previous)throw new HostingRuleError('TRANSITION','Confirm the accepted quote first.');
          const old=JSON.parse(String(previous.payload)) as QualifiedService;
          next=advanceSyntheticService(old,actor,actor.role==='cook'?request.cookId:null,{type:type as ServiceCommand['type'],evidenceReference:input.evidenceReference},version,now);
          const update=db.prepare('UPDATE qualification_services SET revision=?,payload=? WHERE request_id=? AND revision=?').run(next.revision,JSON.stringify(next),request.id,version);
          if(update.changes!==1)throw new HostingRuleError('STALE','Service status changed.');
        }
        const response={service:serviceQualificationView(next)};
        db.prepare('INSERT INTO qualification_service_commands VALUES (?,?,?,?)').run(actor.subject,key,fingerprint,JSON.stringify(response));
        db.exec('COMMIT');
        return ok(200,response);
      }catch(err){db.exec('ROLLBACK');throw err;}
    }catch(err){
      if(err instanceof HostingRuleError)return fail(err.code==='FORBIDDEN'?403:err.code==='INVALID'?400:409,err.code==='FORBIDDEN'?'Service unavailable.':err.message);
      return fail(503,'Service qualification is unavailable.');
    }
  };
}
