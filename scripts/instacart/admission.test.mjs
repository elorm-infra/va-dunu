import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { createInstacartTesterAuthenticator, createPostgresInstacartAdmission,
  instacartSubjectDigest } from '../../server/instacartAdmission.mjs';
import { createDedicatedInstacartQualification } from '../../server/instacartQualification.mjs';
import { DEVELOPMENT_ROUTE, DEVELOPMENT_UPSTREAM } from '../../server/instacartDevelopment.mjs';

const issuer = 'https://issuer.example/va-dunu-instacart';
const audience = 'va-dunu-instacart-qualification:local';
const keyId = 'instacart-qualification-v1';
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const clock = 1_800_000_000;
const subject = 'test-cook-123';
const privateOrigin = 'https://grocery-qualification.example';
const baseClaims = { iss: issuer, aud: audience, sub: subject, iat: clock - 1, exp: clock + 120 };
const baseHeader = { typ: 'JWT', alg: 'EdDSA', kid: keyId };
const expectedPolicy = Object.freeze({ namespace: 'va-dunu-instacart-development', windowMs: 60_000, globalAttempts: 12, subjectAttempts: 3 });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = (claims = {}, header = {}, signingKey = privateKey) => {
  const raw = encode({ ...baseHeader, ...header }) + '.' + encode({ ...baseClaims, ...claims });
  return raw + '.' + sign(null, Buffer.from(raw), signingKey).toString('base64url');
};
const request = (jwt, fixtureId = 'light-soup') => new Request(privateOrigin + DEVELOPMENT_ROUTE, {
  method: 'POST', headers: { origin: privateOrigin, 'content-type': 'application/json', authorization: 'Bearer ' + jwt },
  body: JSON.stringify({ fixtureId }),
});

test('independent Ed25519 audience and allowlist gate expires and rejects tampering, wrong role, issuer or audience', async () => {
  let allowed = true;
  let admissions = 0;
  const digest = instacartSubjectDigest(issuer, subject);
  const auth = createInstacartTesterAuthenticator({
    issuer, audience, keyId, publicKey, now: () => clock * 1000,
    isAdmitted: candidate => { admissions++; assert.equal(candidate, digest); return allowed; },
  });
  const signed = token();
  assert.equal(await auth(request(signed)), digest);
  assert.equal(await auth(request(signed), { signal: AbortSignal.abort() }), null);
  const outsider = generateKeyPairSync('ed25519').privateKey;
  const invalid = [
    token({ aud: ['hosting', audience] }), token({ aud: 'hosting' }), token({ iss: 'https://outside.example' }),
    token({ exp: clock }), token({ exp: clock + 301 }), token({ iat: clock + 1 }), token({ nbf: clock + 1 }),
    token({ sub: 'raw/email@example.com' }), token({}, { alg: 'none' }), token({}, { kid: 'different-key' }),
    token({}, { jku: 'https://outside.example' }), token({}, {}, outsider), signed + ', Bearer ' + signed,
  ];
  for (const jwt of invalid) assert.equal(await auth(request(jwt)), null);
  assert.equal(admissions, 1);
  allowed = false;
  assert.equal(await auth(request(signed)), null);
  assert.equal(admissions, 2);
  assert.equal(createInstacartTesterAuthenticator({ issuer, audience: 'hosting', keyId, publicKey, isAdmitted: () => true }), null);
});

