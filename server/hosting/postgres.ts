import type { ProfessionalApplication } from '../../packages/core/src/hosting/onboarding.ts';
import { hostingPage, HOSTING_PAGE_SIZE } from '../../packages/core/src/hosting/directory.ts';
import type { HostingBusinessCard, HostingRequestSummary, HostingPage } from '../../packages/core/src/hosting/directory.ts';
import { randomUUID } from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { createHostingRequest, transitionHostingRequest, HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import type { HostingActor, HostingAction, HostingRequest, HostingQuote } from '../../packages/core/src/hosting/request.ts';
import { requireRule, obj, str, int, digest, directoryInput, listInput, applicationInput } from './service.ts';
import type { HostingBoundary, HostingIdentity } from './service.ts';

type QuoteRow = {revision:number;subtotal_cents:string|number;fees_cents:string|number;tax_cents:string|number;total_cents:string|number;currency:'USD';inclusions:string;cancellation_terms:string;expires_at:Date|string};
type RequestRow = {id:string;host_id:string;business_id:string;city:string;guests:number;event_date:string;service:HostingRequest['service'];status:HostingRequest['status'];version:number;accepted_quote_revision:number|null;quotes:QuoteRow[]};
type ActLoadRow = RequestRow & {is_member:boolean;biz_city:string|null;biz_capacity:number|null;biz_livefire:boolean|null;biz_verified:boolean|null;profile_published:boolean|null;idem_fingerprint:string|null;idem_request_id:string|null;idem_response:HostingRequest|null;now_ms:string|number};
type Business = {city:string;capacity:number;livefire:boolean;verified:boolean;published:boolean|null};
export interface PostgresHostingBoundary extends HostingBoundary {
  authorizeTransaction?: (tx: TransactionSql, subject: string) => Promise<boolean>;
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requestId(value:unknown):string {
  const id=str(value,36);
  requireRule(UUID.test(id),'INVALID','Invalid request ID.');
  return id.toLowerCase();
}
function sqlError(e:unknown):{code?:string;constraint_name?:string}{
  return e && typeof e==='object'?e as {code?:string;constraint_name?:string}:{};
}
function projectRequest(r:RequestRow):HostingRequest {
  const history:HostingQuote[]=(r.quotes??[]).map(q=>({revision:q.revision,subtotalCents:Number(q.subtotal_cents),feesCents:Number(q.fees_cents),taxCents:Number(q.tax_cents),totalCents:Number(q.total_cents),currency:q.currency,inclusions:q.inclusions,cancellationTerms:q.cancellation_terms,expiresAt:new Date(q.expires_at).valueOf()}));
  return {id:r.id,hostId:r.host_id,cookId:r.business_id,city:r.city,guests:r.guests,eventDate:r.event_date,service:r.service,status:r.status,version:r.version,quotes:history,...(r.accepted_quote_revision===null?{}:{acceptedQuoteRevision:r.accepted_quote_revision})};
}

// Connection must use the dedicated non-owner login with permission to assume only
// va_dunu_hosting_runtime. Never give this pool to a browser or use service-role credentials.
// No route or deployed database connection is created by this module.
export function createPostgresHostingService(sql:Sql, boundary:PostgresHostingBoundary) {
  const newId=boundary.newId??randomUUID;
  async function subject(token:string):Promise<string>{
    requireRule(typeof token==='string'&&token.length>0,'FORBIDDEN','Authentication required.');
    let identity:HostingIdentity|null;
    try{identity=await boundary.verifyIdentity(token);}
    catch{throw new HostingRuleError('FORBIDDEN','Authentication unavailable.');}
    requireRule(identity&&typeof identity.subject==='string'&&UUID.test(identity.subject),'FORBIDDEN','Authentication required.');
    return identity.subject.toLowerCase();
  }
  async function setup(tx:TransactionSql, who:string):Promise<void>{
    await tx`SELECT set_config('role','va_dunu_hosting_runtime',true),set_config('statement_timeout','5s',true),set_config('lock_timeout','2s',true),set_config('va_dunu.subject',${who},true)`;
    if(boundary.authorizeTransaction){
      let allowed=false;
      try{allowed=await boundary.authorizeTransaction(tx,who);}
      catch{throw new HostingRuleError('FORBIDDEN','Authentication required.');}
      requireRule(allowed,'FORBIDDEN','Authentication required.');
    }
  }
  async function readOnly<T>(who:string, fn:(tx:TransactionSql)=>Promise<T>):Promise<T>{
    try{
      return await sql.begin('isolation level read committed read only',async tx=>{
        await setup(tx,who);
        return fn(tx);
      }) as T;
    }catch(e){
      const error=sqlError(e);
      if(error.code==='42501')throw new HostingRuleError('FORBIDDEN','Request unavailable.');
      throw e;
    }
  }
  async function atomic<T>(who:string, fn:(tx:TransactionSql)=>Promise<T>):Promise<T>{
    for(let attempt=0;attempt<3;attempt++){
      try{
        return await sql.begin('isolation level serializable',async tx=>{
          await setup(tx,who);
          return fn(tx);
        }) as T;
      }catch(e){
        const error=sqlError(e);
        const retry=error.code==='40001'||error.code==='40P01'||(error.code==='23505'&&(error.constraint_name==='idempotency_pkey'||error.constraint_name==='applications_applicant_key'));
        if(retry&&attempt<2)continue;
        if(retry)throw new HostingRuleError('STALE','Concurrent request; retry with the same key.');
        if(error.code==='42501')throw new HostingRuleError('FORBIDDEN','Request unavailable.');
        if(error.code==='23514'||error.code==='23503'||error.code==='23505')throw new HostingRuleError('TRANSITION','Database rejected this transition.');
        throw e;
      }
    }
    throw new HostingRuleError('STALE','Concurrent request.');
  }
  async function business(tx:TransactionSql,id:string,city:string,guests:number,service:HostingRequest['service'],newIntake=false){
    const [b]=await tx<Business[]>`SELECT b.city,b.capacity,b.livefire,b.verified,p.published FROM hosting_private.businesses b LEFT JOIN hosting_private.profiles p ON p.business_id=b.id AND p.published WHERE b.id=${id}`;
    requireRule(b?.verified&&b.city.toLowerCase()===city.toLowerCase()&&b.capacity>=guests&&(service!=='livefire'||b.livefire)&&(!newIntake||b.published===true),'FORBIDDEN','Business unavailable.');
  }
  async function load(tx:TransactionSql,id:string,lock=false):Promise<HostingRequest>{
    const rows=lock?
      await tx<RequestRow[]>`SELECT r.id,r.host_id,r.business_id,r.city,r.guests,r.event_date::text,r.service,r.status,r.version,r.accepted_quote_revision,coalesce((SELECT jsonb_agg(jsonb_build_object('revision',q.revision,'subtotal_cents',q.subtotal_cents,'fees_cents',q.fees_cents,'tax_cents',q.tax_cents,'total_cents',q.total_cents,'currency',q.currency,'inclusions',q.inclusions,'cancellation_terms',q.cancellation_terms,'expires_at',q.expires_at) ORDER BY q.revision) FROM hosting_private.quotes q WHERE q.request_id=r.id),'[]'::jsonb) AS quotes FROM hosting_private.requests r WHERE r.id=${id}::uuid FOR UPDATE OF r`:
      await tx<RequestRow[]>`SELECT r.id,r.host_id,r.business_id,r.city,r.guests,r.event_date::text,r.service,r.status,r.version,r.accepted_quote_revision,coalesce((SELECT jsonb_agg(jsonb_build_object('revision',q.revision,'subtotal_cents',q.subtotal_cents,'fees_cents',q.fees_cents,'tax_cents',q.tax_cents,'total_cents',q.total_cents,'currency',q.currency,'inclusions',q.inclusions,'cancellation_terms',q.cancellation_terms,'expires_at',q.expires_at) ORDER BY q.revision) FROM hosting_private.quotes q WHERE q.request_id=r.id),'[]'::jsonb) AS quotes FROM hosting_private.requests r WHERE r.id=${id}::uuid`;
    const r=rows[0];
    requireRule(r,'FORBIDDEN','Request unavailable.');
    return projectRequest(r);
  }
  async function replay(tx:TransactionSql,who:string,key:string,fingerprint:string,id?:string):Promise<HostingRequest|undefined>{
    const [saved]=await tx<{fingerprint:string;request_id:string;response:HostingRequest;readable:boolean}[]>`SELECT i.fingerprint,i.request_id,i.response,EXISTS(SELECT 1 FROM hosting_private.requests r WHERE r.id=i.request_id) AS readable FROM hosting_private.idempotency i WHERE i.subject=${who}::uuid AND i.key=${key}`;
    if(!saved)return undefined;
    requireRule(saved.fingerprint===fingerprint&&(!id||id===saved.request_id),'STALE','Idempotency key already used for another command.');
    requireRule(saved.readable,'FORBIDDEN','Request unavailable.');
    return saved.response;
  }
  async function record(tx:TransactionSql,r:HostingRequest,who:string,key:string,fingerprint:string,action:string){
    await tx`WITH a AS (INSERT INTO hosting_private.audit(request_id,version,subject,action) VALUES (${r.id}::uuid,${r.version},${who}::uuid,${action})) INSERT INTO hosting_private.idempotency(subject,key,fingerprint,request_id,response) VALUES (${who}::uuid,${key},${fingerprint},${r.id}::uuid,${tx.json(JSON.parse(JSON.stringify(r)))}::jsonb)`;
  }
  type ApplicationRow={id:string;displayName:string;city:string;capacity:number;livefire:boolean;specialty:string;status:ProfessionalApplication['status'];version:number;businessId:string|null;fingerprint:string};
  function projectApplication(row:ApplicationRow):ProfessionalApplication{
    const {id,displayName,city,capacity,livefire,specialty,status,version,businessId}=row;
    return {id,displayName,city,capacity,livefire,specialty,status,version,businessId,acknowledgesReview:true};
  }
  async function application(tx:TransactionSql,who:string){
    const [row]=await tx<ApplicationRow[]>`SELECT id,display_name AS "displayName",city,capacity,livefire,specialty,status,version,business_id AS "businessId",fingerprint FROM hosting_private.applications WHERE applicant=${who}::uuid`;
    return row;
  }
  return {
    async getApplication(token:string):Promise<ProfessionalApplication|null>{
      const who=await subject(token);
      return readOnly(who,async tx=>{const row=await application(tx,who);return row?projectApplication(row):null;});
    },
    async applyProfessional(token:string,raw:unknown):Promise<ProfessionalApplication>{
      const who=await subject(token);
      return atomic(who,async tx=>{
        const input=applicationInput(raw),fingerprint=digest(input);
        const existing=await application(tx,who);
        if(existing){requireRule(existing.fingerprint===fingerprint,'STALE','An application already exists.');return projectApplication(existing);}
        const r:ProfessionalApplication={...input,id:requestId(newId()),status:'submitted',version:0,businessId:null};
        await tx`INSERT INTO hosting_private.applications(id,applicant,display_name,city,capacity,livefire,specialty,fingerprint) VALUES (${r.id}::uuid,${who}::uuid,${r.displayName},${r.city},${r.capacity},${r.livefire},${r.specialty},${fingerprint})`;
        return r;
      });
    },
    async editProfessional(token:string,expectedVersion:unknown,raw:unknown):Promise<ProfessionalApplication>{
      const who=await subject(token);
      return atomic(who,async tx=>{
        const version=int(expectedVersion,0,2147483646),input=applicationInput(raw);
        const current=await application(tx,who);
        requireRule(current,'FORBIDDEN','Application unavailable.');
        requireRule(current.version===version,'STALE','Application changed; refresh.');
        requireRule(current.status==='submitted','TRANSITION','Applications can only be edited while awaiting review.');
        const changed=await tx`UPDATE hosting_private.applications SET display_name=${input.displayName},city=${input.city},capacity=${input.capacity},livefire=${input.livefire},specialty=${input.specialty},fingerprint=${digest(input)},version=${version+1} WHERE id=${current.id}::uuid AND applicant=${who}::uuid AND version=${version} AND status='submitted'`;
        requireRule(changed.count===1,'STALE','Application changed; refresh.');
        return {...projectApplication(current),...input,version:version+1};
      });
    },
    async discover(token:string,input:unknown):Promise<HostingPage<HostingBusinessCard>>{
      const who=await subject(token);
      return readOnly(who,async tx=>{
        const {city,guests,service,cursor}=directoryInput(input);
        const rows=await tx<HostingBusinessCard[]>`SELECT b.id,p.display_name AS "displayName",b.city,b.capacity,b.livefire FROM hosting_private.businesses b JOIN hosting_private.profiles p ON p.business_id=b.id WHERE b.verified AND p.published AND b.city_lower=lower(${city}) AND b.capacity>=${guests} AND (${service}<>'livefire' OR b.livefire) AND b.id>${cursor} ORDER BY b.id LIMIT ${HOSTING_PAGE_SIZE+1}`;
        return hostingPage(rows);
      });
    },
    async list(token:string,scopeInput:unknown,cursorInput?:unknown):Promise<HostingPage<HostingRequestSummary>>{
      const who=await subject(token);
      return readOnly(who,async tx=>{
        const {scope,cursor}=listInput(scopeInput,cursorInput);
        const afterId=cursor?requestId(cursor):'00000000-0000-0000-0000-000000000000';
        const rows=scope==='host'?
          await tx<HostingRequestSummary[]>`SELECT r.id,r.business_id AS "cookId",r.city,r.guests,r.event_date::text AS "eventDate",r.service,r.status,r.version FROM hosting_private.requests r WHERE r.host_id=${who}::uuid AND r.id>${afterId}::uuid ORDER BY r.id LIMIT ${HOSTING_PAGE_SIZE+1}`:
          await tx<HostingRequestSummary[]>`SELECT r.id,r.business_id AS "cookId",r.city,r.guests,r.event_date::text AS "eventDate",r.service,r.status,r.version FROM hosting_private.requests r JOIN hosting_private.memberships m ON m.business_id=r.business_id WHERE m.subject=${who}::uuid AND m.active AND r.status<>'draft' AND r.id>${afterId}::uuid ORDER BY r.id LIMIT ${HOSTING_PAGE_SIZE+1}`;
        return hostingPage(rows);
      });
    },
    async create(token:string,input:unknown,idempotencyKey:string):Promise<HostingRequest>{
      const who=await subject(token);
      return atomic(who,async tx=>{
        const p=obj(input,['cookId','city','guests','eventDate','service']);
        const cookId=str(p.cookId,128),city=str(p.city,128),guests=int(p.guests,1,500),eventDate=str(p.eventDate,10);
        requireRule(p.service==='dropoff'||p.service==='livefire','INVALID','Unsupported service.');
        const service=p.service as HostingRequest['service'];
        const key=str(idempotencyKey,128),fingerprint=digest(['create',cookId,city,guests,eventDate,service]);
        const saved=await replay(tx,who,key,fingerprint);
        if(saved)return saved;
        await business(tx,cookId,city,guests,service,true);
        const r=createHostingRequest({id:requestId(newId()),hostId:who,cookId,city,guests,eventDate,service},{role:'host',id:who});
        await tx`INSERT INTO hosting_private.requests(id,host_id,business_id,city,guests,event_date,service) VALUES (${r.id}::uuid,${who}::uuid,${cookId},${city},${guests},${eventDate}::date,${service})`;
        await record(tx,r,who,key,fingerprint,'create');
        return r;
      });
    },
    async read(token:string,id:string):Promise<HostingRequest>{
      const who=await subject(token);
      return readOnly(who,tx=>load(tx,requestId(id)));
    },
    async act(token:string,request:string,raw:unknown,expected:number,idempotencyKey:string):Promise<HostingRequest>{
      const who=await subject(token);
      return atomic(who,async tx=>{
        const id=requestId(request),version=int(expected,0,2147483646),key=str(idempotencyKey,128);
        const type=obj(raw,['type','quote','quoteRevision']).type;
        requireRule(type==='submit'||type==='quote'||type==='accept'||type==='decline'||type==='cancel','INVALID','Unsupported action.');
        const command=obj(raw,type==='quote'?['type','quote']:type==='accept'?['type','quoteRevision']:['type']);
        const q=type==='quote'?obj(command.quote,['subtotalCents','inclusions','cancellationTerms','expiresAt']):undefined;
        const proposal=q?{subtotalCents:int(q.subtotalCents,1,100000000),inclusions:str(q.inclusions,4000),cancellationTerms:str(q.cancellationTerms,4000),expiresAt:int(q.expiresAt,1,8640000000000000)}:undefined;
        const revision=type==='accept'?int(command.quoteRevision,1,2147483647):undefined;
        const fingerprint=digest(['act',id,version,type,proposal,revision]);
        const [row]=await tx<ActLoadRow[]>`SELECT r.id,r.host_id,r.business_id,r.city,r.guests,r.event_date::text,r.service,r.status,r.version,r.accepted_quote_revision,coalesce((SELECT jsonb_agg(jsonb_build_object('revision',q.revision,'subtotal_cents',q.subtotal_cents,'fees_cents',q.fees_cents,'tax_cents',q.tax_cents,'total_cents',q.total_cents,'currency',q.currency,'inclusions',q.inclusions,'cancellation_terms',q.cancellation_terms,'expires_at',q.expires_at) ORDER BY q.revision) FROM hosting_private.quotes q WHERE q.request_id=r.id),'[]'::jsonb) AS quotes,EXISTS(SELECT 1 FROM hosting_private.memberships m WHERE m.business_id=r.business_id AND m.subject=${who}::uuid AND m.active) AS is_member,b.city AS biz_city,b.capacity AS biz_capacity,b.livefire AS biz_livefire,b.verified AS biz_verified,p.published AS profile_published,i.fingerprint AS idem_fingerprint,i.request_id AS idem_request_id,i.response AS idem_response,floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS now_ms FROM hosting_private.requests r LEFT JOIN hosting_private.businesses b ON b.id=r.business_id LEFT JOIN hosting_private.profiles p ON p.business_id=r.business_id AND p.published LEFT JOIN hosting_private.idempotency i ON i.subject=${who}::uuid AND i.key=${key} WHERE r.id=${id}::uuid FOR UPDATE OF r`;
        requireRule(row,'FORBIDDEN','Request unavailable.');
        const current=projectRequest(row);
        const isCook=type==='quote'||type==='decline';
        requireRule(isCook?current.status!=='draft'&&row.is_member:current.hostId===who,'FORBIDDEN','Request unavailable.');
        const bizEligible=Boolean(row.biz_verified&&row.biz_city?.toLowerCase()===current.city.toLowerCase()&&(row.biz_capacity??0)>=current.guests&&(current.service!=='livefire'||row.biz_livefire));
        if(type==='quote'||type==='accept')requireRule(bizEligible,'FORBIDDEN','Business unavailable.');
        if(row.idem_fingerprint!==null){
          requireRule(row.idem_fingerprint===fingerprint&&id===row.idem_request_id,'STALE','Idempotency key already used for another command.');
          return row.idem_response as HostingRequest;
        }
        if(type==='submit')requireRule(bizEligible&&row.profile_published===true,'FORBIDDEN','Business unavailable.');
        const actor:HostingActor=isCook?{role:'cook',id:current.cookId}:{role:'host',id:who};
        let action:HostingAction;
        if(type==='quote'&&proposal){
          const price=boundary.priceQuote({subtotalCents:proposal.subtotalCents,city:current.city,guests:current.guests});
          action={type:'quote',quote:{...proposal,feesCents:price.feesCents,taxCents:price.taxCents,currency:'USD'}};
        }else if(type==='accept'&&revision!==undefined)action={type:'accept',quoteRevision:revision};
        else if(type==='submit'||type==='decline'||type==='cancel')action={type};
        else throw new HostingRuleError('INVALID','Invalid action.');
        const next=transitionHostingRequest(current,actor,action,version,Number(row.now_ms));
        if(type==='quote'){
          const quote=next.quotes[next.quotes.length-1];
          await tx`INSERT INTO hosting_private.quotes(request_id,revision,subtotal_cents,fees_cents,tax_cents,currency,inclusions,cancellation_terms,expires_at) VALUES (${id}::uuid,${quote.revision},${quote.subtotalCents},${quote.feesCents},${quote.taxCents},${quote.currency},${quote.inclusions},${quote.cancellationTerms},${new Date(quote.expiresAt).toISOString()}::timestamptz)`;
        }
        const changed=await tx`UPDATE hosting_private.requests SET status=${next.status},version=${next.version},accepted_quote_revision=${next.acceptedQuoteRevision??null} WHERE id=${id}::uuid AND version=${version} RETURNING id`;
        requireRule(changed.length===1,'STALE','Request changed; reload before continuing.');
        await record(tx,next,who,key,fingerprint,type);
        return next;
      });
    }
  };
}
