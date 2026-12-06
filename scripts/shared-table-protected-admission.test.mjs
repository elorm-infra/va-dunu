import assert from 'node:assert/strict';
import test from 'node:test';
import { protectedSharedTableAdmission as admit } from '../qualification/shared-table/protectedAdmission.mjs';
import { createProtectedHostVerifier } from '../qualification/shared-table/protectedHostVerifier.mjs';
import { createSupabaseIdentityVerifier } from '../server/hosting/identity.ts';

const start = Date.UTC(2026, 11, 6, 13);
const end = start + 3_600_000;
function candidate() {
  const common = { repository:'elorm-infra/va-dunu', ref:'integration/shared-table-rehearsal', commit:'a'.repeat(40) };
  const origin = 'https://synthetic-vd-preview-01.vercel.app', id = 'dpl_1234567890abc', runId = '100001-1';
  return {
    enabled:true, now:start,
    approval:{ ...common, start, end, origin, deploymentId:id, run:runId },
    deployment:{ ...common, id, origin, target:'preview', state:'READY', protected:true },
    run:{ ...common, id:runId, syntheticOnly:true },
  };
}
function refuse(mutator) {
  const v = candidate();
  mutator(v);
  assert.deepEqual(admit(v), { admitted:false });
}

test('exact approved protected preview and synthetic run only, inside the approval window', () => {
  const v = candidate();
  assert.deepEqual(admit(v), { admitted:true, origin:v.approval.origin, commit:v.approval.commit, endsAt:end });
  assert.equal(admit({...v,now:end-1}).admitted,true);
  refuse(x=>x.now=start-1);
  refuse(x=>x.now=end);
  refuse(x=>x.approval.end=start+7_200_001);
  refuse(x=>x.approval.start=NaN);
  refuse(x=>x.enabled='true');
  refuse(x=>delete x.enabled);
  refuse(x=>delete x.approval);
  refuse(x=>delete x.deployment);
  refuse(x=>delete x.run);
  assert.deepEqual(admit({headers:{host:'synthetic-vd-preview-01.vercel.app'}}),{admitted:false});
});

test('deployment receipt must be protected, ready, and match exact origin and source', () => {
  refuse(x=>x.deployment.target='production');
  refuse(x=>x.deployment.protected=false);
  refuse(x=>x.deployment.state='BUILDING');
  refuse(x=>x.deployment.id='dpl_another012345');
  refuse(x=>x.deployment.origin='https://different.vercel.app');
  refuse(x=>x.deployment.repository='other/va-dunu');
  refuse(x=>x.deployment.ref='main');
  refuse(x=>x.deployment.commit='b'.repeat(40));
  refuse(x=>x.approval.origin=x.deployment.origin='https://theghanatable.com');
  refuse(x=>x.approval.origin=x.deployment.origin='https://synthetic-vd-preview-01.vercel.app/path');
});

test('runner identity cannot be shared with a different repo, commit, branch or attempt', () => {
  refuse(x=>x.run.syntheticOnly=false);
  refuse(x=>x.run.ref='integration/hosting-native-experience');
  refuse(x=>x.run.repository='other/va-dunu');
  refuse(x=>x.run.commit='b'.repeat(40));
  refuse(x=>x.run.id='100001-2');
});

const ownerSubject = '11111111-1111-4111-8111-111111111111';
const otherSubject = '22222222-2222-4222-8222-222222222222';
const identityToken = 'fixture.header.token';

function subjectHarness({ authenticate } = {}) {
  let envelope = candidate(), ts = start, calls = 0;
  const fetchImpl = async (url, init) => {
    calls++;
    assert.equal(String(url),'https://synthetic-shared-table.supabase.co/auth/v1/user');
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.Authorization,'Bearer ' + identityToken);
    const sample = { id:ownerSubject, aud:'authenticated',role:'authenticated',
      is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z' };
    return authenticate ? authenticate(sample) : Response.json(sample);
  };
  const verifyIdentity = createSupabaseIdentityVerifier({
    projectUrl:'https://synthetic-shared-table.supabase.co',publishableKey:'sb_publishable_fixture',fetchImpl,
  });
  const verify = createProtectedHostVerifier({
    readTrustedAdmission:async () => {
      if (envelope instanceof Error) throw envelope;
      return envelope;
    },verifyIdentity,now:() => ts,
  });
  return { verify, get calls(){return calls;}, revoke(){envelope = null;},
    unavailable(){envelope = new Error('private');}, replaceRun(){
      envelope = candidate();
      envelope.approval.run = envelope.run.id = '100001-2';
    }, expire(){ts = end;}, unsafe(){envelope.deployment.protected = false;} };
}

test('protected identity returns only a confirmed subject, never a host or table grant', async () => {
  const h = subjectHarness({authenticate:user => Response.json({...user,id:otherSubject,
    app_metadata:{role:'host'},user_metadata:{ownerId:ownerSubject} })});
  assert.equal(await h.verify(identityToken),otherSubject);
  assert.equal(h.calls,1);
  const guest = subjectHarness({authenticate:user => Response.json({...user,is_anonymous:true})});
  assert.equal(await guest.verify(identityToken),null);
  const bad = subjectHarness({authenticate:() => Response.json({error:'private'},{status:403})});
  assert.equal(await bad.verify(identityToken),null);
});

test('untrusted or unavailable admission cannot start the identity lookup', async () => {
  for (const mode of ['revoke','unavailable','unsafe','expire']) {
    const h = subjectHarness();
    h[mode]();
    assert.equal(await h.verify(identityToken),null);
    assert.equal(h.calls,0);
  }
  const h = subjectHarness();
  assert.equal(await h.verify({ token:identityToken, ...candidate() }),null);
  assert.equal(await h.verify('read-reference-or-guest-pass'),null);
  assert.equal(h.calls,0);
});

test('expiry, revocation, and replacement of the approved run refuse in-flight verification', async () => {
  for (const mode of ['expire','revoke','replaceRun','unavailable']) {
    let entered, complete;
    const inFlight = new Promise(resolve=>{ entered = resolve; });
    const response = new Promise(resolve=>{ complete = resolve; });
    const h = subjectHarness({authenticate:user=>{ entered(user); return response; }});
    const verdict = h.verify(identityToken);
    const user = await inFlight;
    h[mode]();
    complete(Response.json(user));
    assert.equal(await verdict,null);
    assert.equal(h.calls,1);
  }
});
