import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..');
const PUBLIC_IMAGES = join(ROOT, 'public', 'images');
const MOBILE_IMAGES = join(ROOT, 'apps', 'mobile', 'assets', 'dishes');
const MANIFEST_FILE = join(ROOT, 'src', 'data', 'imageManifest.ts');
const COMPONENTS_DIR = join(ROOT, 'src', 'components');

const MAX_JPEG_BYTES = 250 * 1024; // 250 KiB per optimized JPEG
const MAX_WEBP_128_BYTES = 15 * 1024; // 15 KiB per 128w thumbnail WebP
const MAX_WEBP_640_BYTES = 75 * 1024; // 75 KiB per 640w card WebP
const MAX_WEBP_FULL_BYTES = 210 * 1024; // 210 KiB per full-width WebP
const MAX_MOBILE_TOTAL_BYTES = Math.floor(3.5 * 1024 * 1024); // 3.5 MiB total mobile dishes

const OPENGRAPH_SPECS = [
  { file: 'hero-ghana-table.jpg', width: 1376, height: 768 },
  { file: 'dish-party-jollof.jpg', width: 1200, height: 896 },
  { file: 'dish-soups-fufu.jpg', width: 1200, height: 896 },
];

/**
 * Parses JPEG SOF0/SOF2 markers to verify JPEG validity, dimensions, and progressive encoding.
 */
function inspectJpeg(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  let width = 0;
  let height = 0;
  let progressive = false;

  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset++;
      continue;
    }
    while (offset < buffer.length && buffer[offset] === 0xff) offset++;
    if (offset >= buffer.length) break;
    const marker = buffer[offset++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue; // standalone markers
    if (offset + 2 > buffer.length) break;
    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length) break;

    if (marker === 0xc0 || marker === 0xc2) {
      progressive = marker === 0xc2;
      height = buffer.readUInt16BE(offset + 3);
      width = buffer.readUInt16BE(offset + 5);
      break;
    }
    offset += segmentLength;
  }
  return width > 0 && height > 0 ? { width, height, progressive } : null;
}

function isValidWebp(buffer) {
  return (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function parseManifest() {
  const source = readFileSync(MANIFEST_FILE, 'utf8');
  const entries = new Map();
  const re = /'([a-z0-9-]+\.jpg)':\s*\{\s*width:\s*(\d+),\s*height:\s*(\d+),\s*widths:\s*\[([^\]]+)\]\s*\}/g;
  for (const match of source.matchAll(re)) {
    const widths = match[4].split(',').map((s) => Number(s.trim()));
    entries.set(match[1], {
      width: Number(match[2]),
      height: Number(match[3]),
      widths,
    });
  }
  return entries;
}

function listTsxFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...listTsxFiles(full));
    else if (entry.name.endsWith('.tsx')) results.push(full);
  }
  return results;
}

test('all 18 canonical JPEGs are progressive, within byte budget, and preserve OpenGraph dimensions', () => {
  const manifest = parseManifest();
  const publicJpgs = readdirSync(PUBLIC_IMAGES).filter((f) => f.endsWith('.jpg')).sort();
  assert.equal(publicJpgs.length, 18, 'expected 18 canonical JPEGs in public/images/');
  assert.equal(manifest.size, 18, 'expected 18 entries in src/data/imageManifest.ts');

  for (const file of publicJpgs) {
    const entry = manifest.get(file);
    assert(entry, `manifest entry missing for ${file}`);

    const fullPath = join(PUBLIC_IMAGES, file);
    const bytes = statSync(fullPath).size;
    assert(
      bytes <= MAX_JPEG_BYTES,
      `${file} is ${bytes} bytes (${(bytes / 1024).toFixed(1)} KiB), exceeding ${MAX_JPEG_BYTES / 1024} KiB budget — run npm run images:optimize`,
    );

    const info = inspectJpeg(readFileSync(fullPath));
    assert(info, `${file} is not a valid JPEG`);
    assert.equal(info.progressive, true, `${file} must be progressive JPEG`);
    assert.equal(info.width, entry.width, `${file} width mismatch with manifest`);
    assert.equal(info.height, entry.height, `${file} height mismatch with manifest`);
  }

  for (const spec of OPENGRAPH_SPECS) {
    const info = inspectJpeg(readFileSync(join(PUBLIC_IMAGES, spec.file)));
    assert(info, `OpenGraph asset ${spec.file} must be a valid JPEG`);
    assert.equal(info.width, spec.width, `OpenGraph width mismatch for ${spec.file}`);
    assert.equal(info.height, spec.height, `OpenGraph height mismatch for ${spec.file}`);
  }
});

