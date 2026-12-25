import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,resolve:{alias:{'@va-dunu/core':fileURLToPath(new URL('../packages/core/src/index.ts',import.meta.url))}},server:{middlewareMode:true,hmr:false}});
after(()=>vite.close());
const {pilotConfig,createPilotAuth,admitPilotSession,nativeWebPilotConfig}=await vite.ssrLoadModule('@va-dunu/core');
const input={buildHost:'preview.vercel.app',hostname:'preview.vercel.app',protocol:'https:',projectUrl:'https://anlqytozkwxhhyugffns.supabase.co',key:'sb_publishable_fixture'};
test('pilot requires exact build hostname, https, dedicated project and publishable key',()=>{
  assert.ok(pilotConfig(input));
  for(const patch of [{buildHost:''},{hostname:'production.vercel.app'},{protocol:'http:'},{projectUrl:'https://other.supabase.co'},{key:'sb_secret_fixture'}])assert.equal(pilotConfig({...input,...patch}),null);
});
test('auth request only targets dedicated project and session drops refresh tokens and metadata',async()=>{
  const seen=[];
  const auth=createPilotAuth(pilotConfig(input),async(url,options)=>{seen.push({url,options});return Response.json({access_token:'aaa.bbb.ccc',token_type:'bearer',expires_in:7200,refresh_token:'do-not-retain',user:{role:'admin'}});},()=>1000);
  const s=await auth.signIn('test@example.invalid','fixture');
  assert.deepEqual(s,{accessToken:'aaa.bbb.ccc',expiresAt:3601000});
  assert.equal(seen[0].url,input.projectUrl+'/auth/v1/token?grant_type=password');
  assert.equal(seen[0].options.redirect,'error');
  assert.equal(seen[0].options.cache,'no-store');
  await auth.signOut(s);assert.equal(seen[1].url,input.projectUrl+'/auth/v1/logout?scope=local');
});
test('provider errors and malformed tokens fail closed',async()=>{
  for(const response of [()=>new Response('',{status:401}),()=>Response.json({access_token:'invalid',expires_in:3600,token_type:'bearer'}),()=>Response.json({access_token:'aaa.bbb.ccc',expires_in:-1,token_type:'bearer'})]){
    const auth=createPilotAuth(pilotConfig(input),async()=>response());
    await assert.rejects(auth.signIn('test@example.invalid','fixture'),/Unable to sign in/);
  }
});

test('provider sign-in alone never admits an uninvited account; logout attempted on refusal',async()=>{
  let logout=0;
  const auth=createPilotAuth(pilotConfig(input),async(url)=>{if(url.includes('/logout')){logout++;return new Response(null,{status:204});}return Response.json({access_token:'aaa.bbb.ccc',token_type:'bearer',expires_in:60});});
  await assert.rejects(admitPilotSession(auth,'test@example.invalid','fixture',{fetchImpl:async()=>new Response(null,{status:403})}));
  assert.equal(logout,1);
  const session=await admitPilotSession(auth,'test@example.invalid','fixture',{fetchImpl:async(url,opts)=>{assert.equal(url,'/api/hosting/v1/requests?scope=host');assert.equal(opts.headers.Authorization,'Bearer aaa.bbb.ccc');return Response.json({items:[],nextCursor:null});}});
  assert.equal(session.accessToken,'aaa.bbb.ccc');
});

test('Expo shell refuses device, wrong origin, insecure URL, ports and missing build host',()=>{
  const build={platform:'web',buildHost:'preview.vercel.app',origin:'https://preview.vercel.app',projectUrl:input.projectUrl,key:input.key};
  assert.deepEqual(nativeWebPilotConfig(build),{auth:pilotConfig(input),apiOrigin:build.origin});
  for(const patch of [{platform:'ios'},{platform:'android'},{origin:'https://production.vercel.app'},{origin:'http://preview.vercel.app'},{origin:'https://preview.vercel.app:444'},{origin:'https://preview.vercel.app.evil.test'},{buildHost:''},{buildHost:'example.com',origin:'https://example.com'},{key:'sb_secret_fixture'}])assert.equal(nativeWebPilotConfig({...build,...patch}),null);
});
test('Expo admission uses the pinned absolute API origin',async()=>{
  const auth=createPilotAuth(pilotConfig(input),async()=>Response.json({access_token:'aaa.bbb.ccc',token_type:'bearer',expires_in:60}));
  const apiOrigin='https://preview.vercel.app';
  await admitPilotSession(auth,'test@example.invalid','fixture',{apiOrigin,fetchImpl:async(url,opts)=>{
    assert.equal(url,apiOrigin+'/api/hosting/v1/requests?scope=host');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer aaa.bbb.ccc');
    return Response.json({items:[],nextCursor:null});
  }});
});
test('Vercel mobile build clears externally supplied pilot settings except exact enabled preview',async()=>{
  const {mobilePilotBuildEnv}=await import('./build-mobile-vercel.mjs');
  const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'integration/hosting-native-experience',VERCEL_URL:'preview.vercel.app',VITE_VA_DUNU_HOSTING_PILOT:'true',VITE_VA_DUNU_STAGING_AUTH_URL:input.projectUrl,VITE_VA_DUNU_STAGING_PUBLISHABLE_KEY:input.key,EXPO_PUBLIC_VA_DUNU_PILOT_HOST:'injected.vercel.app'};
  assert.equal(mobilePilotBuildEnv(env).EXPO_PUBLIC_VA_DUNU_PILOT_HOST,'preview.vercel.app');
  for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{VERCEL_URL:'evil.test'},{VITE_VA_DUNU_HOSTING_PILOT:'false'}]){
    const out=mobilePilotBuildEnv({...env,...patch});
    assert.equal(out.EXPO_PUBLIC_VA_DUNU_PILOT_HOST,'');
    assert.equal(out.EXPO_PUBLIC_VA_DUNU_STAGING_AUTH_URL,'');
    assert.equal(out.EXPO_PUBLIC_VA_DUNU_STAGING_PUBLISHABLE_KEY,'');
  }
});
