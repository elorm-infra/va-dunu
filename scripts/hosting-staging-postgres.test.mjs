import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import postgres from 'postgres';
import {createServer} from 'vite';

if(process.env.PGDATABASE!=='va_dunu_qualification'||process.env.PGHOST!=='127.0.0.1')throw Error('Disposable database only.');
const conn=(username,password)=>postgres({host:'127.0.0.1',port:Number(process.env.PGPORT||5432),database:'va_dunu_qualification',username,password,max:1,prepare:false});
const admin=postgres({max:1});
const runtime=conn('va_dunu_staging_runtime','qualification-staging-runtime-only');
const operator=conn('va_dunu_staging_operator','qualification-staging-operator-only');
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(async()=>{await runtime.end({timeout:2});await operator.end({timeout:2});await admin.end({timeout:2});await vite.close();});
const {assertStagingRuntime}=await vite.ssrLoadModule('/server/hosting/staging.ts');

test('actual restricted staging sessions cannot inherit access, assume each other or bypass runtime admission',async()=>{
  await assertStagingRuntime(runtime);
  await assert.rejects(assertStagingRuntime(admin),/privilege check failed/);
  await assert.rejects(assertStagingRuntime(operator),/privilege check failed/);
  await assert.rejects(runtime`SELECT * FROM hosting_private.requests`,{code:'42501'});
  await assert.rejects(operator`SELECT * FROM hosting_private.requests`,{code:'42501'});
  await assert.rejects(runtime.begin(tx=>tx`SET LOCAL ROLE va_dunu_hosting_operator`),{code:'42501'});
  await assert.rejects(operator.begin(tx=>tx`SET LOCAL ROLE va_dunu_hosting_runtime`),{code:'42501'});
  await assert.rejects(operator.begin(async tx=>{await tx`SET LOCAL ROLE va_dunu_hosting_operator`;await tx`SELECT * FROM hosting_private.requests`;}),{code:'42501'});
  await admin`ALTER ROLE va_dunu_staging_runtime CONNECTION LIMIT -1`;
  try{await assert.rejects(assertStagingRuntime(runtime),/privilege check failed/);}
  finally{await admin`ALTER ROLE va_dunu_staging_runtime CONNECTION LIMIT 2`;}
  await assertStagingRuntime(runtime);
});
