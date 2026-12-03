import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./setup-evidence.mjs', import.meta.url));
const sha = 'a'.repeat(40);

test('setup evidence is sanitized, explicitly failed and never overwrites a run report', async () => {
  for (const [outcome, code] of [['skipped', 'HOSTED_RUN_NOT_STARTED'], ['failure', 'HOSTED_REPORT_MISSING']]) {
    const cwd = await mkdtemp(join(tmpdir(), 'va-dunu-setup-evidence-'));
    try {
      const execute = (env) => spawnSync(process.execPath, [script], { cwd, env });
      const filename = join(cwd, 'qualification-evidence', 'result.json');
      assert.equal(execute({ HOSTED_STEP_OUTCOME: outcome, GITHUB_SHA: sha, GITHUB_RUN_ID: '808', SECRET: 'must not appear' }).status, 0);
      const report = await readFile(filename, 'utf8');
      assert.deepEqual(JSON.parse(report), {
        schema: 1, sha, run: '808',
        phases: [{ name: outcome === 'skipped' ? 'setup' : 'hosted-run', status: 'failed', code }],
        cleanup: false, qualified: false,
      });
      assert.equal(execute({ HOSTED_STEP_OUTCOME: 'success', GITHUB_SHA: 'ignored' }).status, 0);
      assert.equal(await readFile(filename, 'utf8'), report);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }
});
