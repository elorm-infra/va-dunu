import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authAdmin} from './auth.mjs';
import {fixtureEmail} from './config.mjs';
test('partial Auth provisioning is discoverable and reconciled without deleting unrelated identities',async()=>{
  const users=[{id:'owner',email:'owner@example.invalid',app_metadata:{}}];let creates=0;const deleted=[];
  const mock=async(url,options)=>{
    assert.equal(options.redirect,'error');assert.ok(url.startsWith('https://anlqytozkwxhhyugffns.supabase.co/auth/v1/admin/'));
    const method=options.method??'GET';
    if(method==='GET')return Response.json({users:[...users]});
    if(method==='POST'){
      creates++;if(creates===3)return new Response('private upstream data',{status:503});
      const body=JSON.parse(options.body);assert.equal(body.email_confirm,true);assert.ok(body.password.length>40);
      const user={id:`00000000-0000-4000-8000-00000000000${creates}`,email:body.email,app_metadata:body.app_metadata};users.push(user);return Response.json(user);
    }
    const id=url.split('/').at(-1);
    if(method==='PUT'){assert.equal(JSON.parse(options.body).ban_duration,'876000h');return Response.json({});}
    if(method==='DELETE'){deleted.push(id);users.splice(users.findIndex(u=>u.id===id),1);return Response.json({});}
    throw Error('unexpected method');
  };
  const auth=authAdmin('fixture-secret','sb_publishable_fixture',mock);
  await assert.rejects(auth.provision('100-1'),{message:'REMOTE_HTTP_503'});
  assert.equal(users.length,3);await auth.remove('100-1');assert.equal(deleted.length,2);assert.deepEqual(users.map(u=>u.id),['owner']);
  await auth.remove('100-1');assert.equal(deleted.length,2);
});
test('matching email without server-owned marker is never deleted',async()=>{
  let mutation=false;
  const auth=authAdmin('fixture-secret','sb_publishable_fixture',async(_url,options)=>{
    if(options.method!=='GET')mutation=true;
    return Response.json({users:[{id:'owner',email:fixtureEmail('100-1','host'),app_metadata:{}}]});
  });
  await assert.rejects(auth.remove('100-1'),{message:'AUTH_OWNERSHIP_MISMATCH'});assert.equal(mutation,false);
});
