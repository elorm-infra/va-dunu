import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSharedTable } from '../packages/core/src/gathering/sharedTable.ts';
import { createTableIdentityRehearsal } from '../qualification/shared-table/identityModel.mjs';
import { openQualificationClaims } from '../qualification/shared-table/claimStore.mjs';

const draft = name => createSharedTable(name, [
  { id: 'jollof', dish: 'Party Jollof', portions: 12, recipeRef: 'VD-009', bringBy: '18:00', hostOwned: true },
  { id: 'stew', dish: 'Red Red', portions: 6, recipeRef: 'VD-012', bringBy: '17:50', hostOwned: false },
]);
const claim = { kind: 'claim', slotId: 'stew', revision: 1, method: 'cook' };
const release = { kind: 'release', slotId: 'stew' };
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'va-dunu-identity-fixture-'));
  const a = openQualificationClaims(join(dir, 'alpha.sqlite'), draft('Sunday table'));
  const b = openQualificationClaims(join(dir, 'beta.sqlite'), draft('Monday table'));
  t.after(async () => { a.close(); b.close(); await rm(dir, { recursive: true, force: true }); });
  let time = 1_000;
  const confirmed = new Map([['session-a', 'owner-a'], ['session-b', 'owner-b']]);
  return {
    clock: ms => { time += ms; }, confirmed,
    service: createTableIdentityRehearsal({
      verifyHost: async value => confirmed.get(value),
      tables: [{ tableId: 'alpha', owner: 'owner-a', claims: a }, { tableId: 'beta', owner: 'owner-b', claims: b }],
      now: () => time,
    }),
  };
}

test('verified host can publish only their own table; forwarded menu has public read only', async t => {
  const { service: s, confirmed } = await setup(t);
  assert.equal((await s.publish('alpha')).reason, 'host-required');
  assert.equal((await s.publish('alpha', 'session-b')).reason, 'host-required');
  assert.equal((await s.issuePass('alpha', 'session-a', 'guest-one')).reason, 'menu-unavailable');
  const opened = await s.publish('alpha', 'session-a');
  assert.equal(opened.ok, true);
  const { readLink } = opened;
  const open = s.publicMenu(readLink);
  assert.deepEqual(Object.keys(open.menu.slots[1]), ['id', 'dish', 'portions', 'bringBy', 'coverage']);
  assert.equal(s.redeem('alpha', readLink).reason, 'pass-unavailable');
  assert.equal(s.guestAction('alpha', readLink, 'claim-one', claim).reason, 'guest-required');
  confirmed.delete('session-a');
  assert.equal((await s.issuePass('alpha', 'session-a', 'guest-one')).reason, 'host-required');
  assert.equal((await s.stopSharing('alpha', 'session-b')).reason, 'host-required');
});

test('passes are single-use, expire, scope to one table and confer only the member’s actions', async t => {
  const { service: s, clock } = await setup(t);
  await s.publish('alpha', 'session-a');
  await s.publish('beta', 'session-b');
  const { guestPass: short } = await s.issuePass('alpha', 'session-a', 'guest-short', 20);
  clock(20);
  assert.equal(s.redeem('alpha', short).reason, 'pass-unavailable');
  const one = await s.issuePass('alpha', 'session-a', 'guest-one');
  const two = await s.issuePass('alpha', 'session-a', 'guest-two');
  assert.equal(s.publicMenu(one.guestPass).reason, 'menu-unavailable');
  assert.equal(s.redeem('beta', one.guestPass).reason, 'pass-unavailable');
  const first = s.redeem('alpha', one.guestPass);
  assert.equal(first.ok, true);
  assert.equal(s.redeem('alpha', one.guestPass).reason, 'pass-unavailable');
  const second = s.redeem('alpha', two.guestPass);
  assert.equal(s.guestAction('beta', first.session, 'take-elsewhere', claim).reason, 'guest-required');
  assert.equal(s.guestAction('alpha', first.session, 'take-mine', claim).ok, true);
  assert.equal(s.guestAction('alpha', second.session, 'bad-release', release).reason, 'not-your-claim');
  assert.equal(s.guestMenu('alpha', second.session).menu.slots[1].mine, false);
});

test('host reissues recovery for the same claim; revocation ends the session without deleting the claim', async t => {
  const { service: s, clock } = await setup(t);
  const { readLink } = await s.publish('alpha', 'session-a', 60_000);
  const { guestPass } = await s.issuePass('alpha', 'session-a', 'guest-one');
  const first = s.redeem('alpha', guestPass);
  assert.equal(s.guestAction('alpha', first.session, 'take-mine', claim).ok, true);
  const { guestPass: replacement } = await s.issuePass('alpha', 'session-a', 'guest-one');
  assert.equal(s.guestAction('alpha', first.session, 'lost-release', release).reason, 'guest-required');
  const recovered = s.redeem('alpha', replacement);
  assert.equal(s.guestMenu('alpha', recovered.session).menu.slots[1].mine, true);
  await s.revokeGuest('alpha', 'session-a', 'guest-one');
  assert.equal(s.guestMenu('alpha', recovered.session).reason, 'guest-required');
  assert.equal(s.publicMenu(readLink).menu.slots[1].coverage, 'covered');
  clock(60_000);
  assert.equal(s.publicMenu(readLink).reason, 'menu-unavailable');
});

test('ending sharing ends both public link and old sessions without reopening dishes', async t => {
  const { service: s } = await setup(t);
  const { readLink } = await s.publish('alpha', 'session-a');
  const { guestPass } = await s.issuePass('alpha', 'session-a', 'guest-one');
  const { session } = s.redeem('alpha', guestPass);
  assert.equal(s.guestAction('alpha', session, 'take-mine', claim).ok, true);
  assert.equal((await s.stopSharing('alpha', 'session-a')).ok, true);
  assert.equal(s.publicMenu(readLink).reason, 'menu-unavailable');
  assert.equal(s.guestMenu('alpha', session).reason, 'guest-required');
  const next = await s.publish('alpha', 'session-a');
  assert.notEqual(next.readLink, readLink);
  assert.equal(s.publicMenu(next.readLink).menu.slots[1].coverage, 'covered');
  assert.equal(s.guestAction('alpha', session, 'old-release', release).reason, 'guest-required');
});
