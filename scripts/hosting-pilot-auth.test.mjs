import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(()=>vite.close());
const {pilotConfig,createPilotAuth,admitPilotSession}=await vite.ssrLoadModule('/src/services/hostingPilotAuth.ts');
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
