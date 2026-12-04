import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import postgres from 'postgres';
import { createPostgresInstacartAdmission, instacartSubjectDigest } from '../../server/instacartAdmission.mjs';

// Never pick up a deployed database URL, credentials, default port, or PGHOST.
// Deliberate fixture setup, separate from default npm test.
if (process.env.VA_DUNU_INSTACART_DISPOSABLE_PG !== '1') throw Error('Opt in to the disposable loopback fixture.');
const database = 'va_dunu_instacart_qualification';
const connection = {
  host: '127.0.0.1', port: 15479, database, ssl: false,
  connect_timeout: 2, idle_timeout: 8, prepare: false,
};
const admin = postgres({
  ...connection, username: 'postgres', password: 'disposable-instacart-admin',
  max: 1, connection: { application_name: 'instacart_test_admin' },
});
const runtime = variant => postgres({
  ...connection, username: 'instacart_disposable_login', password: 'disposable-instacart-runtime',
  max: 4, connection: { application_name: 'instacart_test_runtime_' + variant },
});
const policy = Object.freeze({
  namespace: 'va-dunu-instacart-development', windowMs: 60_000, globalAttempts: 12, subjectAttempts: 3,
});
const digests = Array.from({ length: 8 }, (_, index) => instacartSubjectDigest('https://synthetic.example', 'fixture-tester-' + index));

test('Postgres 17: independent connections contend under both caps, and queued attempts respect revocation', { timeout: 20000 }, async () => {
  const a = runtime('a'), b = runtime('b');
  const admit = [a, b].map(createPostgresInstacartAdmission);
  try {
    const [ownerStatement] = await admin`SELECT current_database() AS name, pg_get_userbyid(datdba) AS owner,
      current_setting('server_version_num')::int AS version,
      NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname = 'instacart_qualification') AS empty
      FROM pg_database WHERE datname = current_database()`;
    assert.deepEqual([ownerStatement?.name, ownerStatement?.owner, ownerStatement?.empty], [database, 'postgres', true]);
    assert.equal(Math.floor(ownerStatement.version / 10_000), 17, 'target PostgreSQL major');
    await admin.unsafe(await readFile(new URL('../../supabase/qualification/instacart_admission.sql', import.meta.url), 'utf8'));
    await admin.unsafe(`CREATE ROLE instacart_disposable_login LOGIN NOINHERIT PASSWORD 'disposable-instacart-runtime';
      GRANT va_dunu_instacart_qualification_runtime TO instacart_disposable_login;`);
    await admin`INSERT INTO instacart_qualification.testers(subject_hash, active)
      SELECT digest, true FROM unnest(${digests}::text[]) AS digest`;
    const pids = await Promise.all([a, b].map(async sql => (await sql`SELECT pg_backend_pid() AS pid`)[0].pid));
    assert.notEqual(pids[0], pids[1], 'work is from different database sessions');
    await assert.rejects(a`SELECT instacart_qualification.consume_attempt(${digests[0]})`, { code: '42501' });
    await assert.rejects(a.begin(async tx => {
      await tx`SET LOCAL ROLE va_dunu_instacart_qualification_runtime`;
      await tx`SELECT * FROM instacart_qualification.attempts`;
    }), { code: '42501' });
    assert.equal(await admit[0].isAdmitted('a'.repeat(64)), false);
    for (const channel of admit) assert.equal(await channel.isAdmitted(digests[0]), true);

    const one = await Promise.all(Array.from({ length: 16 }, (_, index) => admit[index % 2].consumeSharedBudget(digests[0], policy)));
    assert.equal(one.filter(Boolean).length, 3);
    const [{ count: personal }] = await admin`SELECT count(*)::int AS count FROM instacart_qualification.attempts`;
    assert.equal(personal, 3, 'rejected attempts did not write rows');

    // Contend simultaneously across multiple users; each user is below their individual cap.
    await admin`UPDATE instacart_qualification.attempts SET attempted_at = now() - interval '61 seconds'`;
    const across = await Promise.all(digests.flatMap((tester, index) =>
      [admit[index % 2].consumeSharedBudget(tester, policy), admit[(index + 1) % 2].consumeSharedBudget(tester, policy)]));
    assert.equal(across.filter(Boolean).length, 12);
    const [{ count: total }] = await admin`SELECT count(*)::int AS count FROM instacart_qualification.attempts`;
    assert.equal(total, 12, 'expired rows were removed; accepted attempts were counted once');
    assert.equal(await admit[1].consumeSharedBudget(digests.at(-1), policy), false);

    // Operator holds a row update while a qualified second connection attempts admission.
    // Release before the deliberately short runtime lock deadline. A previously read true is not authorization.
    const revoked = digests.at(-1);
    await admin`UPDATE instacart_qualification.attempts SET attempted_at = now() - interval '61 seconds'`;
    assert.equal(await admit[1].isAdmitted(revoked), true);
    let attempt;
    let observedWait = false;
    await admin.begin(async tx => {
      await tx`UPDATE instacart_qualification.testers SET active = false WHERE subject_hash = ${revoked}`;
      attempt = admit[1].consumeSharedBudget(revoked, policy);
      // Install a handler immediately: a slow machine might hit the bounded SQL lock timeout.
      void attempt.catch(() => {});
      const stop = Date.now() + 350;
      while (Date.now() < stop) {
        const [result] = await tx`SELECT EXISTS (
          SELECT 1 FROM pg_stat_activity WHERE application_name = 'instacart_test_runtime_b'
          AND wait_event_type = 'Lock' AND query LIKE '%consume_attempt%'
        ) AS waiting`;
        if (result.waiting) { observedWait = true; break; }
        // pg_stat_activity values may be cached for a transaction.
        await tx`SELECT pg_stat_clear_snapshot()`;
        await delay(10);
      }
    });
    assert(observedWait, 'budget call reached the revocation lock on another connection');
    assert.equal(await attempt, false, 'uses the post-revocation value');
    assert.equal(await admit[0].isAdmitted(revoked), false);
    assert.equal(await admit[0].consumeSharedBudget(revoked, policy), false);
    const [{ count: active }] = await admin`SELECT count(*)::int AS count
      FROM instacart_qualification.attempts WHERE attempted_at > now() - interval '60 seconds'`;
    assert.equal(active, 0);
    assert.equal(await admit[0].consumeSharedBudget(digests[0], policy), true, 'another tester still works');
  } finally {
    await Promise.all([admin.end({ timeout: 1 }), a.end({ timeout: 1 }), b.end({ timeout: 1 })]);
  }
});
