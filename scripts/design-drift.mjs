import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const colorLiteral = /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b|\brgba?\(\s*[^)]+\)/gi;
const cssSpacingProperty = /^(?:(?:padding|margin)(?:-(?:top|right|bottom|left|block|block-start|block-end|inline|inline-start|inline-end))?|(?:row-|column-)?gap)$/i;
const tsSpacingProperty = /^(?:(?:padding|margin)(?:Top|Right|Bottom|Left|Horizontal|Vertical|Start|End|Block|BlockStart|BlockEnd|Inline|InlineStart|InlineEnd)?|(?:row|column)Gap|gap)$/;
const cssRadiusProperty = /^border-(?:(?:top-left|top-right|bottom-left|bottom-right|start-start|start-end|end-start|end-end)-)?radius$/i;
const tsRadiusProperty = /^border(?:TopLeft|TopRight|BottomLeft|BottomRight|TopStart|TopEnd|BottomStart|BottomEnd|StartStart|StartEnd|EndStart|EndEnd)?Radius$/;
const cssProperty = /^(?:color|background(?:-color|-image)?|(?:border|outline)(?:-[a-z]+)*|(?:box|text)-shadow|fill|stroke|font(?:-(?:size|family|weight))?|line-height|letter-spacing|(?:padding|margin)(?:-(?:top|right|bottom|left|block|block-start|block-end|inline|inline-start|inline-end))?|(?:row-|column-)?gap)$/i;
const tsProperty = /^(?:color|[a-z]+Color|background|border(?:[A-Z][a-zA-Z]*)?|fill|stroke|font(?:Size|Family|Weight)?|lineHeight|(?:padding|margin)(?:Top|Right|Bottom|Left|Horizontal|Vertical|Start|End|Block|BlockStart|BlockEnd|Inline|InlineStart|InlineEnd)?|(?:row|column)Gap|gap)$/;
const cssKeyword = /^(?:inherit|initial|unset|revert|revert-layer)$/i;
const cssVar = /^var\(--[\w-]+\)$/i;
const fontTokenShorthand = /\bvar\(--[\w-]+\)\s*$/i;
const loadedWebWeights = new Set(['400', '500', '600', '700']);
const RAW_TEXT_EXEMPT = new Set(['apps/mobile/src/components/NativePrimitives.tsx']);
const normalizePath = file => file.replaceAll('\\', '/');
const isCss = file => file.endsWith('.css');
const isMobile = file => /^apps\/mobile\/(?:app|src)\/.*\.tsx$/.test(normalizePath(file));
const isNativePrimitives = file => normalizePath(file) === 'apps/mobile/src/components/NativePrimitives.tsx';
const isWebTsx = file => /^src\/.*\.tsx$/.test(normalizePath(file));
const isWebUiPrimitive = file => /^src\/components\/ui\/.*\.tsx$/.test(normalizePath(file));
const MODAL_DIALOG_FILE = 'src/components/ModalDialog.tsx';
const inlineDangerColor = /^\s*var\(\s*--state-danger\s*\)\s*$/i;
const EXEMPT_STATUS_CLASS_RE = /\b(?:sr-only|meta-line|bundle-edit-progress|acoustic-wave|kitchen-timer-finish)\b|[\w-]+-count\b/;
export const inScope = file => /^(?:src\/.*\.(?:css|tsx)|apps\/mobile\/(?:app|src)\/.*\.tsx)$/.test(normalizePath(file))
  && normalizePath(file) !== 'src/styles/tokens.css';

function scanCssText(text, add, baseLine = 1, colorOnly = false) {
  // Static declarations only. Shield comments, quoted content and URL fragments.
  const clean = text.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)/gi,
    value => value.replace(/[^\n]/g, ' '));
  for (const m of clean.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
    if (cssProperty.test(m[1])) {
      const key = m[1].toLowerCase();
      if (colorOnly && /^(?:font(?:-(?:size|family|weight))?|line-height|letter-spacing|padding|margin|(?:row-|column-)?gap|border-.*radius)$/i.test(key)) continue;
      const lineOffset = clean.slice(0, m.index + m[0].indexOf(m[1])).split('\n').length - 1;
      const line = baseLine + lineOffset;
      const valStart = m.index + m[0].indexOf(':') + 1;
      const valEnd = m.index + m[0].length;
      const raw = (key === 'font' || key === 'font-family')
        ? text.slice(valStart, valEnd).replace(/\/\*[\s\S]*?\*\//g, ' ')
        : m[2];
      add(key, raw.replace(/\s*!important\s*$/i, '').trim(), line);
    }
  }
}

