import type { ProfessionalApplication } from '../../packages/core/src/hosting/onboarding.ts';
import { hostingPage, HOSTING_PAGE_SIZE } from '../../packages/core/src/hosting/directory.ts';
import type { HostingBusinessCard, HostingRequestSummary, HostingPage } from '../../packages/core/src/hosting/directory.ts';
import { randomUUID } from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { createHostingRequest, transitionHostingRequest } from '../../packages/core/src/hosting/request.ts';
import type { HostingActor, HostingRequest, HostingQuote } from '../../packages/core/src/hosting/request.ts';
import { requireRule, int, digest, directoryInput, listInput, applicationInput } from './service.ts';
import type { HostingBoundary } from './service.ts';
import { parseCreateCommand, parseActCommand, buildHostingAction, POSTGRES_ACT_BOUNDS } from './commands.ts';
import { requireUuid, verifyUuidIdentity, runPostgresTransaction } from './postgres-tx.ts';

type RequestRow = {id:string;host_id:string;business_id:string;city:string;guests:number;event_date:string;service:HostingRequest['service'];status:HostingRequest['status'];version:number;accepted_quote_revision:number|null};
type QuoteRow = {revision:number;subtotal_cents:string|number;fees_cents:string|number;tax_cents:string|number;total_cents:string|number;currency:'USD';inclusions:string;cancellation_terms:string;expires_at:Date|string};
type Business = {city:string;capacity:number;livefire:boolean;verified:boolean};
function requestId(value:unknown):string {
  return requireUuid(value,'Invalid request ID.',{trim:true});
}

