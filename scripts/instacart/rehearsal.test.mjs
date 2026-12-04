import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import test from 'node:test';
import { createInstacartRehearsalServer, rehearseInstacartHandoff } from './rehearsal.mjs';

const POLICIES = [
  ['party-jollof', ['Long-grain rice', 'Tomatoes'], ['Water']],
  ['light-soup', ['Goat', 'Tomatoes'], ['Prekese']],
  ['groundnut-stew', ['Unsweetened peanut butter', 'Onion'], ['Salt']],
];

test('fixed recipes go through the protected handler and keep specialty, unmeasured and cooking-only lines local', async () => {
  for (const [id, eligible, manual] of POLICIES) {
    const result = await rehearseInstacartHandoff(id, 'ready');
    assert.equal(result.state, 'shopping_list_ready');
    assert.equal(result.expiresInDays, 1);
    assert.deepEqual(result.eligibleNames, eligible);
    assert.deepEqual(result.manualNames, manual);
    assert.deepEqual(result.localLines.map(row => row.name), [...eligible, ...manual]);
    assert(!('shoppingListUrl' in result), 'no live-looking provider link escapes the rehearsal');
  }
});

test('provider rejection or a checkout-shaped URL leaves all lines local, without a link or expiry', async () => {
  for (const [id, eligible, manual] of POLICIES) {
    for (const scenario of ['rejected', 'invalid']) {
      const result = await rehearseInstacartHandoff(id, scenario);
      assert.equal(result.state, 'provider_unavailable');
      assert.equal(result.expiresInDays, null);
      assert.deepEqual(result.localLines.map(row => row.name), [...eligible, ...manual]);
      assert(!('shoppingListUrl' in result));
    }
  }
  assert.equal(await rehearseInstacartHandoff('unknown', 'ready'), null);
  assert.equal(await rehearseInstacartHandoff('light-soup', 'real'), null);
});

test('loopback entry supports only the fixed form, blocks unknown inputs and never renders a buy or external link', async () => {
  const server = createInstacartRehearsalServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  function open(path, options = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, path, ...options }, res => {
        res.setEncoding('utf8');
        let body = '';
        res.on('data', chunk => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      });
      req.on('error', reject);
      req.end();
    });
  }
  try {
    const start = await open('/');
    assert.equal(start.status, 200);
    assert.match(start.body, /Local simulation only/);
    assert.equal(start.headers['cache-control'], 'no-store');
    assert.match(start.headers['content-security-policy'], /default-src 'none'/);
    const ready = await open('/?fixture=light-soup&scenario=ready');
    assert.match(ready.body, /Mock shopping list ready/);
    assert.match(ready.body, /Stays local<\/h3><ul><li>Prekese/);
    assert.doesNotMatch(ready.body, /https?:|<a\s/i);
    for (const scenario of ['invalid', 'rejected']) {
      const failure = await open('/?fixture=light-soup&scenario=' + scenario);
      assert.match(failure.body, /Nothing was handed off/);
      assert.match(failure.body, /Full local list.*Goat.*Tomatoes.*Prekese/s);
      assert.doesNotMatch(failure.body, /Eligible for the provider|expiry|<a\s/);
    }
    assert.equal((await open('/?fixture=light-soup&fixture=party-jollof')).status, 400);
    assert.equal((await open('/?fixture=light-soup&scenario=ready&list=user-supplied')).status, 400);
    assert.equal((await open('/?fixture=unknown&scenario=ready')).status, 400);
    assert.equal((await open('/', { method: 'POST' })).status, 404);
    assert.equal((await open('/', { headers: { Host: 'other.local' } })).status, 404);
    assert.equal((await open('/api/qualification/instacart/shopping-list')).status, 404);
  } finally {
    server.close();
  }
});
