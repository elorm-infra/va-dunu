import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { assemblePages, generateSha256Manifest } from './assemble-pages.mjs';

test('assemblePages generates deterministic SHA256SUMS.txt covering dist/ and dist/mobile/ without self-hashing', () => {
  const rootDir = mkdtempSync(join(tmpdir(), 'va-dunu-assemble-'));
  try {
    const webDist = join(rootDir, 'dist');
    const mobileDist = join(rootDir, 'apps', 'mobile', 'dist');
    mkdirSync(join(webDist, 'assets'), { recursive: true });
    mkdirSync(join(mobileDist, '_expo', 'static'), { recursive: true });

    writeFileSync(join(webDist, 'index.html'), '<!doctype html><html><head></head><body>Web</body></html>\n');
    writeFileSync(join(webDist, 'assets', 'app.js'), 'console.log("web");\n');
    // Seed a stale SHA256SUMS.txt to confirm it is never included in the manifest.
    writeFileSync(join(webDist, 'SHA256SUMS.txt'), '0000000000000000000000000000000000000000000000000000000000000000  stale.txt\n');

    writeFileSync(join(mobileDist, 'index.html'), '<!doctype html><html><head><title>Mobile</title></head><body>Mobile</body></html>\n');
    writeFileSync(
      join(mobileDist, 'manifest.webmanifest'),
      JSON.stringify({ name: 'Va Dunu', icons: [{ src: './icons/icon.png' }] }, null, 2)
    );
    writeFileSync(join(mobileDist, '_expo', 'static', 'entry.js'), 'console.log("mobile");\n');

    const firstRun = assemblePages({ rootDir, mobileBase: '/mobile' });
    const manifestPath = join(webDist, 'SHA256SUMS.txt');
    const firstContent = readFileSync(manifestPath, 'utf8');

    assert.equal(firstRun.manifestPath, manifestPath);
    const lines = firstContent.trimEnd().split('\n');
    const paths = lines.map((line) => {
      const match = /^([0-9a-f]{64})  (.+)$/.exec(line);
      assert.ok(match, `Expected standard sha256sum line format, got: ${line}`);
      return match[2];
    });

    assert.deepEqual(paths, [
      'assets/app.js',
      'index.html',
      'mobile/_expo/static/entry.js',
      'mobile/index.html',
      'mobile/manifest.webmanifest',
    ]);
    assert.ok(!paths.includes('SHA256SUMS.txt'), 'SHA256SUMS.txt must not hash itself');

    // Verify digests match post-rewrite contents (including rewritten mobile index.html and manifest.webmanifest).
    for (const line of lines) {
      const [expectedHash, relPath] = line.split('  ');
      const actualHash = createHash('sha256')
        .update(readFileSync(join(webDist, relPath)))
        .digest('hex');
      assert.equal(actualHash, expectedHash, `Digest mismatch for ${relPath}`);
    }

    // Re-running must be byte-for-byte deterministic.
    const secondRun = assemblePages({ rootDir, mobileBase: '/mobile' });
    assert.equal(secondRun.content, firstContent);
    assert.equal(readFileSync(manifestPath, 'utf8'), firstContent);

    // Confirm system sha256sum -c validates the generated manifest.
    execFileSync('sha256sum', ['-c', 'SHA256SUMS.txt'], { cwd: webDist, stdio: 'pipe' });
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('generateSha256Manifest sorts POSIX relative paths deterministically', () => {
  const dir = mkdtempSync(join(tmpdir(), 'va-dunu-sha-'));
  try {
    mkdirSync(join(dir, 'z-dir'), { recursive: true });
    mkdirSync(join(dir, 'a-dir'), { recursive: true });
    writeFileSync(join(dir, 'z-dir', 'b.txt'), 'b');
    writeFileSync(join(dir, 'a-dir', 'a.txt'), 'a');
    writeFileSync(join(dir, 'root.txt'), 'root');

    const { content, fileCount } = generateSha256Manifest(dir);
    assert.equal(fileCount, 3);
    const paths = content
      .trimEnd()
      .split('\n')
      .map((line) => line.split('  ')[1]);
    assert.deepEqual(paths, ['a-dir/a.txt', 'root.txt', 'z-dir/b.txt']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('vercel.json serves /SHA256SUMS.txt directly without SPA rewrite and with no-cache header', () => {
  const vercelConfig = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const spaRewrite = vercelConfig.rewrites.find((rule) => rule.destination === '/index.html');
  assert.ok(spaRewrite, 'vercel.json must define the catch-all SPA rewrite');

  const spaRegex = new RegExp(`^${spaRewrite.source}$`);
  assert.equal(spaRegex.test('/SHA256SUMS.txt'), false, '/SHA256SUMS.txt must be excluded from SPA rewrite');
  assert.equal(spaRegex.test('/about'), true, 'SPA routes should still rewrite to /index.html');
  assert.equal(spaRegex.test('/recipe/VD-009'), true, 'Nested SPA routes should still rewrite to /index.html');

  const checksumHeaderRule = vercelConfig.headers.find((rule) => rule.source === '/SHA256SUMS.txt');
  assert.ok(checksumHeaderRule, 'vercel.json must define headers for /SHA256SUMS.txt');
  assert.ok(
    checksumHeaderRule.headers.some((h) => h.key === 'Cache-Control' && h.value === 'no-cache'),
    '/SHA256SUMS.txt must set Cache-Control: no-cache'
  );
});

test('deploy.yml scopes job permissions, promotes verified web-dist, uploads release-checksums, and attests build provenance before Pages upload', () => {
  const deployYml = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');

  const jobsIndex = deployYml.indexOf('\njobs:');
  assert.ok(jobsIndex > 0, 'deploy.yml must contain jobs section');
  const workflowHeader = deployYml.slice(0, jobsIndex);
  assert.ok(!workflowHeader.includes('pages: write'), 'workflow-level permissions must not grant pages: write');
  assert.ok(!workflowHeader.includes('id-token: write'), 'workflow-level permissions must not grant id-token: write');
  assert.ok(!workflowHeader.includes('attestations: write'), 'workflow-level permissions must not grant attestations: write');

  const deployJobIndex = deployYml.indexOf('\n  deploy:');
  assert.ok(deployJobIndex > jobsIndex, 'deploy.yml must define deploy job');
  const buildJob = deployYml.slice(jobsIndex, deployJobIndex);
  const deployJob = deployYml.slice(deployJobIndex);

  // Build job permissions
  assert.match(buildJob, /permissions:\s*\n\s+contents:\s*read\s*\n\s+id-token:\s*write\s*\n\s+attestations:\s*write/);
  // Deploy job permissions
  assert.match(deployJob, /permissions:\s*\n\s+pages:\s*write\s*\n\s+id-token:\s*write/);

  // Build job promotes qualified web-dist instead of rebuilding
  assert.ok(!buildJob.includes('actions/checkout@'), 'build job must not re-checkout the repository');
  assert.ok(!buildJob.includes('actions/setup-node@'), 'build job must not set up Node.js');
  assert.ok(!/\bnpm\b/.test(buildJob), 'build job must not invoke npm');
  assert.ok(!/\bexpo\b/.test(buildJob), 'build job must not invoke expo');
  assert.ok(!buildJob.includes('assemble-pages.mjs'), 'build job must not re-run scripts/assemble-pages.mjs');

  // Artifact download, checksum verification, upload, and attestation steps before upload-pages-artifact
  const downloadIdx = buildJob.indexOf('actions/download-artifact@');
  const verifyIdx = buildJob.indexOf('sha256sum -c SHA256SUMS.txt');
  const uploadChecksumsIdx = buildJob.indexOf('actions/upload-artifact@');
  const attestIdx = buildJob.indexOf('actions/attest-build-provenance@');
  const uploadPagesIdx = buildJob.indexOf('actions/upload-pages-artifact@');

  assert.ok(downloadIdx > 0, 'build job must download web-dist artifact');
  assert.ok(verifyIdx > downloadIdx, 'sha256sum verification must run after downloading web-dist');
  assert.ok(uploadChecksumsIdx > verifyIdx, 'release-checksums upload must run after sha256sum verification');
  assert.ok(attestIdx > verifyIdx, 'attest-build-provenance must run after sha256sum verification');
  assert.ok(attestIdx < uploadPagesIdx, 'attest-build-provenance must run before upload-pages-artifact');

  assert.match(buildJob, /name:\s*web-dist\s*\n\s+path:\s*dist/);
  assert.match(buildJob, /working-directory:\s*dist\s*\n\s+run:\s*sha256sum -c SHA256SUMS\.txt/);
  assert.match(buildJob, /name:\s*release-checksums/);
  assert.match(buildJob, /path:\s*dist\/SHA256SUMS\.txt/);
  assert.match(buildJob, /subject-path:\s*dist\/SHA256SUMS\.txt/);
});
