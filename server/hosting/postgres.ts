import type { ProfessionalApplication } from '../../packages/core/src/hosting/onboarding.ts';
import { hostingPage, HOSTING_PAGE_SIZE } from '../../packages/core/src/hosting/directory.ts';
import type { HostingBusinessCard, HostingRequestSummary, HostingPage } from '../../packages/core/src/hosting/directory.ts';
import { randomUUID } from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { createHostingRequest, transitionHostingRequest, HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import type { HostingActor, HostingAction, HostingRequest, HostingQuote } from '../../packages/core/src/hosting/request.ts';
import { requireRule, obj, str, int, digest, directoryInput, listInput, applicationInput, requestMenu } from './service.ts';
import type { HostingBoundary, HostingIdentity } from './service.ts';

type RequestRow = {id:string;host_id:string;business_id:string;city:string;guests:number;event_date:string;service:HostingRequest['service'];status:HostingRequest['status'];version:number;accepted_quote_revision:number|null;menu_id?:string|null};
type QuoteRow = {revision:number;subtotal_cents:string|number;fees_cents:string|number;tax_cents:string|number;total_cents:string|number;currency:'USD';inclusions:string;cancellation_terms:string;expires_at:Date|string};
type Business = {city:string;capacity:number;livefire:boolean;verified:boolean};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requestId(value:unknown):string {
  const id=str(value,36);
  requireRule(UUID.test(id),'INVALID','Invalid request ID.');
  return id.toLowerCase();
}
function sqlError(e:unknown):{code?:string;constraint_name?:string}{
  return e && typeof e==='object'?e as {code?:string;constraint_name?:string}:{};
}

// Connection must use the dedicated non-owner login with permission to assume only
// va_dunu_hosting_runtime. Never give this pool to a browser or use service-role credentials.
// No route or deployed database connection is created by this module.
export function createPostgresHostingService(sql:Sql, boundary:HostingBoundary) {
  const newId=boundary.newId??randomUUID;
  async function subject(token:string):Promise<string>{
    requireRule(typeof token==='string'&&token.length>0,'FORBIDDEN','Authentication required.');
    let identity:HostingIdentity|null;
    try{identity=await boundary.verifyIdentity(token);}
    catch{throw new HostingRuleError('FORBIDDEN','Authentication unavailable.');}
    requireRule(identity&&typeof identity.subject==='string'&&UUID.test(identity.subject),'FORBIDDEN','Authentication required.');
    return identity.subject.toLowerCase();
  }
  async function atomic<T>(who:string, fn:(tx:TransactionSql)=>Promise<T>):Promise<T>{
    for(let attempt=0;attempt<3;attempt++){
      try{
        return await sql.begin('isolation level serializable',async tx=>{
          await tx`SET LOCAL ROLE va_dunu_hosting_runtime`;
          await tx`SET LOCAL statement_timeout = '5s'`;
          await tx`SET LOCAL lock_timeout = '2s'`;
          await tx`SELECT set_config('va_dunu.subject',${who},true)`;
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
    // Keep the unchanged deployment compatible with databases that have not applied the held expansion.
    const menu = boundary.allowPlanningMenu ? tx` ,menu_id` : tx` `;
    const rows=lock?
      await tx<RequestRow[]>`SELECT id,host_id,business_id,city,guests,event_date::text,service,status,version,accepted_quote_revision ${menu} FROM hosting_private.requests WHERE id=${id}::uuid FOR UPDATE`:
      await tx<RequestRow[]>`SELECT id,host_id,business_id,city,guests,event_date::text,service,status,version,accepted_quote_revision ${menu} FROM hosting_private.requests WHERE id=${id}::uuid`;
    const r=rows[0];
    requireRule(r,'FORBIDDEN','Request unavailable.');
    const quotes=await tx<QuoteRow[]>`SELECT revision,subtotal_cents,fees_cents,tax_cents,total_cents,currency,inclusions,cancellation_terms,expires_at FROM hosting_private.quotes WHERE request_id=${id}::uuid ORDER BY revision`;
    const history:HostingQuote[]=quotes.map(q=>({revision:q.revision,subtotalCents:Number(q.subtotal_cents),feesCents:Number(q.fees_cents),taxCents:Number(q.tax_cents),totalCents:Number(q.total_cents),currency:q.currency,inclusions:q.inclusions,cancellationTerms:q.cancellation_terms,expiresAt:new Date(q.expires_at).valueOf()}));
    return {id:r.id,hostId:r.host_id,cookId:r.business_id,city:r.city,guests:r.guests,eventDate:r.event_date,service:r.service,status:r.status,version:r.version,quotes:history,...(r.menu_id ? {menuId:r.menu_id} : {}),...(r.accepted_quote_revision===null?{}:{acceptedQuoteRevision:r.accepted_quote_revision})};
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
      const p=obj(input,['cookId','city','guests','eventDate','service','menuId']);
      const menuId=requestMenu(p.menuId,boundary.allowPlanningMenu);
      const cookId=str(p.cookId,128),city=str(p.city,128),guests=int(p.guests,1,500),eventDate=str(p.eventDate,10);
      requireRule(p.service==='dropoff'||p.service==='livefire','INVALID','Unsupported service.');
      const service=p.service as HostingRequest['service'];
      const key=str(idempotencyKey,128),fingerprint=digest(['create',cookId,city,guests,eventDate,service,...(menuId ? [menuId] : [])]);
      return atomic(who,async tx=>{
        await business(tx,cookId,city,guests,service,true);
        const saved=await replay(tx,who,key,fingerprint);
        if(saved)return saved;
        const r=createHostingRequest({id:requestId(newId()),hostId:who,cookId,city,guests,eventDate,service,menuId},{role:'host',id:who});
        if (menuId) {
          await tx`INSERT INTO hosting_private.requests(id,host_id,business_id,city,guests,event_date,service,menu_id) VALUES (${r.id}::uuid,${who}::uuid,${cookId},${city},${guests},${eventDate}::date,${service},${menuId})`;
        } else await tx`INSERT INTO hosting_private.requests(id,host_id,business_id,city,guests,event_date,service) VALUES (${r.id}::uuid,${who}::uuid,${cookId},${city},${guests},${eventDate}::date,${service})`;
        await record(tx,r,who,key,fingerprint,'create');
        return r;
      });
    },
    async read(token:string,id:string):Promise<HostingRequest>{
      const who=await subject(token);
      return atomic(who,tx=>load(tx,requestId(id)));
    },
    async act(token:string,request:string,raw:unknown,expected:number,idempotencyKey:string):Promise<HostingRequest>{
      const who=await subject(token),id=requestId(request),version=int(expected,0,2147483646),key=str(idempotencyKey,128);
      const type=obj(raw,['type','quote','quoteRevision']).type;
      requireRule(type==='submit'||type==='quote'||type==='accept'||type==='decline'||type==='cancel','INVALID','Unsupported action.');
      const command=obj(raw,type==='quote'?['type','quote']:type==='accept'?['type','quoteRevision']:['type']);
      const q=type==='quote'?obj(command.quote,['subtotalCents','inclusions','cancellationTerms','expiresAt']):undefined;
      const proposal=q?{subtotalCents:int(q.subtotalCents,1,100000000),inclusions:str(q.inclusions,4000),cancellationTerms:str(q.cancellationTerms,4000),expiresAt:int(q.expiresAt,1,8640000000000000)}:undefined;
      const revision=type==='accept'?int(command.quoteRevision,1,2147483647):undefined;
      const fingerprint=digest(['act',id,version,type,proposal,revision]);
      return atomic(who,async tx=>{
        const current=await load(tx,id,true);
        const isCook=type==='quote'||type==='decline';
        requireRule(isCook?current.status!=='draft'&&await member(tx,current.cookId,who):current.hostId===who,'FORBIDDEN','Request unavailable.');
        if(type==='submit'||type==='quote'||type==='accept')await business(tx,current.cookId,current.city,current.guests,current.service,type==='submit');
        const saved=await replay(tx,who,key,fingerprint,id);
        if(saved)return saved;
        const actor:HostingActor=isCook?{role:'cook',id:current.cookId}:{role:'host',id:who};
        let action:HostingAction;
        if(type==='quote'&&proposal){
          const price=boundary.priceQuote({subtotalCents:proposal.subtotalCents,city:current.city,guests:current.guests});
          action={type:'quote',quote:{...proposal,feesCents:price.feesCents,taxCents:price.taxCents,currency:'USD'}};
        }else if(type==='accept'&&revision!==undefined)action={type:'accept',quoteRevision:revision};
        else if(type==='submit'||type==='decline'||type==='cancel')action={type};
        else throw new HostingRuleError('INVALID','Invalid action.');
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
