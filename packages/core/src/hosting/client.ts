import type { HostingRequest, HostingQuote } from './request';

export type HostingCreateInput = Pick<HostingRequest,'cookId'|'city'|'guests'|'eventDate'|'service'>;
export type HostingClientAction =
  | {type:'submit'|'decline'|'cancel'}
  | {type:'accept';quoteRevision:number}
  | {type:'quote';quote:Pick<HostingQuote,'subtotalCents'|'inclusions'|'cancellationTerms'|'expiresAt'>};
export class HostingClientError extends Error {
  readonly status:number;
  constructor(status:number,message:string){
    super(message);
    this.name='HostingClientError';
    this.status=status;
  }
}
interface HostingClientOptions {
  // Set only to a trusted, deployment-controlled API origin; never a user-entered URL.
  apiOrigin?:string;
  token:()=>Promise<string>;
  fetchImpl?:typeof fetch;
}
function validResponse(value:unknown):value is HostingRequest {
  if(!value||typeof value!=='object')return false;
  const r=value as Partial<HostingRequest>;
  return typeof r.id==='string'&&typeof r.hostId==='string'&&typeof r.cookId==='string'&&
    typeof r.city==='string'&&Number.isInteger(r.guests)&&typeof r.eventDate==='string'&&
    (r.service==='dropoff'||r.service==='livefire')&&
    ['draft','submitted','quoted','accepted','declined','cancelled','expired'].includes(r.status??'')&&
    Number.isInteger(r.version)&&Array.isArray(r.quotes)&&r.quotes.every(q=>q&&Number.isInteger(q.revision)&&
      Number.isSafeInteger(q.totalCents)&&Number.isSafeInteger(q.subtotalCents)&&Number.isSafeInteger(q.feesCents)&&
      Number.isSafeInteger(q.taxCents)&&q.currency==='USD'&&typeof q.inclusions==='string'&&
      typeof q.cancellationTerms==='string'&&Number.isFinite(q.expiresAt));
}
export function createHostingClient(options:HostingClientOptions){
  const origin=options.apiOrigin??'';
  if(origin){
    const url=new URL(origin);
    const local=url.protocol==='http:'&&url.hostname==='127.0.0.1';
    if((url.protocol!=='https:'&&!local)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Invalid API origin.');
  }
  const root=origin.replace(/\/$/,'')+'/api/hosting/v1/requests';
  const request=async(method:'GET'|'POST',path:string,body?:unknown,key?:string):Promise<HostingRequest>=>{
    let token:string;
    try{token=await options.token();}catch{throw new HostingClientError(401,'Sign in to continue.');}
    if(!token)throw new HostingClientError(401,'Sign in to continue.');
    let response:Response;
    try{
      response=await (options.fetchImpl??fetch)(root+path,{
        method,redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json','Idempotency-Key':key??''})},
        ...(body===undefined?{}:{body:JSON.stringify(body)})
      });
    }catch{throw new HostingClientError(0,'Connection interrupted. You can retry the same action.');}
    if(!response.ok){
      const status=response.status;
      const message=status===401||status===403?'You do not have access to this request.':status===409?'This request has changed or the quote is no longer available. Refresh before continuing.':status===400?'Check the request details.':'The service is unavailable. Retry the same action.';
      throw new HostingClientError(status,message);
    }
    let payload:unknown;
    try{payload=await response.json();}catch{throw new HostingClientError(0,'The response could not be read. Retry the same action.');}
    const value=(payload as {request?:unknown}|null)?.request;
    if(!validResponse(value))throw new HostingClientError(0,'The response could not be verified. Retry the same action.');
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
  return {
    create:(input:HostingCreateInput,key:string)=>request('POST','',input,keyCheck(key)),
    read:(id:string)=>request('GET',path(id)),
    act:(id:string,expectedVersion:number,action:HostingClientAction,key:string)=>request('POST',path(id)+'/actions',{expectedVersion,action},keyCheck(key))
  };
}
export type HostingClient=ReturnType<typeof createHostingClient>;