function collectStyleValues(expr, out = []) {
  if (!expr) return out;
  if (expr.type === 'JSXExpressionContainer') {
    return collectStyleValues(expr.expression, out);
  }
  if (expr.type === 'TSAsExpression' || expr.type === 'TSSatisfiesExpression' || expr.type === 'ParenthesizedExpression') {
    return collectStyleValues(expr.expression, out);
  }
  if (expr.type === 'ConditionalExpression') {
    collectStyleValues(expr.consequent, out);
    collectStyleValues(expr.alternate, out);
    return out;
  }
  if (expr.type === 'StringLiteral' || expr.type === 'NumericLiteral') {
    out.push({ value: String(expr.value).trim(), line: expr.loc?.start.line });
  } else if (expr.type === 'UnaryExpression' && expr.operator === '-' && expr.argument.type === 'NumericLiteral') {
    out.push({ value: String(-expr.argument.value), line: expr.loc?.start.line });
  } else if (expr.type === 'TemplateLiteral' && expr.expressions.length === 0) {
    const raw = expr.quasis.map(q => q.value.cooked ?? q.value.raw).join('').trim();
    out.push({ value: raw, line: expr.loc?.start.line });
  }
  return out;
}

function parsePx(raw) {
  const m = raw.trim().match(/^((?:\d*\.)?\d+)(px|rem|em|pt)?$/i);
  if (!m) return null;
  const n = Number.parseFloat(m[1]);
  const unit = (m[2] ?? 'px').toLowerCase();
  if (unit === 'rem' || unit === 'em') return n * 16;
  if (unit === 'pt') return n * (96 / 72);
  return n;
}

