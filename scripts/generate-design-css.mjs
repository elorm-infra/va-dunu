import { readFileSync,writeFileSync } from 'node:fs';
import { designPalettes,designFoundations as f,designFonts,cssColorNames } from '../packages/core/src/design/tokens.ts';
export function renderDesignCss(){
  const colors=p=>Object.entries(cssColorNames).map(([k,v])=>'  --'+v+': '+p[k]+';').join('\n');
  const shared=[
    "  --font-display: '"+designFonts.display+"', -apple-system, BlinkMacSystemFont, sans-serif;",
    "  --font-body: '"+designFonts.body+"', -apple-system, BlinkMacSystemFont, sans-serif;",
    '  --text-heading: clamp(1.75rem, 2.8vw, 2.45rem);',
    '  --text-body: '+f.type.body/16+'rem;',
    '  --text-sm: '+f.type.small/16+'rem;',
    '  --container-max: '+f.layout.max+'px;',
    '  --gutter: clamp(1.25rem, 4vw, 3rem);',
    ...Object.entries(f.space).map(([k,v])=>'  --space-'+k+': '+v+'px;'),
    ...Object.entries(f.radius).map(([k,v])=>'  --radius-'+k+': '+v+'px;'),
    '  --min-tap-height: '+f.geometry.web.minTapHeight+'px;',
    '  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);',
    '  --t-fast: '+f.motion.fast+'ms;',
    '  --t-base: '+f.motion.base+'ms;'
  ].join('\n');
  return '/* Generated from packages/core/src/design/tokens.ts. Run npm run design:generate. */\n:root {\n'+colors(designPalettes.light)+'\n'+shared+'\n}\n\n[data-theme=\'dark\'] {\n'+colors(designPalettes.dark)+'\n}\n\n@media (prefers-reduced-motion: reduce) {\n  :root { --t-fast: 0ms; --t-base: 0ms; }\n  html { scroll-behavior: auto !important; }\n}\n';
}
const file=new URL('../src/styles/tokens.css',import.meta.url);
const expected=renderDesignCss();
if(process.argv.includes('--check')){
  if(readFileSync(file,'utf8')!==expected){console.error('Design CSS drift. Run npm run design:generate.');process.exitCode=1;}
}else writeFileSync(file,expected);