test('all 18 photographs have 128w, 640w, and full-width WebP variants within byte budgets', () => {
  const manifest = parseManifest();
  for (const [file, entry] of manifest.entries()) {
    const slug = file.slice(0, -4);
    assert.deepEqual(
      entry.widths,
      [128, 640, entry.width],
      `${file} should expose 128w, 640w, and full-width (${entry.width}w) variants`,
    );

    for (const width of entry.widths) {
      const variantName = `${slug}-${width}w.webp`;
      const variantPath = join(PUBLIC_IMAGES, variantName);
      const buf = readFileSync(variantPath);
      assert(isValidWebp(buf), `${variantName} is not a valid WebP image`);

      const budget =
        width === 128 ? MAX_WEBP_128_BYTES
        : width === 640 ? MAX_WEBP_640_BYTES
        : MAX_WEBP_FULL_BYTES;
      assert(
        buf.length <= budget,
        `${variantName} is ${buf.length} bytes (${(buf.length / 1024).toFixed(1)} KiB), exceeding ${budget / 1024} KiB budget`,
      );
    }
  }
});

test('public/images/ contains only the 18 canonical JPEGs and their manifest-declared WebP variants', () => {
  const manifest = parseManifest();
  assert.equal(manifest.size, 18, 'expected 18 entries in src/data/imageManifest.ts');

  const expectedFiles = [];
  for (const [file, entry] of manifest.entries()) {
    const slug = file.slice(0, -4);
    expectedFiles.push(file);
    for (const width of entry.widths) {
      expectedFiles.push(`${slug}-${width}w.webp`);
    }
  }
  expectedFiles.sort();

  const actualFiles = readdirSync(PUBLIC_IMAGES).sort();
  assert.deepEqual(
    actualFiles,
    expectedFiles,
    'public/images/ must contain only the 18 canonical JPEGs and their manifest-declared WebP variants',
  );
});

test('mobile bundled photography in apps/mobile/assets/dishes/ stays under 3.5 MiB total', () => {
  const manifest = parseManifest();
  const mobileJpgs = readdirSync(MOBILE_IMAGES).filter((f) => f.endsWith('.jpg')).sort();
  assert.equal(mobileJpgs.length, manifest.size, 'mobile dishes directory must match all 18 canonical photos');

  let totalBytes = 0;
  for (const file of mobileJpgs) {
    const fullPath = join(MOBILE_IMAGES, file);
    const buf = readFileSync(fullPath);
    totalBytes += buf.length;
    assert(
      buf.length <= MAX_JPEG_BYTES,
      `mobile ${file} is ${buf.length} bytes, exceeding ${MAX_JPEG_BYTES / 1024} KiB budget`,
    );
    const info = inspectJpeg(buf);
    assert(info && info.progressive, `mobile ${file} must be a valid progressive JPEG`);
  }

  assert(
    totalBytes <= MAX_MOBILE_TOTAL_BYTES,
    `apps/mobile/assets/dishes/ total is ${(totalBytes / 1024 / 1024).toFixed(2)} MiB, exceeding 3.50 MiB budget`,
  );
});

test('web components render dish photography through <DishImage> instead of raw <img> tags', () => {
  const violations = [];
  for (const file of listTsxFiles(COMPONENTS_DIR)) {
    if (file.endsWith('/DishImage.tsx') || file.endsWith('\\DishImage.tsx')) continue;
    const content = readFileSync(file, 'utf8');
    if (/<img\b/.test(content)) {
      violations.push(file.slice(ROOT.length + 1));
    }
  }
  assert.deepEqual(violations, [], `raw <img> tags found outside DishImage.tsx: ${violations.join(', ')}`);
});