function isSub13px(value) {
  const direct = parsePx(value);
  if (direct !== null) return direct < 13;
  const clampMatch = value.trim().match(/^clamp\(\s*([^,]+),/i);
  if (clampMatch) {
    const minPx = parsePx(clampMatch[1]);
    if (minPx !== null) return minPx < 13;
  }
  return false;
}

function stripBalancedFunctions(value, fnNames) {
  const fnRe = new RegExp(`\\b(?:${fnNames.join('|')})\\(`, 'gi');
  let out = '';
  let i = 0;
  while (i < value.length) {
    fnRe.lastIndex = i;
    const match = fnRe.exec(value);
    if (!match) {
      out += value.slice(i);
      break;
    }
    out += value.slice(i, match.index) + ' ';
    let depth = 1;
    let j = match.index + match[0].length;
    while (j < value.length && depth > 0) {
      if (value[j] === '(') depth += 1;
      else if (value[j] === ')') depth -= 1;
      j += 1;
    }
    i = j;
  }
  return out;
}

function hasDisallowedLength(value, { allowHairlinePx = false } = {}) {
  const stripped = stripBalancedFunctions(value, ['var', 'env', 'clamp']);
  const tokens = stripped.match(/-?(?:\d*\.)?\d+(?:[a-z%]+)?/gi) ?? [];
  return tokens.some(tok => {
    if (/^-?0(?:\.0+)?(?:[a-z%]+)?$/i.test(tok)) return false;
    if (/^(?:50|100)%$/i.test(tok)) return false;
    if (allowHairlinePx && /^-?1px$/i.test(tok)) return false;
    return true;
  });
}

export function readLiterals(file, text) {
  const normalizedFile = normalizePath(file);
  const matches = [];
  const mobile = isMobile(normalizedFile);
  const normalizeFn = raw => raw
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s*,\s*/g, ',');
  const add = (key, value, line) => {
    const weight = key === 'fontWeight' || key === 'font-weight';
    if (weight) {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (!normalized || cssKeyword.test(normalized) || cssVar.test(normalized)) return;
      if (!mobile && /^\d+$/.test(normalized) && !loadedWebWeights.has(normalized)) {
        matches.push({ rule: 'font-weight', key, value: normalized, line });
        return;
      }
      if (key === 'font-weight' && /^(?:(?:\d*\.)?\d+|normal|bold|bolder|lighter)$/i.test(normalized)) {
        matches.push({ rule: 'type', key, value: normalized.toLowerCase(), line });
      }
      return;
    }
    const size = key === 'fontSize' || key === 'font-size' || key === 'lineHeight';
    if (size) {
      if (/^(?:\d*\.)?\d+(?:px|rem|em|pt|vw)?$/i.test(value)) {
        const lower = value.toLowerCase();
        const entry = { rule: 'type', key, value: lower, line };
        if (!mobile && key !== 'lineHeight' && isSub13px(lower)) entry.subFloor = true;
        matches.push(entry);
      } else if (key === 'font-size' && /^clamp\(.+\)$/i.test(value)) {
        const entry = { rule: 'type', key, value: normalizeFn(value), line };
        if (!mobile && isSub13px(value)) entry.subFloor = true;
        matches.push(entry);
      } else if (!mobile && isSub13px(value)) {
        matches.push({ rule: 'type', key, value: value.toLowerCase(), line, subFloor: true });
      }
      return;
    }
    if (key === 'line-height') {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (!normalized || cssKeyword.test(normalized) || cssVar.test(normalized) || /^normal$/i.test(normalized)) return;
      if (/^(?:\d*\.)?\d+(?:px|rem|em|pt|%)?$/i.test(normalized)) {
        matches.push({ rule: 'type', key, value: normalized.toLowerCase(), line });
      }
      return;
    }
    if (key === 'letter-spacing') {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (!normalized || cssKeyword.test(normalized) || cssVar.test(normalized) || /^normal$/i.test(normalized)) return;
      if (/^[+-]?(?:\d*\.)?\d+(?:px|rem|em|pt|ch)?$/i.test(normalized)) {
        matches.push({ rule: 'type', key, value: normalized.toLowerCase(), line });
      }
      return;
    }
    const fontFamily = key === 'font-family' || key === 'fontFamily';
    if (fontFamily || key === 'font') {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (!normalized || cssKeyword.test(normalized) || cssVar.test(normalized)) return;
      if (key === 'font' && !mobile) {
        for (const w of normalized.matchAll(/(?:^|\s)([1-9]\d{2})(?=\s)/g)) {
          if (!loadedWebWeights.has(w[1])) {
            matches.push({ rule: 'font-weight', key, value: w[1], line });
          }
        }
        const sizeMatch = normalized.match(/(?:^|\s)((?:\d*\.)?\d+(?:px|rem|em|pt)|clamp\([^)]+\))(?=\s*\/|\s)/i);
        if (sizeMatch && isSub13px(sizeMatch[1])) {
          matches.push({ rule: 'type', key: 'font-size', value: sizeMatch[1].toLowerCase(), line, subFloor: true });
        }
      }
      if (key === 'font' && fontTokenShorthand.test(normalized)) return;
      matches.push({ rule: 'type', key, value: normalized.toLowerCase(), line });
      return;
    }
    if (cssRadiusProperty.test(key) || tsRadiusProperty.test(key)) {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (!normalized || cssKeyword.test(normalized) || cssVar.test(normalized)) return;
      if (hasDisallowedLength(normalized)) {
        matches.push({ rule: 'radius', key, value: normalized.toLowerCase(), line });
      }
      return;
    }
    if (cssSpacingProperty.test(key) || tsSpacingProperty.test(key)) {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (!normalized || cssKeyword.test(normalized) || cssVar.test(normalized) || /^auto$/i.test(normalized)) return;
      if (hasDisallowedLength(normalized, { allowHairlinePx: true })) {
        matches.push({ rule: 'space', key, value: normalized.toLowerCase(), line });
      }
      return;
    }
    for (const found of value.matchAll(colorLiteral)) {
      if (/\bvar\s*\(/i.test(found[0])) continue;
      matches.push({ rule: 'color', key, value: normalizeFn(found[0]), line });
    }
  };
  if (isCss(normalizedFile)) {
    scanCssText(text, add);
    return matches;
  }
  const source = parse(text, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });
  const checkWebDialog = isWebTsx(normalizedFile) && normalizedFile !== MODAL_DIALOG_FILE;
  const checkWebUiPrimitives = isWebTsx(normalizedFile) && !isWebUiPrimitive(normalizedFile);
  const nativePrimitives = isNativePrimitives(normalizedFile);
  const webTsx = isWebTsx(normalizedFile);
  const designFoundationIds = new Set(['designFoundations']);
  const lucideIconIds = new Set();
  const expoIconIds = new Set(mobile ? ['Ionicons'] : []);
  for (const stmt of source.program.body) {
    if (stmt.type !== 'ImportDeclaration') continue;
    if (!mobile && stmt.source.value === 'lucide-react') {
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportSpecifier') lucideIconIds.add(spec.local.name);
      }
    }
    if (mobile && (stmt.source.value === '@expo/vector-icons' || stmt.source.value === '@expo/vector-icons/Ionicons')) {
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportSpecifier' || spec.type === 'ImportDefaultSpecifier') {
          expoIconIds.add(spec.local.name);
        }
      }
    }
    if (mobile) {
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportSpecifier' && spec.imported.type === 'Identifier' && spec.imported.name === 'designFoundations') {
          designFoundationIds.add(spec.local.name);
        }
      }
    }
  }
  const importsLucide = lucideIconIds.size > 0;
  const getJsxAttr = (openingElement, attrName) => {
    for (const attr of openingElement.attributes ?? []) {
      if (attr.type === 'JSXAttribute' && attr.name?.type === 'JSXIdentifier' && attr.name.name === attrName) {
        return attr;
      }
    }
    return null;
  };
  const collectStaticStrings = (expr, out = []) => {
    if (!expr) return out;
    if (expr.type === 'JSXExpressionContainer') return collectStaticStrings(expr.expression, out);
    if (expr.type === 'StringLiteral') {
      out.push(expr.value);
    } else if (expr.type === 'TemplateLiteral') {
      out.push(expr.quasis.map(q => q.value.cooked ?? q.value.raw).join(' '));
      for (const item of expr.expressions) collectStaticStrings(item, out);
    } else if (expr.type === 'ConditionalExpression') {
      collectStaticStrings(expr.consequent, out);
      collectStaticStrings(expr.alternate, out);
    } else if (expr.type === 'LogicalExpression' || expr.type === 'BinaryExpression') {
      collectStaticStrings(expr.left, out);
      collectStaticStrings(expr.right, out);
    }
    return out;
  };
  const containsStatusNotice = (root) => {
    if (!root || typeof root !== 'object') return false;
    if (root.type === 'JSXOpeningElement' && root.name?.type === 'JSXIdentifier' && root.name.name === 'StatusNotice') {
      return true;
    }
    for (const [k, v] of Object.entries(root)) {
      if (k === 'loc' || k === 'start' || k === 'end') continue;
      if (Array.isArray(v)) {
        for (const item of v) {
          if (item && typeof item === 'object' && item.type && containsStatusNotice(item)) return true;
        }
      } else if (v && typeof v === 'object' && v.type) {
        if (containsStatusNotice(v)) return true;
      }
    }
    return false;
  };
  const visit = (node, parent, ctx = { inFormField: false, inStatusNotice: false }) => {
    let nextCtx = ctx;
    if (node.type === 'JSXElement' && node.openingElement?.name?.type === 'JSXIdentifier') {
      const elTag = node.openingElement.name.name;
      if (elTag === 'FormField' && !ctx.inFormField) {
        nextCtx = { ...nextCtx, inFormField: true };
      }
      if (elTag === 'StatusNotice' && !ctx.inStatusNotice) {
        nextCtx = { ...nextCtx, inStatusNotice: true };
      }
    }
    if (node.type === 'ObjectProperty' || node.type === 'JSXAttribute') {
      const name = node.key ?? node.name;
      const key = !node.computed && ['Identifier', 'StringLiteral', 'JSXIdentifier'].includes(name.type)
        ? name.name ?? name.value : '';
      let value = node.value;
      if (value?.type === 'JSXExpressionContainer') value = value.expression;
      if (node.value && tsProperty.test(key)) {
        for (const leaf of collectStyleValues(node.value)) {
          add(key, leaf.value, leaf.line ?? node.loc.start.line);
        }
      }
      if (
        checkWebDialog &&
        node.type === 'JSXAttribute' &&
        key === 'role' &&
        value?.type === 'StringLiteral' &&
        value.value.trim() === 'dialog'
      ) {
        matches.push({ rule: 'raw-dialog', key: 'role', value: 'dialog', line: node.loc.start.line });
      }
      if (webTsx && key === 'color' && value?.type === 'StringLiteral' && inlineDangerColor.test(value.value)) {
        matches.push({ rule: 'inline-danger-alert', key: 'color', value: 'var(--state-danger)', line: node.loc.start.line });
      }
    }
    if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier') {
      const tag = node.name.name;
      const isTrackedIcon = mobile
        ? expoIconIds.has(tag)
        : lucideIconIds.has(tag) || (importsLucide && tag === 'Icon');
      if (isTrackedIcon) {
        for (const attr of node.attributes) {
          if (attr.type !== 'JSXAttribute' || attr.name.type !== 'JSXIdentifier') continue;
          const attrName = attr.name.name;
          if (attrName !== 'size' && (mobile || attrName !== 'strokeWidth')) continue;
          let value = attr.value;
          if (value?.type === 'JSXExpressionContainer') value = value.expression;
          if (
            value &&
            (value.type === 'NumericLiteral' ||
              (value.type === 'StringLiteral' && /^(?:\d*\.)?\d+$/.test(value.value.trim())))
          ) {
            matches.push({ rule: 'icon', key: attrName, value: String(value.value).trim(), line: attr.loc.start.line });
          }
        }
      }
    }
    if (checkWebDialog && node.type === 'JSXOpeningElement') {
      if (node.name.type === 'JSXIdentifier' && node.name.name === 'dialog') {
        matches.push({ rule: 'raw-dialog', key: 'JSXElement', value: 'dialog', line: node.loc.start.line });
      }
    }
    if (checkWebUiPrimitives && node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier') {
      const tag = node.name.name;
      if (tag === 'input' || tag === 'select' || tag === 'textarea') {
        const typeAttr = getJsxAttr(node, 'type');
        const typeStrings = typeAttr?.value ? collectStaticStrings(typeAttr.value) : [];
        const inputType = typeStrings[0]?.trim().toLowerCase() ?? '';
        if (tag === 'input' && (inputType === 'checkbox' || inputType === 'radio')) {
          matches.push({
            rule: 'raw-web-form-control',
            key: 'JSXElement',
            value: inputType,
            line: node.loc.start.line,
          });
        } else if (tag === 'input' && inputType === 'range') {
          // Continuous range sliders are intentionally exempt from FormField wrapping.
        } else if (!ctx.inFormField) {
          matches.push({
            rule: 'raw-web-form-control',
            key: 'JSXElement',
            value: tag,
            line: node.loc.start.line,
          });
        }
      }
      if (tag !== 'StatusNotice' && !ctx.inStatusNotice) {
        const roleAttr = getJsxAttr(node, 'role');
        const roleStrings = roleAttr?.value ? collectStaticStrings(roleAttr.value) : [];
        const roleValue = roleStrings[0]?.trim().toLowerCase() ?? '';
        if (roleValue === 'alert' || roleValue === 'status') {
          const classAttr = getJsxAttr(node, 'className');
          const classStrings = classAttr?.value ? collectStaticStrings(classAttr.value) : [];
          const isExemptStatus =
            classStrings.some(s => EXEMPT_STATUS_CLASS_RE.test(s)) ||
            (parent?.type === 'JSXElement' && containsStatusNotice(parent));
          if (!isExemptStatus) {
            matches.push({
              rule: 'raw-web-status-banner',
              key: 'role',
              value: roleValue,
              line: roleAttr.loc.start.line,
            });
          }
        }
      }
    }
    if (node.type === 'TemplateLiteral') {
      const cssCandidate = node.quasis
        .map((q, idx) => q.value.raw + (idx < node.expressions.length ? 'var(--template-expr)' : ''))
        .join('');
      if (cssCandidate.includes(':') && colorLiteral.test(cssCandidate)) {
        colorLiteral.lastIndex = 0;
        scanCssText(cssCandidate, add, node.loc.start.line, true);
      }
      colorLiteral.lastIndex = 0;
    }
    if (node.type === 'JSXOpeningElement') {
      if (node.name.type === 'JSXIdentifier' && node.name.name === 'meta') {
        let isThemeColor = false;
        let contentAttr = null;
        for (const attr of node.attributes) {
          if (attr.type !== 'JSXAttribute' || attr.name.type !== 'JSXIdentifier') continue;
          if (attr.name.name === 'name' && attr.value?.type === 'StringLiteral' && attr.value.value === 'theme-color') {
            isThemeColor = true;
          } else if (attr.name.name === 'content') {
            contentAttr = attr;
          }
        }
        if (isThemeColor && contentAttr?.value) {
          for (const leaf of collectStyleValues(contentAttr.value)) {
            add('theme-color', leaf.value, leaf.line ?? contentAttr.loc.start.line);
          }
        }
      }
      if (mobile && !RAW_TEXT_EXEMPT.has(normalizedFile)) {
        const rawText =
          (node.name.type === 'JSXIdentifier' && node.name.name === 'Text') ||
          (node.name.type === 'JSXMemberExpression' && node.name.property.type === 'JSXIdentifier' && node.name.property.name === 'Text');
        if (rawText) {
          matches.push({ rule: 'raw-text', key: 'JSXElement', value: 'Text', line: node.loc.start.line });
        }
      }
      if (mobile && !nativePrimitives) {
        const rawTextInput =
          (node.name.type === 'JSXIdentifier' && node.name.name === 'TextInput') ||
          (node.name.type === 'JSXMemberExpression' && node.name.property.type === 'JSXIdentifier' && node.name.property.name === 'TextInput');
        if (rawTextInput) {
          matches.push({ rule: 'raw-text-input', key: 'JSXElement', value: 'TextInput', line: node.loc.start.line });
        }
      }
    }
    if (mobile && node.type === 'MemberExpression' && !node.computed) {
      const isLegacyTypeProp =
        node.object.type === 'MemberExpression' &&
        !node.object.computed &&
        node.object.object.type === 'Identifier' &&
        designFoundationIds.has(node.object.object.name) &&
        node.object.property.type === 'Identifier' &&
        node.object.property.name === 'type' &&
        node.property.type === 'Identifier';
      if (isLegacyTypeProp) {
        matches.push({ rule: 'legacy-type', key: 'designFoundations.type', value: node.property.name, line: node.loc.start.line });
      } else if (
        node.object.type === 'Identifier' &&
        designFoundationIds.has(node.object.name) &&
        node.property.type === 'Identifier' &&
        node.property.name === 'type' &&
        !(parent?.type === 'MemberExpression' && !parent.computed && parent.object === node)
      ) {
        matches.push({ rule: 'legacy-type', key: 'designFoundations.type', value: 'type', line: node.loc.start.line });
      }
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item, node, nextCtx);
      } else if (child?.type) visit(child, node, nextCtx);
    }
  };
  visit(source.program, null, { inFormField: false, inStatusNotice: false });
  return matches;
}

