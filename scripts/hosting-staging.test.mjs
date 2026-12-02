import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(()=>vite.close());
const {stagingConfig,stagingIdentity,createStagingHostingRuntime}=await vite.ssrLoadModule('/server/hosting/staging.ts');
const host='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const ref='anlqytozkwxhhyugffns';
const env={VA_DUNU_HOSTING_STAGING:'true',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'integration/hosting-native-experience',VA_DUNU_HOSTING_PRICING:'synthetic-zero-fee-tax-v1',VA_DUNU_STAGING_AUTH_URL:'https://'+ref+'.supabase.co',VA_DUNU_STAGING_PUBLISHABLE_KEY:'sb_publishable_fixture',VA_DUNU_STAGING_DATABASE_URL:'postgresql://va_dunu_staging_runtime:fixture@db.'+ref+'.supabase.co:5432/postgres',VA_DUNU_STAGING_INVITED_SUBJECTS:host};
test('staging must be explicitly enabled on the exact preview branch with dedicated project and restricted login',()=>{
  assert.ok(stagingConfig(env));
  assert.ok(stagingConfig({...env,VA_DUNU_STAGING_DATABASE_URL:'postgresql://va_dunu_staging_runtime.'+ref+':fixture@aws-0-us-east-1.pooler.supabase.com:5432/postgres'}));
  for(const patch of [
    {VA_DUNU_HOSTING_STAGING:'false'},{VERCEL_ENV:'production'},{VERCEL_ENV:'development'},{VERCEL_GIT_COMMIT_REF:'main'},{VA_DUNU_HOSTING_PRICING:''},
    {VA_DUNU_STAGING_AUTH_URL:'https://other.supabase.co'},{VA_DUNU_STAGING_PUBLISHABLE_KEY:'sb_secret_fixture'},
    {VA_DUNU_STAGING_DATABASE_URL:env.VA_DUNU_STAGING_DATABASE_URL.replace('va_dunu_staging_runtime','postgres')},
    {VA_DUNU_STAGING_DATABASE_URL:env.VA_DUNU_STAGING_DATABASE_URL.replace(ref,'other')},
    {VA_DUNU_STAGING_DATABASE_URL:env.VA_DUNU_STAGING_DATABASE_URL+'?sslmode=disable'},
    {VA_DUNU_STAGING_INVITED_SUBJECTS:''},{VA_DUNU_STAGING_INVITED_SUBJECTS:host+','+host}
  ])assert.equal(stagingConfig({...env,...patch}),null,JSON.stringify(patch));
});
test('verified provider identity must also be independently invited; metadata cannot grant access',async()=>{
  const config=stagingConfig(env);
  for(const subject of [host,other]){
    const verify=stagingIdentity(config,async()=>Response.json({id:subject,aud:'authenticated',role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z',user_metadata:{role:'operator',invited:true}}));
    assert.deepEqual(await verify('aaa.bbb.ccc'),subject===host?{subject:host}:null);
  }
});
test('disabled runtime refuses without connecting even when database credentials are present',async()=>{
  const runtime=createStagingHostingRuntime({...env,VERCEL_ENV:'production'});
  const r=await runtime.handle(new Request('https://example.invalid/api/hosting/v1/requests'));
  assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');
  await runtime.close();
});

test('qualification invitations require independently verified identity and a live registry grant',async()=>{
  const config={projectUrl:'https://anlqytozkwxhhyugffns.supabase.co',publishableKey:'sb_publishable_fixture',databaseUrl:'unused',subjects:new Set()};
  const subject='55555555-5555-4555-8555-555555555555';
  let invited=true,calls=0;
  const verify=stagingIdentity(config,async()=>Response.json({id:subject,aud:'authenticated',role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z'}),async id=>{calls++;assert.equal(id,subject);return invited;});
  assert.deepEqual(await verify('a.b.c'),{subject});
  invited=false;assert.equal(await verify('a.b.c'),null);assert.equal(calls,2);
  const refused=stagingIdentity(config,async()=>new Response('',{status:401}),async()=>{throw Error('must not query registry');});
  assert.equal(await refused('a.b.c'),null);
});
