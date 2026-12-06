import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSharedTable } from '../packages/core/src/gathering/sharedTable.ts';
import { openQualificationClaims } from '../qualification/shared-table/claimStore.mjs';

test('independent guest sessions produce one claim, one durable receipt, and one usable release', async t => {
  const work = await mkdtemp(join(tmpdir(), 'va-dunu-synthetic-table-'));
  const file = join(work, 'qualification-only.sqlite');
  const fixture = createSharedTable('Synthetic Sunday supper', [
    { id: 'stew', dish: 'Red Red', recipeRef: 'VD-012', portions: 6, bringBy: '17:45', hostOwned: false },
  ]);
  const sessions = [{ token: randomUUID(), name: 'guest-a' }, { token: randomUUID(), name: 'guest-b' }];
  const stores = sessions.map(() => openQualificationClaims(file, fixture));
  t.after(async () => { for (const store of stores) store.close(); await rm(work, { recursive: true, force: true }); });
  const server = createServer(async (req, res) => {
    const send = (status, value) => res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      .end(JSON.stringify(value));
    try {
      const index = sessions.findIndex(s => 'Bearer ' + s.token === req.headers.authorization);
      if (index < 0) return send(403, { ok: false });
      const { name } = sessions[index];
      if (req.url === '/menu' && req.method === 'GET') return send(200, stores[index].view(name));
      if (req.url !== '/menu/commit' || req.method !== 'POST') return send(404, { ok: false });
      const intent = req.headers['x-fixture-intent'];
      if (typeof intent !== 'string' || !/^[a-z-]{3,32}$/.test(intent)) return send(400, { ok: false });
      const buffer = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > 1024) return send(413, { ok: false });
        buffer.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(buffer).toString('utf8'));
      // This HTTP surface only exercises fixed synthetic commands and slots, not general authorization.
      const cmd = body.kind === 'claim' ? { kind: 'claim', slotId: 'stew', revision: 1, method: 'cook' }
        : body.kind === 'release' ? { kind: 'release', slotId: 'stew' } : null;
      if (!cmd) return send(400, { ok: false });
      const result = stores[index].apply(name, intent, cmd);
      return send(result.ok ? 200 : 409, result);
    } catch {
      return send(400, { ok: false });
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const request = async (who, intent, kind) => {
    const headers = { Authorization: 'Bearer ' + who.token };
    if (kind) headers['x-fixture-intent'] = intent;
    const res = await fetch(origin + (kind ? '/menu/commit' : '/menu'), {
      method: kind ? 'POST' : 'GET', headers, body: kind ? JSON.stringify({ kind }) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  assert.equal((await request({ token: randomUUID() })).status, 403);
  const results = await Promise.all(sessions.map(who => request(who, 'claim-first', 'claim')));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const winnerIndex = results.findIndex(r => r.status === 200);
  const winner = sessions[winnerIndex], other = sessions[1 - winnerIndex];
  assert.equal(results[1 - winnerIndex].body.reason, 'already-claimed');
  const observed = (await request(other)).body;
  assert.equal(observed.slots[0].coverage, 'covered');
  assert.equal(observed.slots[0].mine, false);
  assert.equal(JSON.stringify(observed).includes(winner.name), false);
  assert.deepEqual(await request(winner, 'claim-first', 'claim'), results[winnerIndex]);
  assert.equal((await request(winner, 'claim-first', 'release')).body.reason, 'intent-conflict');
  assert.equal((await request(other, 'release-first', 'release')).body.reason, 'not-your-claim');
  const reopened = openQualificationClaims(file, fixture);
  try {
    assert.equal(reopened.view(winner.name).slots[0].mine, true);
    assert.deepEqual(reopened.apply(winner.name, 'claim-first', { kind: 'claim', slotId: 'stew', revision: 1, method: 'cook' }), { ok: true });
  } finally { reopened.close(); }
  assert.equal((await request(winner, 'release-own', 'release')).status, 200);
  assert.equal((await request(other, 'claim-after-release', 'claim')).status, 200);
  assert.equal((await request(other)).body.slots[0].mine, true);
});