// Connection must use the dedicated non-owner login with permission to assume only
// va_dunu_hosting_runtime. Never give this pool to a browser or use service-role credentials.
// No route or deployed database connection is created by this module.
export function createPostgresHostingService(sql:Sql, boundary:HostingBoundary) {
  const newId=boundary.newId??randomUUID;
  function subject(token:string):Promise<string>{
    return verifyUuidIdentity(boundary.verifyIdentity,token,{deniedMessage:'Authentication required.',unavailableMessage:'Authentication unavailable.'});
  }
  function atomic<T>(who:string, fn:(tx:TransactionSql)=>Promise<T>):Promise<T>{
    return runPostgresTransaction(sql,{
      role:'runtime',
      subject:who,
      serializable:true,
      maxAttempts:3,
      shouldRetry:error=>error.code==='40001'||error.code==='40P01'||(error.code==='23505'&&(error.constraint_name==='idempotency_pkey'||error.constraint_name==='applications_applicant_key')),
      retryExhaustedMessage:'Concurrent request; retry with the same key.',
      sqlStateErrors:{forbidden:'Request unavailable.',transition:'Database rejected this transition.'},
    },fn);
  }
  async function business(tx:TransactionSql,id:string,city:string,guests:number,service:HostingRequest['service'],newIntake=false){
    const [b]=await tx<Business[]>`SELECT city,capacity,livefire,verified FROM hosting_private.businesses WHERE id=${id}`;
    requireRule(b?.verified&&b.city.toLowerCase()===city.toLowerCase()&&b.capacity>=guests&&(service!=='livefire'||b.livefire),'FORBIDDEN','Business unavailable.');
    if(newIntake){
      const [listing]=await tx`SELECT 1 FROM hosting_private.profiles WHERE business_id=${id} AND published`;
      requireRule(listing,'FORBIDDEN','Business unavailable.');
    }
  }
  async function member(tx:TransactionSql,businessId:string,who:string):Promise<boolean>{
    const rows=await tx`SELECT 1 FROM hosting_private.memberships WHERE business_id=${businessId} AND subject=${who}::uuid AND active`;
    return rows.length===1;
  }
  async function load(tx:TransactionSql,id:string,lock=false):Promise<HostingRequest>{
    const rows=lock?
      await tx<RequestRow[]>`SELECT id,host_id,business_id,city,guests,event_date::text,service,status,version,accepted_quote_revision FROM hosting_private.requests WHERE id=${id}::uuid FOR UPDATE`:
      await tx<RequestRow[]>`SELECT id,host_id,business_id,city,guests,event_date::text,service,status,version,accepted_quote_revision FROM hosting_private.requests WHERE id=${id}::uuid`;
    const r=rows[0];
    requireRule(r,'FORBIDDEN','Request unavailable.');
    const quotes=await tx<QuoteRow[]>`SELECT revision,subtotal_cents,fees_cents,tax_cents,total_cents,currency,inclusions,cancellation_terms,expires_at FROM hosting_private.quotes WHERE request_id=${id}::uuid ORDER BY revision`;
    const history:HostingQuote[]=quotes.map(q=>({revision:q.revision,subtotalCents:Number(q.subtotal_cents),feesCents:Number(q.fees_cents),taxCents:Number(q.tax_cents),totalCents:Number(q.total_cents),currency:q.currency,inclusions:q.inclusions,cancellationTerms:q.cancellation_terms,expiresAt:new Date(q.expires_at).valueOf()}));
    return {id:r.id,hostId:r.host_id,cookId:r.business_id,city:r.city,guests:r.guests,eventDate:r.event_date,service:r.service,status:r.status,version:r.version,quotes:history,...(r.accepted_quote_revision===null?{}:{acceptedQuoteRevision:r.accepted_quote_revision})};
  }
  async function replay(tx:TransactionSql,who:string,key:string,fingerprint:string,id?:string):Promise<HostingRequest|undefined>{
    const [saved]=await tx<{fingerprint:string;request_id:string;response:HostingRequest}[]>`SELECT fingerprint,request_id,response FROM hosting_private.idempotency WHERE subject=${who}::uuid AND key=${key}`;
    if(!saved)return undefined;
    requireRule(saved.fingerprint===fingerprint&&(!id||id===saved.request_id),'STALE','Idempotency key already used for another command.');
    await load(tx,saved.request_id);
    return saved.response;
  }
  async function record(tx:TransactionSql,r:HostingRequest,who:string,key:string,fingerprint:string,action:string){
    await tx`INSERT INTO hosting_private.audit(request_id,version,subject,action) VALUES (${r.id}::uuid,${r.version},${who}::uuid,${action})`;
    await tx`INSERT INTO hosting_private.idempotency(subject,key,fingerprint,request_id,response) VALUES (${who}::uuid,${key},${fingerprint},${r.id}::uuid,${tx.json(JSON.parse(JSON.stringify(r)))}::jsonb)`;
  }
  async function dbClock(tx:TransactionSql):Promise<number>{
    const [row]=await tx<{now_ms:string|number}[]>`SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS now_ms`;
    return Number(row.now_ms);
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
      return atomic(who,async tx=>{const row=await application(tx,who);return row?projectApplication(row):null;});
    },
    async applyProfessional(token:string,raw:unknown):Promise<ProfessionalApplication>{
      const who=await subject(token),input=applicationInput(raw),fingerprint=digest(input);
      return atomic(who,async tx=>{
        const existing=await application(tx,who);
        if(existing){requireRule(existing.fingerprint===fingerprint,'STALE','An application already exists.');return projectApplication(existing);}
        const r:ProfessionalApplication={...input,id:requestId(newId()),status:'submitted',version:0,businessId:null};
        await tx`INSERT INTO hosting_private.applications(id,applicant,display_name,city,capacity,livefire,specialty,fingerprint) VALUES (${r.id}::uuid,${who}::uuid,${r.displayName},${r.city},${r.capacity},${r.livefire},${r.specialty},${fingerprint})`;
        return r;
      });
    },
    async editProfessional(token:string,expectedVersion:unknown,raw:unknown):Promise<ProfessionalApplication>{
      const who=await subject(token),version=int(expectedVersion,0,2147483646),input=applicationInput(raw);
      return atomic(who,async tx=>{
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
      const who=await subject(token),{city,guests,service,cursor}=directoryInput(input);
      return atomic(who,async tx=>{
        const rows=await tx<HostingBusinessCard[]>`SELECT b.id,p.display_name AS "displayName",b.city,b.capacity,b.livefire FROM hosting_private.businesses b JOIN hosting_private.profiles p ON p.business_id=b.id WHERE b.verified AND p.published AND lower(b.city)=lower(${city}) AND b.capacity>=${guests} AND (${service}<>'livefire' OR b.livefire) AND b.id>${cursor} ORDER BY b.id LIMIT ${HOSTING_PAGE_SIZE+1}`;
        return hostingPage(rows);
      });
    },
    async list(token:string,scopeInput:unknown,cursorInput?:unknown):Promise<HostingPage<HostingRequestSummary>>{
      const who=await subject(token),{scope,cursor}=listInput(scopeInput,cursorInput);
      if(cursor)requestId(cursor);
      return atomic(who,async tx=>{
        const rows=await tx<HostingRequestSummary[]>`SELECT r.id,r.business_id AS "cookId",r.city,r.guests,r.event_date::text AS "eventDate",r.service,r.status,r.version FROM hosting_private.requests r WHERE r.id>coalesce(nullif(${cursor},'')::uuid,'00000000-0000-0000-0000-000000000000'::uuid) AND ((${scope}='host' AND r.host_id=${who}::uuid) OR (${scope}='cook' AND r.status<>'draft' AND EXISTS (SELECT 1 FROM hosting_private.memberships m WHERE m.business_id=r.business_id AND m.subject=${who}::uuid))) ORDER BY r.id LIMIT ${HOSTING_PAGE_SIZE+1}`;
        return hostingPage(rows);
      });
    },
    async create(token:string,input:unknown,idempotencyKey:string):Promise<HostingRequest>{
      const who=await subject(token);
      const {cookId,city,guests,eventDate,service,key,fingerprint}=parseCreateCommand(input,idempotencyKey);
      return atomic(who,async tx=>{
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
      return atomic(who,tx=>load(tx,requestId(id)));
    },
    async act(token:string,request:string,raw:unknown,expected:number,idempotencyKey:string):Promise<HostingRequest>{
      const who=await subject(token),id=requestId(request);
      const parsed=parseActCommand(id,raw,expected,idempotencyKey,POSTGRES_ACT_BOUNDS);
      const {type,version,key,fingerprint,isCook}=parsed;
      return atomic(who,async tx=>{
        const current=await load(tx,id,true);
        requireRule(isCook?current.status!=='draft'&&await member(tx,current.cookId,who):current.hostId===who,'FORBIDDEN','Request unavailable.');
        if(type==='quote'||type==='accept')await business(tx,current.cookId,current.city,current.guests,current.service);
        const saved=await replay(tx,who,key,fingerprint,id);
        if(saved)return saved;
        if(type==='submit')await business(tx,current.cookId,current.city,current.guests,current.service,true);
        const actor:HostingActor=isCook?{role:'cook',id:current.cookId}:{role:'host',id:who};
        const action=buildHostingAction(parsed,current,boundary.priceQuote);
        const next=transitionHostingRequest(current,actor,action,version,await dbClock(tx));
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
