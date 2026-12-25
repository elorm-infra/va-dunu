import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MANIFEST_FILENAME = 'SHA256SUMS.txt';

function collectRelativeFiles(baseDir, currentDir = baseDir, prefix = '', results = []) {
  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    const fullPath = join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectRelativeFiles(baseDir, fullPath, relPath, results);
    } else if (entry.isFile() && relPath !== MANIFEST_FILENAME) {
      results.push(relPath);
    }
  }
  return results;
}

export function generateSha256Manifest(distDir) {
  const relativeFiles = collectRelativeFiles(distDir).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const lines = relativeFiles.map((relPath) => {
    const digest = createHash('sha256')
      .update(readFileSync(join(distDir, relPath)))
      .digest('hex');
    return `${digest}  ${relPath}`;
  });
  const content = lines.length > 0 ? `${lines.join('\n')}\n` : '';
  const manifestPath = join(distDir, MANIFEST_FILENAME);
  writeFileSync(manifestPath, content, 'utf8');
  return { manifestPath, fileCount: relativeFiles.length, content };
}

export function assemblePages({
  rootDir = dirname(dirname(fileURLToPath(import.meta.url))),
  mobileBase = (process.env.EXPO_WEB_BASE_URL || '/va-dunu/mobile').replace(/\/$/, ''),
} = {}) {
  const webDist = join(rootDir, 'dist');
  const mobileDist = join(rootDir, 'apps', 'mobile', 'dist');
  const targetMobileDir = join(webDist, 'mobile');

  if (!existsSync(webDist)) {
    throw new Error('Root web dist/ not found. Run `npm run build` first.');
  }
  if (!existsSync(mobileDist)) {
    throw new Error('Expo mobile dist not found. Run Expo web export first.');
  }

  rmSync(targetMobileDir, { recursive: true, force: true });
  cpSync(mobileDist, targetMobileDir, { recursive: true });

  const mobileIndexPath = join(targetMobileDir, 'index.html');
  let html = readFileSync(mobileIndexPath, 'utf8');

  const headInjection = `
    <meta name="theme-color" content="#0D241C" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Va Dunu" />
    <link rel="apple-touch-icon" sizes="180x180" href="${mobileBase}/icons/apple-touch-icon.png" />
    <link rel="apple-touch-startup-image" href="${mobileBase}/icons/splash-iphone.png" />
    <link rel="manifest" href="${mobileBase}/manifest.webmanifest" />
    <style>
      html, body { background-color: #0D241C; overscroll-behavior-y: none; -webkit-tap-highlight-color: transparent; }
    </style>
    <script>
      (function () {
        try {
          var saved = sessionStorage.getItem('va_dunu_mobile_spa_path');
          if (saved) {
            sessionStorage.removeItem('va_dunu_mobile_spa_path');
            if (saved.indexOf('${mobileBase}') === 0) {
              window.history.replaceState(null, '', saved);
            }
          }
        } catch (e) {}
      })();
    </script>`;

  html = html.replace('</head>', `${headInjection}\n  </head>`);
  writeFileSync(mobileIndexPath, html, 'utf8');

  const manifestPath = join(targetMobileDir, 'manifest.webmanifest');
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.start_url = `${mobileBase}/`;
    manifest.scope = `${mobileBase}/`;
    if (Array.isArray(manifest.icons)) {
      manifest.icons = manifest.icons.map((icon) => ({
        ...icon,
        src: icon.src.startsWith('./') ? `${mobileBase}/${icon.src.slice(2)}` : icon.src,
      }));
    }
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }

  const checksums = generateSha256Manifest(webDist);

  console.log(
    `Assembled combined bundle: dist/ (Web PWA) + dist/mobile/ (Expo Mobile App @ ${mobileBase}) + dist/${MANIFEST_FILENAME} (${checksums.fileCount} files)`
  );
  return checksums;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assemblePages();
}
