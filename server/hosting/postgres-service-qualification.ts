import type { Sql, TransactionSql } from 'postgres';
import type { HostingRequest, HostingQuote } from '../../packages/core/src/hosting/request.ts';
import { advanceSyntheticService, confirmSyntheticService, serviceQualificationView, type QualifiedService, type ServiceActor, type ServiceCommand, type ServiceMilestone } from '../../packages/core/src/hosting/service-lifecycle.ts';
import { createSyntheticReview, moderateSyntheticReview, type ServiceReview } from '../../packages/core/src/hosting/service-followup.ts';
import { digest, requireRule } from './service.ts';
import { isUuid, verifyUuidIdentity, runPostgresTransaction, type VerifyIdentity } from './postgres-tx.ts';

type StoredRequest = { id: string; host_id: string; business_id: string; city: string; event_date: string; service: 'dropoff'|'livefire'; guests: number; status: HostingRequest['status']; version: number; accepted_quote_revision: number|null };
type Event = { request_id: string; quote_revision: number; status: ServiceMilestone; revision: number; actor: string; actor_role: 'host'|'cook'; happened_ms: string|number; evidence: string; fingerprint: string };
type Command = ServiceCommand | { type: 'confirm'; quoteRevision: number; evidenceReference: string };
function actorId(verify: VerifyIdentity, token: string) {
  return verifyUuidIdentity(verify, token, { deniedMessage: 'Qualification unavailable.' });
}
function inTransaction<T>(sql: Sql, who: string, role: 'runtime'|'operator', work: (tx: TransactionSql) => Promise<T>) {
  return runPostgresTransaction(sql, {
    ...(role === 'runtime' ? { role: 'runtime' as const, subject: who } : { role: 'operator' as const }),
    requireDatabase: 'va_dunu_qualification',
    databaseDeniedMessage: 'Disposable qualification database required.',
    sqlStateErrors: {
      forbidden: 'Qualification unavailable.',
      stale: 'Record changed; refresh before continuing.',
      transition: 'Transition could not be recorded.',
    },
  }, work);
}
async function lock(tx:TransactionSql,id:string){
  await tx`SELECT pg_advisory_xact_lock(hashtextextended(${'va-dunu:synthetic-service:'+id},0))`;
}
async function requestAndActor(tx:TransactionSql,id:string,who:string){
  const [request]=await tx<StoredRequest[]>`SELECT id,host_id,business_id,city,event_date::text,service,guests,status,version,accepted_quote_revision
    FROM hosting_private.requests WHERE id=${id}::uuid`;
  requireRule(request,'FORBIDDEN','Qualification unavailable.');
  const role=request.host_id===who?'host':'cook';
  return {request,actor:{role,subject:who} as ServiceActor};
}
async function events(tx:TransactionSql,id:string){
  return tx<Event[]>`SELECT * FROM hosting_private.synthetic_service_events WHERE request_id=${id}::uuid ORDER BY revision`;
}
function fromEvents(request:StoredRequest, rows:ReadonlyArray<Event>):QualifiedService|null{
  const last=rows.at(-1);
  if(!last)return null;
  return { mode:'synthetic',requestId:request.id,hostId:request.host_id,cookBusinessId:request.business_id,eventDate:request.event_date,
    service:request.service,guests:request.guests,quoteRevision:last.quote_revision,status:last.status,revision:last.revision,
    history:rows.map(row=>({status:row.status,actorRole:row.actor_role,subject:row.actor,occurredAt:Number(row.happened_ms),evidenceReference:row.evidence})) };
}