export function newLiterals(file, before, after) {
  // Count each property/value per file. Formatting and moving existing declarations
  // within a file do not make old debt fail the check; a repeat or replacement does.
  const key = m => [m.rule, m.key, m.value].join(':');
  const baseline = new Map();
  for (const m of readLiterals(file, before)) baseline.set(key(m), (baseline.get(key(m)) ?? 0) + 1);
  return readLiterals(file, after).filter(m => {
    const n = baseline.get(key(m)) ?? 0;
    if (!n) return true;
    baseline.set(key(m), n - 1);
    return false;
  });
}

export const MOBILE_LAYOUT_BASELINE_REL = 'scripts/mobile-layout-baseline.json';

export function isWebZeroTolerance(issue) {
  return (
    issue.rule === 'icon' ||
    Boolean(issue.subFloor) ||
    issue.rule === 'font-weight' ||
    issue.rule === 'raw-dialog' ||
    issue.rule === 'inline-danger-alert'
  );
}

export function collectWebFiles(rootDir = process.cwd()) {
  const files = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.css') || entry.name.endsWith('.tsx')) {
        const rel = normalizePath(relative(rootDir, full));
        if (inScope(rel) && rel.startsWith('src/')) files.push({ full, rel });
      }
    }
  };
  walk(join(rootDir, 'src'));
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