test('dedicated composition denies absent/failed bindings; admitted synthetic list uses the pinned transport', async () => {
  const dbCalls = [];
  let allow = true;
  const database = {
    async begin(mode, work) {
      assert.equal(mode, 'isolation level read committed');
      return work(async (query, ...values) => {
        const stmt = query.join('?');
        dbCalls.push(stmt);
        if (values.length) assert.deepEqual(values, [instacartSubjectDigest(issuer, subject)]);
        return [{ allowed: allow }];
      });
    },
  };
  const acceptedToken = token({ iat: Math.floor(Date.now() / 1000) - 1, exp: Math.floor(Date.now() / 1000) + 90 });
  const adapter = createPostgresInstacartAdmission(database);
  assert.equal(adapter.consumeSharedBudget(instacartSubjectDigest(issuer, subject), { ...expectedPolicy, globalAttempts: 13 }), false);
  assert.equal(await adapter.isAdmitted('bad-digest'), false);
  assert.deepEqual(dbCalls, []);
  let calls = 0;
  const config = {
    enabled: true, environment: 'development', privateOrigin, issuer, audience, keyId, publicKey, database,
    developmentKey: 'synthetic-key-not-live',
    async fetchImpl(url, options) {
      calls++;
      assert.equal(url, DEVELOPMENT_UPSTREAM);
      const { line_items } = JSON.parse(options.body);
      assert.deepEqual(line_items.map(row => row.name), ['Goat', 'Tomatoes']);
      const response = Response.json({ products_link_url: 'https://www.instacart.com/store/shopping_lists/123' });
      Object.defineProperty(response, 'url', { value: url });
      return response;
    },
  };
  assert.equal((await createDedicatedInstacartQualification({ ...config, database: undefined })(request(acceptedToken))).status, 503);
  assert.equal((await createDedicatedInstacartQualification({ ...config, environment: 'production' })(request(acceptedToken))).status, 503);
  assert.equal((await createDedicatedInstacartQualification(config)(request(acceptedToken))).status, 200);
  assert.equal(calls, 1);
  assert(dbCalls.includes('SELECT instacart_qualification.consume_attempt(?) AS allowed'));
  allow = false;
  assert.equal((await createDedicatedInstacartQualification(config)(request(acceptedToken))).status, 403);
  assert.equal(calls, 1);
  const broken = { begin: async () => { throw Error('database unavailable'); } };
  assert.equal((await createDedicatedInstacartQualification({ ...config, database: broken })(request(acceptedToken))).status, 503);
  assert.equal(calls, 1);
});

const wasmPackage = process.env.VA_DUNU_PGLITE_TEST_MODULE;
test('disposable PostgreSQL engine applies SQL, enforces permissions and atomically limits the rolling budget', { skip: !wasmPackage }, async () => {
  const { PGlite } = await import(pathToFileURL(wasmPackage).href);
  const pg = new PGlite(); // In-memory, no network service and no operator credentials.
  const sql = {
    begin: (_mode, work) => pg.transaction(tx =>
      work((template, ...params) => tx.query(template.reduce((acc, part, i) => acc + (i ? '$' + i : '') + part, ''), params).then(result => result.rows))),
  };
  try {
    await pg.exec(await readFile(new URL('../../supabase/qualification/instacart_admission.sql', import.meta.url), 'utf8'));
    const candidates = ['test-cook-123', 'test-cook-124', 'test-cook-125', 'test-cook-126', 'test-cook-127']
      .map(value => instacartSubjectDigest(issuer, value));
    for (const digest of candidates) await pg.query('INSERT INTO instacart_qualification.testers VALUES ($1, true)', [digest]);
    await pg.exec('CREATE ROLE instacart_outside NOLOGIN');
    await assert.rejects(pg.transaction(async tx => {
      await tx.exec('SET LOCAL ROLE instacart_outside');
      await tx.query('SELECT instacart_qualification.consume_attempt($1)', [candidates[0]]);
    }), { code: '42501' });
    await assert.rejects(pg.transaction(async tx => {
      await tx.exec('SET LOCAL ROLE va_dunu_instacart_qualification_runtime');
      await tx.query('SELECT * FROM instacart_qualification.testers');
    }), { code: '42501' });
    const adapter = createPostgresInstacartAdmission(sql);
    assert.equal(await adapter.isAdmitted(candidates[0]), true);
    const attempts = await Promise.all(Array.from({length: 25}, (_, index) =>
      adapter.consumeSharedBudget(candidates[index % candidates.length], expectedPolicy)));
    assert.equal(attempts.filter(Boolean).length, 12, 'all-caller cap');
    for (let i = 0; i < candidates.length; i++) assert(attempts.filter((allowed,index) => index % candidates.length === i && allowed).length <= 3);
    assert.equal(await adapter.consumeSharedBudget(candidates[4], expectedPolicy), false);
    await pg.exec("UPDATE instacart_qualification.attempts SET attempted_at = statement_timestamp() - interval '61 seconds'");
    assert.equal(await adapter.consumeSharedBudget(candidates[4], expectedPolicy), true);
    await pg.query('UPDATE instacart_qualification.testers SET active = false WHERE subject_hash = $1', [candidates[4]]);
    assert.equal(await adapter.isAdmitted(candidates[4]), false);
    assert.equal(await adapter.consumeSharedBudget(candidates[4], expectedPolicy), false);
    const [{ count }] = (await pg.query('SELECT pg_catalog.count(*)::int AS count FROM instacart_qualification.attempts')).rows;
    assert.equal(count, 1, 'expired records trimmed; revoked tester added nothing');
  } finally {
    await pg.close();
  }
});
