import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import { readHostingRequestEnvelope } from '../../packages/core/src/hosting/request-wire.ts';
import type { HostingRequest } from '../../packages/core/src/hosting/request.ts';
import type { createHostingService } from './service.ts';

type HostingService = ReturnType<typeof createHostingService>;
const headers = {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload),{status,headers});
}
function requestJson(status: number, request: HostingRequest): Response {
  const checked = readHostingRequestEnvelope({request});
  if (!checked) throw new Error('Invalid Hosting request response.');
  return json(status, {request:checked});
}
function fieldObject(input: unknown, allowed: string[]): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.keys(input).every(k=>allowed.includes(k))) throw new HostingRuleError('INVALID','Invalid request payload.');
  return input as Record<string, unknown>;
}
async function body(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new HostingRuleError('INVALID','JSON required.');
  const reader=request.body?.getReader();
  if (!reader) throw new HostingRuleError('INVALID','JSON required.');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let total=0, text='';
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done) break;
      total+=value.byteLength;
      if(total>16384){await reader.cancel();throw new HostingRuleError('INVALID','Payload too large.');}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    return JSON.parse(text);
  } catch { throw new HostingRuleError('INVALID','Invalid or oversized JSON.'); }
  finally {reader.releaseLock();}
}

// Standalone Fetch handler for test/staging integration. Not registered in any public router.
export function createHostingRequestHandler(service: HostingService, options: {enabled: boolean}) {
  return async (request: Request): Promise<Response> => {
    if (options.enabled !== true) return json(503,{error:'Hosting requests are unavailable.'});
    const url=new URL(request.url), path=url.pathname;
    const directory=path==='/api/hosting/v1/directory';
    const onboarding=path==='/api/hosting/v1/professional/application';
    const match = /^\/api\/hosting\/v1\/requests(?:\/([A-Za-z0-9_-]{1,128})(\/actions)?)?$/.exec(path);
    if (!match&&!directory&&!onboarding) return json(404,{error:'Not found.'});
    const [,id,actionPath] = match??[];
    const method = request.method;
    if (!(onboarding?(method==='GET'||method==='POST'||method==='PATCH'):directory?method==='GET':method==='POST' && (!id || actionPath) || method==='GET' && !actionPath)) return json(405,{error:'Method not allowed.'});
    const auth = /^Bearer ([A-Za-z0-9._-]{1,8192})$/i.exec(request.headers.get('authorization')??'');
    if (!auth) return json(401,{error:'Authentication required.'});
    try {
      if(onboarding){
        if(url.search)return json(400,{error:'Invalid query.'});
        if(method==='GET')return json(200,{application:await service.getApplication(auth[1])});
        if(method==='POST')return json(201,{application:await service.applyProfessional(auth[1],await body(request))});
        const payload=fieldObject(await body(request),['expectedVersion','application']);
        return json(200,{application:await service.editProfessional(auth[1],payload.expectedVersion,payload.application)});
      }
      if(directory||method==='GET'&&!id){
        const allowed=directory?['city','guests','service','cursor']:['scope','cursor'];
        if([...url.searchParams.keys()].some(k=>!allowed.includes(k)||url.searchParams.getAll(k).length!==1))return json(400,{error:'Invalid query.'});
        const cursor=url.searchParams.get('cursor')??undefined;
        if(directory)return json(200,await service.discover(auth[1],{city:url.searchParams.get('city'),guests:Number(url.searchParams.get('guests')),service:url.searchParams.get('service'),cursor}));
        return json(200,await service.list(auth[1],url.searchParams.get('scope'),cursor));
      }
      if(method==='GET' && id) return requestJson(200,await service.read(auth[1],id));
      const key=request.headers.get('idempotency-key')??'';
      if(!/^[A-Za-z0-9_-]{1,128}$/.test(key)) return json(400,{error:'Idempotency key required.'});
      if(!id) return requestJson(201,await service.create(auth[1],await body(request),key));
      const payload=fieldObject(await body(request),['expectedVersion','action']);
      if(typeof payload.expectedVersion!=='number') throw new HostingRuleError('INVALID','Expected version required.');
      return requestJson(200,await service.act(auth[1],id,payload.action,payload.expectedVersion,key));
    } catch(e) {
      if(e instanceof HostingRuleError){
        const status=e.code==='FORBIDDEN'?403:e.code==='INVALID'?400:409;
        return json(status,{error:e.code==='FORBIDDEN'?'Request unavailable.':e.message,code:e.code});
      }
      return json(503,{error:'Hosting requests are unavailable.'});
    }
  };
}
