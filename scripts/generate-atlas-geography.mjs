// See docs/ATLAS_MAP_DATA.md for the pinned input and build-only tools.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [regionsPath, placesPath, outputPath] = process.argv.slice(2);
assert(regionsPath && placesPath && outputPath && process.env.ATLAS_D3_GEO, 'See docs/ATLAS_MAP_DATA.md for generator usage');
const { geoArea, geoMercator, geoPath } = await import(pathToFileURL(process.env.ATLAS_D3_GEO));
const regions = JSON.parse(await readFile(regionsPath, 'utf8'));
const places = JSON.parse(await readFile(placesPath, 'utf8'));
assert.equal(regions.features.length, 16);

// D3 expects small spherical polygons to wind opposite to RFC 7946 exterior rings.
for (const feature of regions.features) {
  const { geometry } = feature;
  assert(['Polygon', 'MultiPolygon'].includes(geometry.type));
  if (geoArea(feature) > 2 * Math.PI) {
    for (const polygon of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
      polygon.forEach((ring) => ring.reverse());
    }
  }
  assert(geoArea(feature) < .05, 'Ghana region winding or CRS mismatch');
}

const width = 340;
const height = 435;
const projection = geoMercator().fitExtent([[32, 15], [width - 33, height - 24]], regions);
const path = geoPath(projection).digits(1);
const boundaryPaths = regions.features.map((feature) => {
  const { adm1_pcode: code, adm1_name: sourceName } = feature.properties;
  return { code, name: sourceName === 'Northern East' ? 'North East' : sourceName, path: path(feature) };
});
assert.equal(new Set(boundaryPaths.map(({ code }) => code)).size, 16);
assert(boundaryPaths.every((region) => region.path && !region.path.includes('NaN')));

// These points are cities used to orient the reader, not the origin of a dish or a cultural boundary.
const storyPins = [
  ['Tamale', 'Tamale', 'northern-savannah', 11, -4],
  ['Kumasi', 'Kumasi', 'forest-akan', -11, -4],
  ['Cape Coast', 'Cape Coast', 'central-fante', -9, -7],
  ['Accra', 'Accra', 'coastal-ga', 10, 10],
  ['Hoe', 'Ho', 'volta-ewe', 11, -4],
].map(([sourceName, name, story, dx, dy]) => {
  const feature = places.features.find((point) => point.properties.name === sourceName);
  assert(feature?.geometry.type === 'Point');
  const [x, y] = projection(feature.geometry.coordinates).map((value) => Number(value.toFixed(1)));
  return { name, story, x, y, dx, dy };
});

await writeFile(outputPath, [
  '// Generated with scripts/generate-atlas-geography.mjs. Source: Ghana Statistical Service via OCHA/HDX.',
  '// Adapted under CC BY 3.0 IGO. See docs/ATLAS_MAP_DATA.md.',
  `export const ghanaBoundaryViewBox = '0 0 ${width} ${height}';`,
  `export const ghanaBoundaries = [\n${boundaryPaths.map((value) => '  ' + JSON.stringify(value)).join(',\n')}\n] as const;`,
  `export const atlasStoryPins = ${JSON.stringify(storyPins, null, 2)} as const;`,
  '',
].join('\n'));
