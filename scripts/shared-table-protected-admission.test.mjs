import assert from 'node:assert/strict';
import test from 'node:test';
import { protectedSharedTableAdmission as admit } from '../qualification/shared-table/protectedAdmission.mjs';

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