export function checkWebTree(rootDir = process.cwd()) {
  const files = collectWebFiles(rootDir);
  const issues = [];
  for (const { full, rel } of files) {
    for (const issue of readLiterals(rel, readFileSync(full, 'utf8'))) {
      if (isWebZeroTolerance(issue)) {
        issues.push({ file: rel, ...issue });
      }
    }
  }
  return { files, issues };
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
        const rel = normalizePath(relative(rootDir, full));
        if (isMobile(rel)) files.push({ full, rel });
      }
    }
  };
  walk(join(rootDir, 'apps/mobile/app'));
  walk(join(rootDir, 'apps/mobile/src'));
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

function loadMobileLayoutBaseline(rootDir, baselinePath) {
  if (baselinePath) {
    return JSON.parse(readFileSync(baselinePath, 'utf8'));
  }
  const defaultPath = join(rootDir, MOBILE_LAYOUT_BASELINE_REL);
  if (!existsSync(defaultPath)) return {};
  return JSON.parse(readFileSync(defaultPath, 'utf8'));
}

export function checkMobileTree(rootDir = process.cwd(), { baselinePath } = {}) {
  const files = collectMobileFiles(rootDir);
  const baseline = loadMobileLayoutBaseline(rootDir, baselinePath);
  const seenFiles = new Set();
  const issues = [];
  for (const { full, rel } of files) {
    seenFiles.add(rel);
    const hasBaselineEntry = Object.prototype.hasOwnProperty.call(baseline, rel);
    const rawEntry = hasBaselineEntry ? baseline[rel] : null;
    const cap = {
      space: rawEntry?.space ?? 0,
      radius: rawEntry?.radius ?? 0,
    };
    const layoutHits = { space: [], radius: [] };
    for (const issue of readLiterals(rel, readFileSync(full, 'utf8'))) {
      if (issue.rule === 'space' || issue.rule === 'radius') {
        layoutHits[issue.rule].push(issue);
      } else {
        issues.push({ file: rel, ...issue });
      }
    }
    if (hasBaselineEntry && cap.space === 0 && cap.radius === 0 && layoutHits.space.length === 0 && layoutHits.radius.length === 0) {
      issues.push({
        file: rel,
        rule: 'mobile-ratchet-stale',
        key: 'baseline',
        value: '0',
        line: 1,
        expected: 0,
        actual: 0,
      });
      continue;
    }
    for (const rule of ['space', 'radius']) {
      const hits = layoutHits[rule];
      const expected = cap[rule];
      if (!hasBaselineEntry || expected === 0) {
        if (hits.length > 0) {
          for (const hit of hits) {
            issues.push({ file: rel, ...hit });
          }
        }
      } else if (hits.length > expected) {
        issues.push({
          file: rel,
          rule: 'mobile-ratchet-exceeded',
          key: rule,
          value: String(hits.length),
          line: hits[hits.length - 1].line,
          expected,
          actual: hits.length,
        });
      } else if (hits.length < expected) {
        issues.push({
          file: rel,
          rule: 'mobile-ratchet-stale',
          key: rule,
          value: String(hits.length),
          line: 1,
          expected,
          actual: hits.length,
        });
      }
    }
  }
  for (const rel of Object.keys(baseline).sort((a, b) => a.localeCompare(b))) {
    if (!seenFiles.has(rel)) {
      issues.push({
        file: rel,
        rule: 'mobile-ratchet-stale',
        key: 'missing-file',
        value: '0',
        line: 1,
        expected: (baseline[rel]?.space ?? 0) + (baseline[rel]?.radius ?? 0),
        actual: 0,
      });
    }
  }
  return { files, issues };
}

