import assert from 'node:assert/strict';
import { test } from 'node:test';
import { designPalettes,designFoundations as f,cssColorNames } from '../packages/core/src/design/tokens.ts';
function luminance(hex){
  const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test('semantic text and action pairs meet 4.5:1 contrast in both modes',()=>{
  for(const [mode,p] of Object.entries(designPalettes)){
    for(const [foreground,background] of [['textPrimary','bgPage'],['textMuted','bgPage'],['textPrimary','bgSurface'],['textMuted','bgSurface'],['accentInk','accent'],['accentInk','accentHover'],['accent','bgPage'],['accent','bgSurface'],['textOnForest','bgForest'],['textOnForestMuted','bgForest'],['accentOnForest','bgForest'],['fresh','bgPage'],['fresh','bgSurface'],['danger','bgSurface'],['fire','bgSurface']]){
      assert.ok(contrast(p[foreground],p[background])>=4.5,mode+': '+foreground+' on '+background+' = '+contrast(p[foreground],p[background]));
    }
    assert.deepEqual(Object.keys(p).sort(),Object.keys(cssColorNames).sort());
  }
});
test('native touch targets, scale and motion are bounded',()=>{
  assert.ok(f.geometry.ios.minTapHeight>=44);
  assert.ok(f.geometry.android.minTapHeight>=48);
  assert.ok(f.geometry.web.minTapHeight>=44);
  assert.ok(f.type.body>=16);
  assert.ok(f.motion.fast<=f.motion.base);
});
