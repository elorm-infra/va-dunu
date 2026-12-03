import { mkdir, writeFile } from 'node:fs/promises';

// These values come from Actions, but retain only strict ID shapes and fixed codes.
const { GITHUB_SHA: sha, GITHUB_RUN_ID: run, HOSTED_STEP_OUTCOME: outcome } = process.env;
const report = {
  schema: 1,
  sha: /^[a-f0-9]{40}$/.test(sha ?? '') ? sha : undefined,
  run: /^\d+$/.test(run ?? '') ? run : undefined,
  phases: [{
    name: outcome === 'failure' || outcome === 'success' || outcome === 'cancelled' ? 'hosted-run' : 'setup',
    status: 'failed',
    code: outcome === 'failure' || outcome === 'success' || outcome === 'cancelled' ? 'HOSTED_REPORT_MISSING' : 'HOSTED_RUN_NOT_STARTED',
  }],
  cleanup: false,
  qualified: false,
};
await mkdir('qualification-evidence', { recursive: true });
try {
  await writeFile('qualification-evidence/result.json', JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error?.code !== 'EEXIST') throw error;
}