function formatIssue(file, issue, prefix = '') {
  if (issue.rule === 'mobile-ratchet-exceeded') {
    const token = issue.key === 'radius' ? 'designFoundations.radius' : 'designFoundations.space';
    return `${file}:${issue.line}: mobile ${issue.key} literal count is ${issue.actual} (baseline cap: ${issue.expected}); use ${token} instead of raw numbers.`;
  }
  if (issue.rule === 'mobile-ratchet-stale') {
    if (issue.key === 'missing-file') {
      return `${file}: listed in ${MOBILE_LAYOUT_BASELINE_REL} but file no longer exists; remove the stale baseline entry.`;
    }
    if (issue.key === 'baseline') {
      return `${file}: listed in ${MOBILE_LAYOUT_BASELINE_REL} with 0 remaining literals; remove the stale baseline entry.`;
    }
    return `${file}: mobile ${issue.key} literal count dropped from ${issue.expected} to ${issue.actual}; lower the cap in ${MOBILE_LAYOUT_BASELINE_REL} (or remove the entry if both counts are 0).`;
  }
  if (issue.rule === 'raw-text') {
    return `${file}:${issue.line}: ${prefix}raw <${issue.value}> element; use VaText from NativePrimitives.`;
  }
  if (issue.rule === 'raw-dialog') {
    const kind = issue.key === 'role' ? 'role="dialog"' : 'raw <dialog> element';
    return `${file}:${issue.line}: ${prefix}${kind}; use ModalDialog from src/components/ModalDialog.tsx.`;
  }
  if (issue.rule === 'raw-web-form-control') {
    if (issue.value === 'checkbox' || issue.value === 'radio') {
      return `${file}:${issue.line}: ${prefix}raw <input type="${issue.value}"> element; use ChoiceField from src/components/ui/ChoiceField.tsx.`;
    }
    return `${file}:${issue.line}: ${prefix}raw <${issue.value}> element outside FormField; wrap in FormField from src/components/ui/FormField.tsx.`;
  }
  if (issue.rule === 'raw-web-status-banner') {
    return `${file}:${issue.line}: ${prefix}raw role="${issue.value}" status banner; use StatusNotice from src/components/ui/StatusNotice.tsx.`;
  }
  if (issue.rule === 'raw-text-input') {
    return `${file}:${issue.line}: ${prefix}raw <${issue.value}> element; use AdaptiveField from NativePrimitives.`;
  }
  if (issue.rule === 'inline-danger-alert') {
    return `${file}:${issue.line}: ${prefix}inline ${issue.key}: ${issue.value} alert style; use StatusNotice or FormField.`;
  }
  if (issue.rule === 'legacy-type') {
    const ref = issue.value === 'type' ? issue.key : `${issue.key}.${issue.value}`;
    return `${file}:${issue.line}: ${prefix}deprecated ${ref} reference; use designFoundations.typography or VaText.`;
  }
  if (issue.rule === 'font-weight') {
    return `${file}:${issue.line}: ${prefix}unloaded ${issue.key} value ${issue.value}; use a loaded weight (400, 500, 600, or 700).`;
  }
  if (issue.subFloor) {
    return `${file}:${issue.line}: ${prefix}sub-13px ${issue.key} literal ${issue.value}; use var(--text-caption) (13px) or larger.`;
  }
  if (issue.rule === 'space') {
    return `${file}:${issue.line}: ${prefix}${issue.key} literal ${issue.value}; use a shared spacing token (--space-* / designFoundations.space).`;
  }
  if (issue.rule === 'radius') {
    return `${file}:${issue.line}: ${prefix}${issue.key} literal ${issue.value}; use a shared radius token (--radius-* / designFoundations.radius).`;
  }
  if (issue.rule === 'icon') {
    const suggestion = issue.key === 'strokeWidth'
      ? 'use designFoundations.icon.stroke'
      : 'use designFoundations.icon.size';
    return `${file}:${issue.line}: ${prefix}icon ${issue.key} literal ${issue.value}; ${suggestion}.`;
  }
  const suggestion = issue.rule === 'type' ? 'use a shared typography role' : 'use a semantic color token';
  return `${file}:${issue.line}: ${prefix}${issue.key} literal ${issue.value}; ${suggestion}.`;
}

