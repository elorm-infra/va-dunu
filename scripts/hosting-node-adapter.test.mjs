import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Readable} from 'node:stream';
import {createHostingNodeAdapter,isHostingPath} from '../server/hosting/node-adapter.mjs';
import actualEntry from '../api/index.mjs';
const preview={VA_DUNU_HOSTING_STAGING:'true',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'integration/hosting-native-experience',VERCEL_URL:'va-dunu-preview.vercel.app'};
const root='/api/hosting/v1/requests';
const auth={authorization:'Bearer aaa.bbb.ccc'};
const invoke=async(handle,{url=root,method='GET',headers=auth,body,rawHeaders,stream=[]}={})=>{
  const req=Object.assign(Readable.from(stream),{url,method,headers,rawHeaders,...(body===undefined?{}:{body})});
  let status,output,metadata;
  await handle(req,{writeHead(s,h){status=s;metadata=h;},end(b){output=JSON.parse(String(b));}});
  return {status,output,metadata};
};
test('hosting path detection does not claim unrelated legacy commerce routes',()=>{
  for(const p of [root,root+'?scope=host','/api/hosting','/api/hosting/v2/requests'])assert.equal(isHostingPath(p),true);
  for(const p of ['/api/health','/api/orders','/api/hosting-extra'])assert.equal(isHostingPath(p),false);
});
test('production, other branches and disabled preview refuse before import',async()=>{
  for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{VA_DUNU_HOSTING_STAGING:'false'}]){
    const handle=createHostingNodeAdapter({env:{...preview,...patch},loadRuntime:()=>{throw Error('must not load');}});
    const r=await invoke(handle);
    assert.equal(r.status,503);assert.equal(r.metadata['Cache-Control'],'no-store');
  }
  assert.equal((await invoke(actualEntry)).status,503);
});
test('preview adapter rejects unauthenticated, cross-origin, malformed and oversized requests before connecting',async()=>{
  let loads=0;
  const handle=createHostingNodeAdapter({env:preview,loadRuntime:()=>{loads++;throw Error('unexpected connection');}});
  for(const [input,status] of [
    [{headers:{}},401],
    [{headers:{...auth,origin:'https://untrusted.invalid'}},403],
    [{method:'OPTIONS'},405],
    [{method:'POST',headers:auth},400],
    [{method:'POST',headers:{...auth,'content-type':'application/json','content-length':'16385'},body:{}},413],
    [{method:'POST',headers:{...auth,'content-type':'application/json'},body:{data:'x'.repeat(17000)}},413],
    [{url:root+'/../requests'},400],
  ])assert.equal((await invoke(handle,input)).status,status,JSON.stringify(input).slice(0,120));
  assert.equal(loads,0);
});
test('preview adapter forwards bounded request, credentials and query, but not untrusted response headers',async()=>{
  let loads=0;const seen=[];
  const handle=createHostingNodeAdapter({env:preview,loadRuntime:()=>{loads++;return {handle:async req=>{
    seen.push({url:req.url,method:req.method,authorization:req.headers.get('authorization'),key:req.headers.get('idempotency-key'),body:req.method!=='GET'?await req.json():null});
    return Response.json({ok:true},{status:201,headers:{'set-cookie':'never-forward','access-control-allow-origin':'*'}});
  }}}});
  const a=await invoke(handle,{method:'POST',headers:{...auth,origin:'https://'+preview.VERCEL_URL,'content-type':'application/json','idempotency-key':'create'},body:{guests:24}});
  assert.equal(a.status,201);assert.equal(a.metadata['Set-Cookie'],undefined);assert.equal(a.metadata['Access-Control-Allow-Origin'],undefined);
  const application='/api/hosting/v1/professional/application';
  assert.equal((await invoke(handle,{url:application,method:'PATCH',headers:{...auth,'content-type':'application/json'},body:{expectedVersion:1,application:{displayName:'My kitchen'}}})).status,201);
  assert.equal((await invoke(handle,{url:root,method:'PATCH',headers:{...auth,'content-type':'application/json'},body:{required:true}})).status,405);
  await invoke(handle,{url:root+'?scope=host'});
  assert.equal(loads,1);assert.deepEqual(seen,[{url:'https://hosting.invalid'+root,method:'POST',authorization:auth.authorization,key:'create',body:{guests:24}},{url:'https://hosting.invalid'+application,method:'PATCH',authorization:auth.authorization,key:null,body:{expectedVersion:1,application:{displayName:'My kitchen'}}},{url:'https://hosting.invalid'+root+'?scope=host',method:'GET',authorization:auth.authorization,key:null,body:null}]);
});

test('deployment explicitly routes nested API URLs to the shared function before SPA fallbacks',async()=>{
  const {readFile}=await import('node:fs/promises');
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.deepEqual(config.rewrites[0],{source:'/api/:path*',destination:'/api'});
  assert.equal(config.functions['api/index.mjs'].maxDuration,15);
  // The adapter must receive the original URL, including the query; hosted smoke
  // independently checks Vercel's rewrite behavior on the immutable deployment.
  for(const url of [root+'?scope=host',root+'/fixture/actions','/api/hosting/v1/professional/application']){
    const req={url,method:'GET',headers:{},rawHeaders:[]};
    let status,body;
    await actualEntry(req,{writeHead:s=>{status=s;},end:b=>{body=JSON.parse(b);}});
    assert.equal(status,503);assert.equal(body.error,'Hosting requests are unavailable.');
  }
});
