import { useId, useState } from 'react';
import { atlasStoryPins, ghanaBoundaries, ghanaBoundaryViewBox } from '../data/ghanaAtlasGeography';
import type { GhanaRegionId } from '@va-dunu/core';
import { FormField } from './ui/FormField';
import './GhanaAtlasMap.css';

const codeForStory: Partial<Record<GhanaRegionId, string>> = {
  'northern-savannah': 'GH08',
  'forest-akan': 'GH02',
  'central-fante': 'GH05',
  'coastal-ga': 'GH07',
  'volta-ewe': 'GH14',
};

export function GhanaVoltaInset({ story = 'volta-ewe' }: { story?: GhanaRegionId } = {}) {
  return (
    <svg className="ghana-boundary-inset" viewBox={ghanaBoundaryViewBox} width="42" height="60" aria-hidden="true">
      {ghanaBoundaries.map((region) => <path key={region.code} d={region.path} className={region.code === codeForStory[story] ? 'atlas-volta-outline is-volta' : 'atlas-volta-outline'} />)}
    </svg>
  );
}

export function GhanaAtlasMap({ story, onSelectStory }: { story: GhanaRegionId; onSelectStory: (id: GhanaRegionId) => void }) {
  const mapId = useId();
  const [override, setOverride] = useState<{ story: GhanaRegionId; code: string }>();
  const selectedCode = override?.story === story ? override.code : codeForStory[story];
  const chooseBoundary = (code: string) => setOverride({ story, code });
  return (
    <section className="ghana-map" aria-label="Ghana administrative geography">
      <div className="ghana-map-heading">
        <div>
          <h3>Ghana’s 16 regions</h3>
          <p>Boundaries show administrative regions. City pins open food stories, not culinary borders.</p>
        </div>
        <FormField label="Find a region" density="compact">
          <select value={selectedCode ?? ''} onChange={(event) => chooseBoundary(event.target.value)}>
            <option value="">All regions</option>
            {ghanaBoundaries.map(({ code, name }) => <option value={code} key={code}>{name}</option>)}
          </select>
        </FormField>
      </div>
      <svg viewBox={ghanaBoundaryViewBox} role="group" aria-labelledby={mapId} className="ghana-map-plate">
        <title id={mapId}>Ghana’s 2021 regional boundaries and five food-story city pins</title>
        <g aria-hidden="true">
          {ghanaBoundaries.map((region) => (
            <path
              key={region.code}
              d={region.path}
              data-region-code={region.code}
              className={region.code === selectedCode ? 'ghana-region is-highlighted' : 'ghana-region'}
              onClick={() => chooseBoundary(region.code)}
            ><title>{region.name}</title></path>
          ))}
        </g>
        {atlasStoryPins.map((city) => (
          <g
            key={city.name}
            role="button"
            tabIndex={0}
            aria-label={`Open ${city.name} food story`}
            aria-pressed={story === city.story}
            className="ghana-story-pin"
            onClick={() => { setOverride(undefined); onSelectStory(city.story); }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              setOverride(undefined);
              onSelectStory(city.story);
            }}
          >
            <circle cx={city.x} cy={city.y} r="33" className="ghana-pin-hit" />
            <circle cx={city.x} cy={city.y} r="4.5" className="ghana-pin-dot" />
            <text x={city.x + city.dx} y={city.y + city.dy} textAnchor={city.dx < 0 ? 'end' : 'start'} aria-hidden="true">{city.name}</text>
          </g>
        ))}
        <text className="ghana-map-sea" x="165" y="418" textAnchor="middle" aria-hidden="true">Gulf of Guinea</text>
      </svg>
      <p className="ghana-map-source"><a href="https://data.humdata.org/dataset/cod-ab-gha">Ghana Statistical Service via OCHA/HDX</a> · 2021 boundaries · <a href="https://creativecommons.org/licenses/by/3.0/igo/legalcode">CC BY 3.0 IGO</a></p>
    </section>
  );
}
