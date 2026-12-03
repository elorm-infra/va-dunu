# Ghana Atlas map data

The administrative map is a local SVG; it has no tile requests, tracking, key, or runtime mapping dependency. The editorial story pins are real city reference points used to navigate stories, not exact dish origins or proxies for cultural borders. Geography uses the 2021 administrative snapshot, not a claim about future legal boundaries.

**Attribution:** Ghana Statistical Service (GSS), *Ghana – Subnational Administrative Boundaries*, version 01, contributed and published via OCHA/HDX, adapted by Va Dunu under [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/legalcode). [Dataset](https://data.humdata.org/dataset/cod-ab-gha) and [machine-readable metadata](https://data.humdata.org/api/3/action/package_show?id=cod-ab-gha). Use of this data does not imply endorsement by GSS or the UN/OCHA.

We cross-checked the 16 names and overall layout against the [GSS 2021 census map](https://census2020.statsghana.gov.gh/gssmain/fileUpload/reportthemelist/PRINT_COPY_VERSION_FOUR%2022ND_SEPT_AT_8_30AM.pdf#page=3). The source's `Northern East` and `Hoe` are displayed as `North East` and `Ho`, respectively; the latter point is identified by Ho Municipal in the HDX capitals layer.

## Rebuild

Use the [GeoJSON resource](https://data.humdata.org/dataset/dc4c17cf-59d9-478c-b2b7-acd889241194/resource/c8d647a7-f396-4108-9fe4-cf7b31731a73/download/gha_admin_boundaries.geojson.zip). Extract only `gha_admin1.geojson` and `gha_admincapitals.geojson`. SHA-256, respectively:

- `3ad6d140032813c4a3982914f9a14b020fe27c1d2cf77c0ba350c4b46d59871b`
- `840d8802abb26bbe89f4857854e60d95442c8c186aa8784ebe53f1d7796a1945`

If the downloaded source changes, validate the version, license, and geometry before regenerating. Install build tools outside the app:

```sh
npm install --prefix /tmp/va-atlas-tooling --no-save --ignore-scripts mapshaper@0.6.113 d3-geo@3.1.1
/tmp/va-atlas-tooling/node_modules/.bin/mapshaper gha_admin1.geojson \
  -simplify weighted 10% keep-shapes -o format=geojson gha_admin1-simplified.geojson
ATLAS_D3_GEO=/tmp/va-atlas-tooling/node_modules/d3-geo/src/index.js \
  node scripts/generate-atlas-geography.mjs gha_admin1-simplified.geojson gha_admincapitals.geojson src/data/ghanaAtlasGeography.ts
```

Changes to the geography: shared-boundary simplification, fitted Mercator projection, SVG coordinates rounded to 0.1 units, display-name normalization, and selection of five existing city points. Every Atlas view shares the same administrative outlines and city story pins. Spice Trails, Flavor Notes, Festivals, and the Diaspora Bridge present editorial context beside the map: they do not draw routes, boundaries for flavors, festival sites, or delivery areas.
