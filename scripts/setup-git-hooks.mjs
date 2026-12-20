import { execFileSync } from 'node:child_process';

if (process.env.CI) {
  process.exit(0);
}

try {
  execFileSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' });
} catch {
  process.exit(0);
}

execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' });
