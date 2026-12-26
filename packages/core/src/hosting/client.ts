import { readHostingRequestEnvelope } from './request-wire.ts';
import type { ProfessionalApplication,ProfessionalApplicationInput } from './onboarding';
import type { HostingDirectoryQuery,HostingBusinessCard,HostingRequestScope,HostingRequestSummary,HostingPage } from './directory';
import type { HostingRequest, HostingQuote } from './request';

export type HostingCreateInput = Pick<HostingRequest,'cookId'|'city'|'guests'|'eventDate'|'service'>;
export type HostingClientAction =
  | {type:'submit'|'decline'|'cancel'}
  | {type:'accept';quoteRevision:number}
  | {type:'quote';quote:Pick<HostingQuote,'subtotalCents'|'inclusions'|'cancellationTerms'|'expiresAt'>};
export class HostingClientError extends Error {
  readonly status:number;
  readonly code?:string;
  constructor(status:number,message:string,code?:string){
    super(message);
    this.name='HostingClientError';
    this.status=status;
    this.code=code;
  }
}
const DEFAULT_HOSTING_TIMEOUT_MS=10_000;
const MAX_ERROR_MESSAGE_LENGTH=200;
function sanitizeServerMessage(raw:unknown):string|null{
  if(typeof raw!=='string')return null;
  const cleaned=raw.replace(/\p{Cc}/gu,' ').replace(/\s+/g,' ').trim();
  if(!cleaned)return null;
  return cleaned.length>MAX_ERROR_MESSAGE_LENGTH?cleaned.slice(0,MAX_ERROR_MESSAGE_LENGTH).trimEnd():cleaned;
}
async function readBadRequestDetails(response:Response):Promise<{message:string|null;code?:string}>{
  try{
    const parsed=await response.json();
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {message:null};
    const record=parsed as {error?:unknown;code?:unknown};
    const code=typeof record.code==='string'&&/^[A-Z0-9_]{1,64}$/.test(record.code)?record.code:undefined;
    return {message:sanitizeServerMessage(record.error),code};
  }catch{
    return {message:null};
  }
}
interface HostingClientOptions {
  // Set only to a trusted, deployment-controlled API origin; never a user-entered URL.
  apiOrigin?:string;
  token:()=>Promise<string>;
  fetchImpl?:typeof fetch;
  timeoutMs?:number;
  // Invite-only shells conservatively discard their session on access denial.
  onAccessDenied?:()=>void;
}
export function createHostingClient(options:HostingClientOptions){
  const origin=options.apiOrigin??'';
  if(origin){
    const url=new URL(origin);
    const local=url.protocol==='http:'&&url.hostname==='127.0.0.1';
    if((url.protocol!=='https:'&&!local)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Invalid API origin.');
  }
  const timeoutMs=typeof options.timeoutMs==='number'&&Number.isFinite(options.timeoutMs)&&options.timeoutMs>0?options.timeoutMs:DEFAULT_HOSTING_TIMEOUT_MS;
  const root=origin.replace(/\/$/,'')+'/api/hosting/v1';
  const exchange=async(method:'GET'|'POST'|'PATCH',path:string,body?:unknown,key?:string):Promise<unknown>=>{
    let token:string;
    try{token=await options.token();}catch{options.onAccessDenied?.();throw new HostingClientError(401,'Sign in to continue.');}
    if(!token){options.onAccessDenied?.();throw new HostingClientError(401,'Sign in to continue.');}
    let response:Response;
    const controller=new AbortController();
    let timedOut=false;
    const timer=setTimeout(()=>{
      timedOut=true;
      controller.abort();
    },timeoutMs);
    try{
      response=await (options.fetchImpl??fetch)(root+path,{
        method,redirect:'error',cache:'no-store',signal:controller.signal,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json','Idempotency-Key':key??''})},
        ...(body===undefined?{}:{body:JSON.stringify(body)})
      });
    }catch(error){
      if(timedOut||(error instanceof Error&&error.name==='AbortError')){
        throw new HostingClientError(0,'The request timed out. You can retry the same action or check the latest status.');
      }
      throw new HostingClientError(0,'Connection interrupted. You can retry the same action.');
    }finally{
      clearTimeout(timer);
    }
    if(!response.ok){
      const status=response.status;
      if(status===401||status===403)options.onAccessDenied?.();
      if(status===400){
        const details=await readBadRequestDetails(response);
        throw new HostingClientError(400,details.message??'Check the request details.',details.code);
      }
      const message=status===401||status===403?'You do not have access to this request.':status===409?'This request has changed or the quote is no longer available. Refresh before continuing.':'The service is unavailable. Retry the same action.';
      throw new HostingClientError(status,message);
    }
    let payload:unknown;
    try{payload=await response.json();}catch{throw new HostingClientError(0,'The response could not be read. Retry the same action.');}
    return payload;
  };
  const request=async(method:'GET'|'POST',path:string,body?:unknown,key?:string):Promise<HostingRequest>=>{
    const payload=await exchange(method,'/requests'+path,body,key);
    const value=readHostingRequestEnvelope(payload);
    if(!value)throw new HostingClientError(0,'The response could not be verified. Retry the same action.');
    return value;
  };
  const path=(id:string)=>{
    if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw new HostingClientError(400,'Invalid request reference.');
    return '/'+id;
  };
  const keyCheck=(key:string)=>{
    if(!/^[A-Za-z0-9_-]{1,128}$/.test(key))throw new HostingClientError(400,'Invalid action reference.');
    return key;
  };
  async function page<T>(path:string,valid:(item:unknown)=>item is T):Promise<HostingPage<T>>{
    const p=await exchange('GET',path) as Partial<HostingPage<T>>|null;
    if(!p||!Array.isArray(p.items)||p.items.length>20||!p.items.every(valid)||!(p.nextCursor===null||typeof p.nextCursor==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(p.nextCursor)))throw new HostingClientError(0,'The response could not be verified.');
    return {items:p.items,nextCursor:p.nextCursor};
  }
  function validBusiness(v:unknown):v is HostingBusinessCard{
    const b=v as Partial<HostingBusinessCard>|null;
    return !!b&&typeof b.id==='string'&&typeof b.displayName==='string'&&typeof b.city==='string'&&Number.isInteger(b.capacity)&&typeof b.livefire==='boolean';
  }
  function validSummary(v:unknown):v is HostingRequestSummary{
    const r=v as Partial<HostingRequestSummary>|null;
    return !!r&&typeof r.id==='string'&&typeof r.cookId==='string'&&typeof r.city==='string'&&Number.isInteger(r.guests)&&typeof r.eventDate==='string'&&(r.service==='dropoff'||r.service==='livefire')&&['draft','submitted','quoted','accepted','declined','cancelled','expired'].includes(r.status??'')&&Number.isInteger(r.version);
  }
  async function application(method:'GET'|'POST'|'PATCH',input?:ProfessionalApplicationInput|{expectedVersion:number;application:ProfessionalApplicationInput}):Promise<ProfessionalApplication|null>{
    const p=await exchange(method,'/professional/application',input) as {application?:unknown}|null;
    if(p?.application===null&&method==='GET')return null;
    const a=p?.application as Partial<ProfessionalApplication>|null|undefined;
    if(!a||typeof a.id!=='string'||typeof a.displayName!=='string'||typeof a.city!=='string'||!Number.isInteger(a.capacity)||typeof a.livefire!=='boolean'||typeof a.specialty!=='string'||a.acknowledgesReview!==true||!['submitted','approved','rejected','published','revoked'].includes(a.status??'')||!Number.isInteger(a.version)||!(a.businessId===null||typeof a.businessId==='string'))throw new HostingClientError(0,'The application response could not be verified.');
    return a as ProfessionalApplication;
  }
  return {
    getApplication:()=>application('GET'),
    applyProfessional:async(input:ProfessionalApplicationInput)=>{
      const result=await application('POST',input);
      if(!result)throw new HostingClientError(0,'The application response could not be verified.');
      return result;
    },
    editProfessional:async(expectedVersion:number,input:ProfessionalApplicationInput)=>{
      const result=await application('PATCH',{expectedVersion,application:input});
      if(!result)throw new HostingClientError(0,'The application response could not be verified.');
      return result;
    },
    discover:(query:HostingDirectoryQuery)=>page('/directory?'+new URLSearchParams({city:query.city,guests:String(query.guests),service:query.service,...(query.cursor?{cursor:query.cursor}:{})}),validBusiness),
    list:(scope:HostingRequestScope,cursor?:string)=>page('/requests?'+new URLSearchParams({scope,...(cursor?{cursor}:{})}),validSummary),
    create:(input:HostingCreateInput,key:string)=>request('POST','',input,keyCheck(key)),
    read:(id:string)=>request('GET',path(id)),
    act:(id:string,expectedVersion:number,action:HostingClientAction,key:string)=>request('POST',path(id)+'/actions',{expectedVersion,action},keyCheck(key))
  };
}
export type HostingClient=ReturnType<typeof createHostingClient>;
