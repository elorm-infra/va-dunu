import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';
import { brandSwatches, designPalettes } from '../../../packages/core/src/design/tokens';

const basePath = process.env.EXPO_WEB_BASE_URL || '';

const spaRestoreScript = `
(function() {
  try {
    var saved = sessionStorage.getItem('va_dunu_mobile_spa_path');
    if (saved) {
      sessionStorage.removeItem('va_dunu_mobile_spa_path');
      if (saved.indexOf('${basePath || '/mobile'}') === 0) {
        window.history.replaceState(null, '', saved);
      }
    }
  } catch (e) {}
})();
`;

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, shrink-to-fit=no" />
        <meta name="theme-color" content={brandSwatches.forest} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Va Dunu" />
        <link rel="manifest" href={`${basePath}/manifest.webmanifest`} />
        <title>Va Dunu | Modern Ghanaian Cooking, Meal Kits &amp; Cookware</title>
        <script dangerouslySetInnerHTML={{ __html: spaRestoreScript }} />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: responsiveBackground }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const responsiveBackground = `
body {
  background-color: ${designPalettes.light.bgPage};
}
@media (prefers-color-scheme: dark) {
  body {
    background-color: ${designPalettes.dark.bgPage};
  }
}`;
