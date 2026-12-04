// Node HTTP adapter for the Vercel catch-all. Do not route legacy commerce here.
const LIMIT=16384;
const ROOT='/api/hosting/v1';
const response=(status,error)=>Response.json({error},{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const enabled=env=>env.VA_DUNU_HOSTING_STAGING==='true'&&env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='integration/hosting-native-experience';
export function isHostingPath(url){
  if(typeof url!=='string')return false;
  const path=url.split('?')[0];
  return path===ROOT||path.startsWith(ROOT+'/')||path==='/api/hosting'||path.startsWith('/api/hosting/');
}
function single(req,name){
  const values=[];
  for(let i=0;i<(req.rawHeaders?.length??0);i+=2)if(req.rawHeaders[i].toLowerCase()===name)values.push(req.rawHeaders[i+1]);
  if(values.length>1)throw Error('Duplicate header');
  const value=req.headers?.[name];
  if(Array.isArray(value))throw Error('Duplicate header');
  return typeof value==='string'?value:undefined;
}
async function boundedBody(req){
  const length=single(req,'content-length');
  if(length!==undefined&&(!/^\d+$/.test(length)||Number(length)>LIMIT))return null;
  if(req.body!==undefined){
    const raw=Buffer.isBuffer(req.body)?req.body:Buffer.from(typeof req.body==='string'?req.body:JSON.stringify(req.body));
    return raw.length<=LIMIT?raw:null;
  }
  const chunks=[];let size=0;
  for await(const chunk of req){
    const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
    size+=bytes.length;
    if(size>LIMIT)return null;
    chunks.push(bytes);
  }
  return Buffer.concat(chunks,size);
}
export function createHostingNodeAdapter({env=process.env,loadRuntime=()=>import('./staging.ts').then(m=>m.createStagingHostingRuntime(env))}={}){
  let runtimePromise;
  return async function handle(req,res){
    let reply;
    try{
      // Before any database work or dynamic import.
      if(!enabled(env))reply=response(503,'Hosting requests are unavailable.');
      else{
        const raw=req.url;
        if(typeof raw!=='string'||!isHostingPath(raw)||raw.length>4096||/[\\#]/.test(raw)||raw.startsWith('//'))reply=response(400,'Invalid request.');
        else{
          const url=new URL(raw,'https://hosting.invalid');
          if(!isHostingPath(url.pathname)||url.pathname!==raw.split('?')[0])reply=response(400,'Invalid request.');
          else{
            const method=req.method;
            const editableApplication=method==='PATCH'&&url.pathname===ROOT+'/professional/application';
            if(method!=='GET'&&method!=='POST'&&!editableApplication)reply=response(405,'Method not allowed.');
            else{
              const origin=single(req,'origin');
              const allowed=env.VERCEL_URL&&/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(env.VERCEL_URL)?'https://'+env.VERCEL_URL:null;
              if(origin&&origin!==allowed)reply=response(403,'Request unavailable.');
              else{
                const authorization=single(req,'authorization');
                if(!/^Bearer [A-Za-z0-9._-]{1,8192}$/i.test(authorization??''))reply=response(401,'Authentication required.');
                else{
                  const headers=new Headers({authorization});
                  const type=single(req,'content-type'),key=single(req,'idempotency-key');
                  if(type)headers.set('content-type',type);
                  if(key)headers.set('idempotency-key',key);
                  let body;
                  if(method!=='GET'){
                    if(type?.split(';')[0].trim().toLowerCase()!=='application/json')reply=response(400,'JSON required.');
                    else{
                      body=await boundedBody(req);
                      if(body===null)reply=response(413,'Payload too large.');
                    }
                  }
                  if(!reply){
                    runtimePromise??=Promise.resolve().then(loadRuntime).catch(error=>{runtimePromise=undefined;throw error;});
                    const runtime=await runtimePromise;
                    reply=await runtime.handle(new Request(url,{method,headers,...(method!=='GET'?{body}: {})}));
                  }
                }
              }
            }
          }
        }
      }
    }catch{reply=response(503,'Hosting requests are unavailable.');}
    // Never forward cookies, CORS, arbitrary upstream headers or diagnostics.
    const body=Buffer.from(await reply.arrayBuffer());
    res.writeHead(reply.status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(body);
  };
}