// This adapter creates no route and does not open its own database connection.
// It accepts only a deliberate disposable synthetic opt-in, never a paid booking.
export function createPostgresServiceQualificationCandidate(options:{
  enabled:boolean;runtime:Sql;moderators:Sql;verifyParticipant:VerifyIdentity;verifyModerator:VerifyIdentity;
}){
  requireRule(options.enabled===true,'FORBIDDEN','Synthetic service qualification is off.');
  const {runtime,moderators,verifyParticipant,verifyModerator}=options;
  async function participant<T>(token:string,id:string,work:(tx:TransactionSql,request:StoredRequest,actor:ServiceActor)=>Promise<T>){
    const who=await actorId(verifyParticipant,token);
    requireRule(isUuid(id),'INVALID','Invalid request.');
    return inTransaction(runtime,who,'runtime',async tx=>{
      await lock(tx,id.toLowerCase());
      const {request,actor}=await requestAndActor(tx,id,who);
      return work(tx,request,actor);
    });
  }
  return {
    async getService(token:string,id:string){
      return participant(token,id,async(tx,request)=>{
        const found=fromEvents(request,await events(tx,id));
        return found?serviceQualificationView(found):null;
      });
    },
    async command(token:string,id:string,command:Command,expected:number,key:string){
      requireRule(/^[A-Za-z0-9_-]{1,100}$/.test(key),'INVALID','Invalid command reference.');
      return participant(token,id,async(tx,request,actor)=>{
        const fingerprint=digest([request.id,command,expected]);
        const rows=await events(tx,id);
        const [receipt]=await tx<Event[]>`SELECT * FROM hosting_private.synthetic_service_events
          WHERE actor=${actor.subject}::uuid AND command_key=${key}`;
        if(receipt){
          requireRule(receipt.request_id===request.id&&receipt.fingerprint===fingerprint,'STALE','Command reference already used.');
          const atReceipt=fromEvents(request,rows.slice(0,receipt.revision+1));
          requireRule(atReceipt,'INVALID','Command receipt unavailable.');
          return serviceQualificationView(atReceipt);
        }
        const existing=fromEvents(request,rows);
        let next:QualifiedService;
        const now=Date.now();
        if(command.type==='confirm'){
          requireRule(!existing&&expected===0,'STALE','This accepted quote already has a rehearsal.');
          const [row]=await tx<(Omit<HostingQuote,'expiresAt'> & {expiresAt:Date})[]>`SELECT revision,
            subtotal_cents::int AS "subtotalCents",fees_cents::int AS "feesCents",tax_cents::int AS "taxCents",
            total_cents::int AS "totalCents",currency,inclusions,cancellation_terms AS "cancellationTerms",expires_at AS "expiresAt"
            FROM hosting_private.quotes WHERE request_id=${id}::uuid AND revision=${request.accepted_quote_revision}`;
          const quoteRequest:HostingRequest={id:request.id,hostId:request.host_id,cookId:request.business_id,city:request.city,guests:request.guests,
            eventDate:request.event_date,service:request.service,version:request.version,status:request.status,
            ...(request.accepted_quote_revision!==null?{acceptedQuoteRevision:request.accepted_quote_revision}:{}),
            quotes:row?[{...row,expiresAt:row.expiresAt.getTime()}]:[]};
          next=confirmSyntheticService(quoteRequest,actor,command.quoteRevision,command.evidenceReference,now);
        }else{
          requireRule(existing,'TRANSITION','Confirm the accepted quote first.');
          next=advanceSyntheticService(existing,actor,actor.role==='cook'?request.business_id:null,command,expected,now);
        }
        const event=next.history.at(-1)!;
        await tx`INSERT INTO hosting_private.synthetic_service_events(request_id,revision,quote_revision,actor_role,status,evidence,happened_ms,command_key,fingerprint)
          VALUES(${request.id}::uuid,${next.revision},${next.quoteRevision},${event.actorRole},${next.status},${event.evidenceReference},${event.occurredAt},${key},${fingerprint})`;
        return serviceQualificationView(next);
      });
    },
    async review(token:string,id:string,rating:number,note:string){
      return participant(token,id,async(tx,request,actor)=>{
        const completed=fromEvents(request,await events(tx,id));
        requireRule(completed,'TRANSITION','Service completion is required.');
        const review=createSyntheticReview(completed,actor,rating,note);
        const inserted=await tx`INSERT INTO hosting_private.synthetic_service_reviews(request_id,completion_revision,rating,note)
          VALUES(${id}::uuid,${completed.revision},${review.rating},${review.note}) ON CONFLICT(request_id) DO NOTHING`;
        requireRule(inserted.count===1,'TRANSITION','This service already has a review.');
        return {ownStatus:'pending' as const};
      });
    },
    async getReview(token:string,id:string){
      return participant(token,id,async tx=>{
        const [own]=await tx<{status:'pending'|'approved'|'rejected'}[]>`SELECT coalesce(m.status,'pending') AS status
          FROM hosting_private.synthetic_service_reviews r LEFT JOIN hosting_private.synthetic_service_moderation m USING(request_id)
          WHERE r.request_id=${id}::uuid`;
        const [projection]=await tx<{rating:number;note:string}[]>`SELECT rating,note FROM hosting_private.synthetic_service_review_projection WHERE request_id=${id}::uuid`;
        return {ownStatus:own?.status??null,published:projection?{...projection,mode:'synthetic' as const}:null};
      });
    },
    async moderate(token:string,id:string,decision:'approved'|'rejected',reference:string,expected:number){
      const who=await actorId(verifyModerator,token);
      requireRule(isUuid(id),'INVALID','Invalid request.');
      return inTransaction(moderators,who,'operator',async tx=>{
        await lock(tx,id.toLowerCase());
        const [row]=await tx<{request_id:string;host_id:string;rating:number;note:string;status:'pending'|'approved'|'rejected'}[]>`
          SELECT r.request_id,r.host_id,r.rating,r.note,coalesce(m.status,'pending') AS status
          FROM hosting_private.synthetic_service_reviews r LEFT JOIN hosting_private.synthetic_service_moderation m USING(request_id)
          WHERE r.request_id=${id}::uuid`;
        requireRule(row,'FORBIDDEN','Review unavailable.');
        const current:ServiceReview={serviceId:row.request_id,hostId:row.host_id,rating:row.rating,note:row.note,status:row.status,revision:row.status==='pending'?0:1};
        const next=moderateSyntheticReview(current,{kind:'moderator',subject:who},decision,reference,expected);
        await tx`INSERT INTO hosting_private.synthetic_service_moderation(request_id,moderator,status,evidence)
          VALUES(${id}::uuid,${who}::uuid,${next.status},${reference})`;
        if(next.status==='approved')await tx`INSERT INTO hosting_private.synthetic_service_review_projection(request_id,rating,note)
          VALUES(${id}::uuid,${row.rating},${row.note})`;
        return {status:next.status,revision:next.revision};
      });
    },
  };
}
