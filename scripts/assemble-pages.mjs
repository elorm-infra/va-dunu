import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const webDist = join(rootDir, 'dist');
const mobileDist = join(rootDir, 'apps', 'mobile', 'dist');
const targetMobileDir = join(webDist, 'mobile');

// Supports both GitHub Pages (/va-dunu/mobile) and Vercel (/mobile)
const mobileBase = (process.env.EXPO_WEB_BASE_URL || '/va-dunu/mobile').replace(/\/$/, '');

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

console.log(`Assembled combined bundle: dist/ (Web PWA) + dist/mobile/ (Expo Mobile App @ ${mobileBase})`);
