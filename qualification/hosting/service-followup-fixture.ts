import type { DatabaseSync } from 'node:sqlite';
import { createSyntheticReview, moderateSyntheticReview, repeatServiceDraftInput, syntheticReviewView, type ServiceReview } from '../../packages/core/src/hosting/service-followup.ts';
import type { QualifiedService, ServiceActor } from '../../packages/core/src/hosting/service-lifecycle.ts';
import { HostingRuleError, type HostingRequest } from '../../packages/core/src/hosting/request.ts';

type Service = {
  read(token:string,id:string):Promise<HostingRequest>;
  create(token:string,input:unknown,key:string):Promise<HostingRequest>;
};
const path=/^\/api\/hosting\/v1\/qualification\/service\/([0-9a-f-]{36})\/(review|moderate-review|repeat)$/;
const subjects=new Map([['fixture-host','qualification-host'],['fixture-cook','qualification-cook']]);
const respond=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
async function payload(req:Request){
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw new HostingRuleError('INVALID','JSON required.');
  const reader=req.body?.getReader();
  if(!reader)throw new HostingRuleError('INVALID','JSON required.');
  try{
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0,text='';
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>2048){await reader.cancel();throw new Error('length');}
      text+=decoder.decode(value,{stream:true});
    }
    const object:unknown=JSON.parse(text+decoder.decode());
    if(!object||typeof object!=='object'||Array.isArray(object))throw new Error('object');
    return object as Record<string,unknown>;
  }catch{throw new HostingRuleError('INVALID','Invalid synthetic request.');}
  finally{reader.releaseLock();}
}
export function createServiceFollowupFixture(db:DatabaseSync,service:Service){
  db.exec('CREATE TABLE qualification_service_reviews (service_id TEXT PRIMARY KEY REFERENCES qualification_services(request_id),revision INTEGER NOT NULL,payload TEXT NOT NULL)');
  const loadState=(id:string)=>{
    const stored=db.prepare('SELECT payload FROM qualification_services WHERE request_id=?').get(id);
    return stored?JSON.parse(String(stored.payload)) as QualifiedService:null;
  };
  const loadReview=(id:string)=>{
    const stored=db.prepare('SELECT payload FROM qualification_service_reviews WHERE service_id=?').get(id);
    return stored?JSON.parse(String(stored.payload)) as ServiceReview:null;
  };
  return async(req:Request):Promise<Response|null>=>{
    const url=new URL(req.url),m=path.exec(url.pathname);
    if(!m)return null;
    const [,id,kind]=m;
    const token=/^Bearer ([a-z-]+)$/.exec(req.headers.get('authorization')??'')?.[1];
    if(!token)return respond(401,{error:'Authentication required.'});
    const operator=kind==='moderate-review';
    const subject=subjects.get(token);
    if(operator?token!=='fixture-service-review-operator':!subject)return respond(403,{error:'Service unavailable.'});
    if(url.search)return respond(400,{error:'Invalid query.'});
    if(req.method!=='POST'&&(kind!=='review'||req.method!=='GET'))return respond(405,{error:'Unsupported action.'});
    try {
      const request=operator?null:await service.read(token,id);
      const actor:ServiceActor={role:request?.hostId===subject?'host':'cook',subject:subject??''};
      if(req.method==='GET')return respond(200,syntheticReviewView(loadReview(id),actor));
      const input=await payload(req);
      const exact=(...keys:string[])=>Object.keys(input).sort().join(',')===keys.sort().join(',');
      const booking=loadState(id);
      if(!booking)throw new HostingRuleError('TRANSITION','Service completion is required.');
      if(kind==='repeat'){
        const key=req.headers.get('idempotency-key');
        if(!request||!key||!/^[A-Za-z0-9_-]{1,80}$/.test(key)||!exact('date','expectedRevision')||typeof input.date!=='string'||typeof input.expectedRevision!=='number')
          throw new HostingRuleError('INVALID','A new date and command reference are required.');
        const draft=await service.create(token,repeatServiceDraftInput(booking,actor,input.date,new Date().toISOString().slice(0,10),input.expectedRevision,request.city),'repeat-'+id+'-'+key);
        return respond(201,{requestId:draft.id,status:draft.status});
      }
      db.exec('BEGIN IMMEDIATE');
      try{
        const existing=loadReview(id);
        let next:ServiceReview;
        if(operator){
          if(!existing)throw new HostingRuleError('FORBIDDEN','Review is unavailable.');
          if(!exact('decision','expectedRevision','reference')||(input.decision!=='approved'&&input.decision!=='rejected')||typeof input.reference!=='string'||typeof input.expectedRevision!=='number')
            throw new HostingRuleError('INVALID','Invalid moderation.');
          next=moderateSyntheticReview(existing,{kind:'moderator',subject:'qualification-independent-reviewer'},input.decision,input.reference,input.expectedRevision);
          const changed=db.prepare('UPDATE qualification_service_reviews SET revision=?,payload=? WHERE service_id=? AND revision=?').run(next.revision,JSON.stringify(next),id,existing.revision);
          if(changed.changes!==1)throw new HostingRuleError('STALE','Review version changed.');
        }else{
          if(!exact('rating','note')||typeof input.rating!=='number'||typeof input.note!=='string')
            throw new HostingRuleError('INVALID','Rating and synthetic note required.');
          next=createSyntheticReview(booking,actor,input.rating,input.note);
          if(existing)throw new HostingRuleError('TRANSITION','This service already has a review.');
          db.prepare('INSERT INTO qualification_service_reviews VALUES (?,?,?)').run(id,next.revision,JSON.stringify(next));
        }
        db.exec('COMMIT');
        return operator?respond(200,{status:next.status,revision:next.revision}):respond(201,syntheticReviewView(next,actor));
      }catch(error){db.exec('ROLLBACK');throw error;}
    }catch(error){
      if(error instanceof HostingRuleError)return respond(error.code==='FORBIDDEN'?403:error.code==='INVALID'?400:409,{error:error.code==='FORBIDDEN'?'Service unavailable.':error.message});
      return respond(503,{error:'Follow-up unavailable.'});
    }
  };
}