function main() {
  const requested = process.argv[2];
  if (!requested) {
    throw new Error('Usage: node scripts/design-drift.mjs <base-commit> | --mobile-all [root-dir] | --web-all [root-dir]');
  }
  if (requested === '--web-all') {
    const rootDir = process.argv[3] ?? process.cwd();
    const { files, issues } = checkWebTree(rootDir);
    for (const issue of issues) {
      console.error(formatIssue(issue.file, issue));
    }
    if (issues.length) {
      process.exitCode = 1;
    } else {
      console.log(`Zero Accra Atelier zero-tolerance violations across ${files.length} web UI files.`);
    }
    return;
  }
  if (requested === '--mobile-all') {
    const rootDir = process.argv[3] ?? process.cwd();
    const { files, issues } = checkMobileTree(rootDir);
    for (const issue of issues) {
      console.error(formatIssue(issue.file, issue));
    }
    if (issues.length) {
      process.exitCode = 1;
    } else {
      console.log(`Zero Accra Atelier token bypasses across ${files.length} mobile TSX files.`);
    }
    return;
  }
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const base = git('rev-parse', '--verify', '--end-of-options', requested + '^{commit}').trim();
  const files = git('diff', '--name-only', '--no-renames', '-z', base, '--', 'src', 'apps/mobile')
    .split('\0').filter(file => inScope(file));
  const paths = new Set(git('ls-tree', '-rz', '--name-only', base, '--', 'src', 'apps/mobile').split('\0'));
  const literalKey = m => [m.rule, m.key, m.value].join(':');
  // Credit exact CSS declarations removed from one stylesheet against the same
  // declarations moved into another stylesheet in the same diff (e.g. route CSS extraction).
  const removedCssPool = new Map();
  const pendingCssIssues = [];
  let found = 0;
  for (const file of files) {
    const before = paths.has(file) ? git('show', base + ':' + file) : '';
    const after = existsSync(file) ? readFileSync(file, 'utf8') : '';
    if (isCss(file)) {
      const beforeCounts = new Map();
      for (const m of readLiterals(file, before)) beforeCounts.set(literalKey(m), (beforeCounts.get(literalKey(m)) ?? 0) + 1);
      for (const m of readLiterals(file, after)) {
        const k = literalKey(m);
        const n = beforeCounts.get(k) ?? 0;
        if (n > 0) beforeCounts.set(k, n - 1);
        else pendingCssIssues.push({ file, issue: m });
      }
      for (const [k, remaining] of beforeCounts) {
        if (remaining > 0) removedCssPool.set(k, (removedCssPool.get(k) ?? 0) + remaining);
      }
    } else if (existsSync(file)) {
      for (const issue of newLiterals(file, before, after)) {
        found++;
        console.error(formatIssue(file, issue, 'new '));
      }
    }
  }
  for (const { file, issue } of pendingCssIssues) {
    const k = literalKey(issue);
    const credit = removedCssPool.get(k) ?? 0;
    if (credit > 0) {
      removedCssPool.set(k, credit - 1);
      continue;
    }
    found++;
    console.error(formatIssue(file, issue, 'new '));
  }
  const existingFiles = files.filter(file => existsSync(file));
  if (found) process.exitCode = 1;
  else console.log(`No new Accra Atelier literals in ${existingFiles.length} changed UI files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
