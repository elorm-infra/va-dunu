import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const MIN_TAP_HEIGHT = 44;

const RAW_TOUCHABLES = new Set([
  'Pressable',
  'TouchableOpacity',
  'TouchableHighlight',
  'TouchableWithoutFeedback',
]);

const INTERACTIVE_ELEMENTS = new Set([
  ...RAW_TOUCHABLES,
  'AdaptivePressable',
  'AdaptiveButton',
]);

const REQUIRE_EXPLICIT_A11Y = new Set([
  ...RAW_TOUCHABLES,
  'AdaptivePressable',
]);

const NATIVE_PRIMITIVES_FILE = 'apps/mobile/src/components/NativePrimitives.tsx';

export const inScope = (file) => /^apps\/mobile\/(?:app|src)\/.*\.tsx$/.test(file.replaceAll('\\', '/'));

const isNativePrimitives = (file) => file.replaceAll('\\', '/') === NATIVE_PRIMITIVES_FILE;

function attrName(attr) {
  if (attr.type !== 'JSXAttribute') return '';
  if (attr.name.type === 'JSXIdentifier') return attr.name.name;
  return '';
}

function collectHardcodedHeights(node, out) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'ObjectProperty' && !node.computed) {
    const key =
      node.key.type === 'Identifier'
        ? node.key.name
        : node.key.type === 'StringLiteral'
          ? node.key.value
          : '';
    if ((key === 'height' || key === 'minHeight') && node.value?.type === 'NumericLiteral') {
      out.push({ key, value: node.value.value, line: node.loc.start.line });
    }
  }
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) {
      for (const item of child) if (item?.type) collectHardcodedHeights(item, out);
    } else if (child?.type) {
      collectHardcodedHeights(child, out);
    }
  }
}

export function checkMobileA11y(file, text) {
  const issues = [];
  const ast = parse(text, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });

  const visit = (node, enclosingInteractive) => {
    if (!node || typeof node !== 'object') return;

    if (node.type === 'JSXElement') {
      const opening = node.openingElement;
      const tag = opening.name?.type === 'JSXIdentifier' ? opening.name.name : '';
      const attrs = new Map();

      for (const attr of opening.attributes) {
        const name = attrName(attr);
        if (!name) continue;
        attrs.set(name, attr);
        if (name.startsWith('aria-')) {
          issues.push({
            file,
            line: attr.loc.start.line,
            rule: 'no-web-aria',
            message: `web attribute "${name}" on <${tag}>; use native React Native accessibilityState or accessibilityLiveRegion.`,
          });
        }
      }

      if (INTERACTIVE_ELEMENTS.has(tag)) {
        if (RAW_TOUCHABLES.has(tag) && !isNativePrimitives(file)) {
          issues.push({
            file,
            line: opening.loc.start.line,
            rule: 'no-raw-touchable',
            message: `raw <${tag}> is disallowed outside ${NATIVE_PRIMITIVES_FILE}; use AdaptivePressable from NativePrimitives.`,
          });
        }

        if (enclosingInteractive) {
          issues.push({
            file,
            line: opening.loc.start.line,
            rule: 'no-nested-interactive',
            message: `<${tag}> is nested inside <${enclosingInteractive}>; render interactive controls as siblings.`,
          });
        }

        if (REQUIRE_EXPLICIT_A11Y.has(tag)) {
          if (!attrs.has('accessibilityRole')) {
            issues.push({
              file,
              line: opening.loc.start.line,
              rule: 'require-accessibility-role',
              message: `<${tag}> is missing accessibilityRole.`,
            });
          }
          if (!attrs.has('accessibilityLabel')) {
            issues.push({
              file,
              line: opening.loc.start.line,
              rule: 'require-accessibility-label',
              message: `<${tag}> is missing accessibilityLabel.`,
            });
          }

          const hasHitSlop = attrs.has('hitSlop');
          const hasCompactHeight = tag === 'AdaptivePressable' && attrs.has('compactHeight');
          const styleAttr = attrs.get('style');
          if (styleAttr && !hasHitSlop && !hasCompactHeight) {
            const heights = [];
            collectHardcodedHeights(styleAttr, heights);
            for (const h of heights) {
              if (h.value < MIN_TAP_HEIGHT) {
                issues.push({
                  file,
                  line: h.line,
                  rule: 'min-tap-height',
                  message: `<${tag}> sets ${h.key}: ${h.value} (< ${MIN_TAP_HEIGHT}) without hitSlop; use AdaptivePressable or t.minTapHeight.`,
                });
              }
            }
          }
        }
      }

      // Visit expression values inside attributes (e.g., render props like headerRight={() => <Pressable />})
      for (const attr of opening.attributes) {
        if (attr.type === 'JSXAttribute' && attr.value) {
          visit(attr.value, enclosingInteractive);
        } else if (attr.type === 'JSXSpreadAttribute' && attr.argument) {
          visit(attr.argument, enclosingInteractive);
        }
      }

      const nextEnclosing = INTERACTIVE_ELEMENTS.has(tag) ? tag : enclosingInteractive;
      for (const child of node.children) {
        visit(child, nextEnclosing);
      }
      return;
    }

    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item, enclosingInteractive);
      } else if (child?.type) {
        visit(child, enclosingInteractive);
      }
    }
  };

  visit(ast.program, null);
  return issues;
}

export function collectMobileFiles(rootDir = process.cwd()) {
  const files = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.tsx')) {
        const rel = relative(rootDir, full).replaceAll('\\', '/');
        if (inScope(rel)) files.push({ full, rel });
      }
    }
  };
  walk(join(rootDir, 'apps/mobile/app'));
  walk(join(rootDir, 'apps/mobile/src'));
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

function main() {
  const rootDir = process.argv[2] ?? process.cwd();
  const files = collectMobileFiles(rootDir);
  let found = 0;
  for (const { full, rel } of files) {
    for (const issue of checkMobileA11y(rel, readFileSync(full, 'utf8'))) {
      found++;
      console.error(`${issue.file}:${issue.line}: [${issue.rule}] ${issue.message}`);
    }
  }
  if (found) {
    process.exitCode = 1;
  } else {
    console.log(`Mobile accessibility and touch-target guard passed across ${files.length} TSX files.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
