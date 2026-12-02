import {test} from 'node:test';
import assert from 'node:assert/strict';
import {configuration,scope,fixtureEmail,ownedUser,deploymentOrigin,jsonRequest} from './config.mjs';
const env={GITHUB_REPOSITORY:scope.repo,GITHUB_REF:'refs/heads/'+scope.branch,GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',GITHUB_RUN_ATTEMPT:'1',VA_DUNU_AUTH_ADMIN_KEY:'secret-fixture',VA_DUNU_FIXTURE_DATABASE_URL:'postgresql://va_dunu_qualification_runner:fixture@db.anlqytozkwxhhyugffns.supabase.co:5432/postgres',VA_DUNU_VERCEL_TOKEN:'fixture',VA_DUNU_PUBLISHABLE_KEY:'sb_publishable_fixture',ACTIONS_ID_TOKEN_REQUEST_URL:'https://fixture.actions.githubusercontent.com',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fixture'};
test('configuration refuses other projects, privileged DB logins and missing secrets',()=>{
  assert.deepEqual(configuration(env),{run:'123-1',sha:'a'.repeat(40)});
  for(const change of [{GITHUB_REPOSITORY:'other/repo'},{GITHUB_REF:'refs/heads/main'},{VA_DUNU_AUTH_ADMIN_KEY:''},{VA_DUNU_FIXTURE_DATABASE_URL:env.VA_DUNU_FIXTURE_DATABASE_URL.replace('va_dunu_qualification_runner','postgres')},{VA_DUNU_FIXTURE_DATABASE_URL:env.VA_DUNU_FIXTURE_DATABASE_URL.replace('anlqytozkwxhhyugffns','other')},{VA_DUNU_FIXTURE_DATABASE_URL:env.VA_DUNU_FIXTURE_DATABASE_URL+'?sslmode=disable'}])assert.throws(()=>configuration({...env,...change}));
});
test('reconciliation requires both deterministic identity and server-owned metadata',()=>{
  const user={email:fixtureEmail('123-1','host'),app_metadata:{va_dunu_qualification:'123-1',qualification_role:'host'}};
  assert.equal(ownedUser(user,'123-1','host'),true);
  assert.equal(ownedUser({...user,app_metadata:{}},'123-1','host'),false);
  assert.equal(ownedUser(user,'123-2','host'),false);
  assert.throws(()=>fixtureEmail('../all','host'));
});
test('deployment attestation refuses production, aliases, wrong project and SHA',()=>{
  const d={projectId:scope.project,target:null,url:'va-dunu-abc123-infraiq-labs.vercel.app',meta:{githubCommitSha:env.GITHUB_SHA,githubCommitRef:scope.branch}};
  assert.equal(deploymentOrigin(d,env.GITHUB_SHA),'https://'+d.url);
  for(const change of [{target:'production'},{projectId:'other'},{url:'va-dunu.vercel.app'},{meta:{...d.meta,githubCommitSha:'b'.repeat(40)}}])assert.throws(()=>deploymentOrigin({...d,...change},env.GITHUB_SHA));
});
test('HTTP wrapper refuses redirects and never emits remote response bodies',async()=>{
  await assert.rejects(jsonRequest('https://fixture.invalid',{},async(_url,options)=>{
    assert.equal(options.redirect,'error');return new Response('sensitive token body',{status:403});
  }),{message:'REMOTE_HTTP_403'});
});
