import { BRAND_LOCKUP, designFoundations, formatEditorialAriaLabel } from '@va-dunu/core';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowRight, Pause, Volume2 } from 'lucide-react';
import { GHANA_TABLE_ISSUES } from '../data/ghanaTableIssues';
import type { GhanaRegionId } from '@va-dunu/core';
import { FoodSteam } from './FoodSteam';
import { DishImage } from './DishImage';
import { ToggleGroup } from './ToggleGroup';
import { StatusNotice } from './ui/StatusNotice';
import './VoltaMagazine.css';

const GHANA_SILHOUETTE_PATH =
  'M60 25L145 25L215 15L234 25L227 44L256 68L266 130L276 190L271 256L305 324L290 347L232 357L186 380L136 393L107 411L43 389L52 351L34 296L54 235L74 163L63 113L53 48Z';

const ISSUE_REGION_PATHS: Partial<Record<GhanaRegionId, string>> = {
  'volta-ewe': 'M240 266L271 256L277 298L305 324L291 346L273 348L254 335L238 324L244 288Z',
  'coastal-ga': 'M202 349L241 327L274 348L240 352L208 366Z',
  'forest-akan': 'M102 248L152 234L217 260L174 295L157 339L115 333L85 312L88 279Z',
  'northern-savannah': 'M152 99L199 72L236 67L255 92L266 131L255 166L240 197L214 191L219 143L164 130L149 112Z',
  'central-fante': 'M105 316L158 338L201 350L207 367L183 382L136 393L133 360L100 326Z',
};

function IssueRegionInset({ story }: { story: GhanaRegionId }) {
  const highlightPath = ISSUE_REGION_PATHS[story];
  return (
    <svg className="ghana-boundary-inset" viewBox="0 0 340 435" width="42" height="60" aria-hidden="true">
      <path d={GHANA_SILHOUETTE_PATH} className="atlas-volta-outline" />
      {highlightPath && <path d={highlightPath} className="atlas-volta-outline is-volta" />}
    </svg>
  );
}
const issueWelcomeMeta: Record<string, { lang: string; buttonLabel: string; clip: string }> = {
  'volta-ewe': {
    lang: 'ee',
    buttonLabel: 'Hear the Ewe welcome',
    clip: 'audio/pronunciations/phrase-woezo-va-du-nu.mp3',
  },
  'coastal-ga': {
    lang: 'gaa',
    buttonLabel: 'Hear the Ga welcome',
    clip: 'audio/pronunciations/phrase-ojekoo-agoo.mp3',
  },
  'forest-akan': {
    lang: 'tw',
    buttonLabel: 'Hear the Twi welcome',
    clip: 'audio/pronunciations/phrase-akwaaba.mp3',
  },
  'northern-savannah': {
    lang: 'dag',
    buttonLabel: 'Hear the Northern welcome',
    clip: 'audio/pronunciations/phrase-dasuba-maraba.mp3',
  },
  'central-fante': {
    lang: 'fat',
    buttonLabel: 'Hear the Fante welcome',
    clip: 'audio/pronunciations/phrase-akwaaba-bra-bedzi.mp3',
  },
};
const shortIssueLabels = ['Volta', 'Accra', 'Ashanti', 'North', 'Coast'] as const;

const issueLayout = '(max-width: 720px)';
function subscribeToIssueLayout(notify: () => void) {
  const media = window.matchMedia(issueLayout);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}
const usesMobileIssueLayout = () => window.matchMedia(issueLayout).matches;

export function VoltaMagazine() {
  const player = useRef<HTMLAudioElement>(null);
  const masthead = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const artwork = useRef<HTMLDivElement>(null);
  const mobileLayout = useSyncExternalStore(subscribeToIssueLayout, usesMobileIssueLayout, () => false);
  const reframeCover = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);

  const [selected, setSelected] = useState(0);
  const [hasTurnedCover, setHasTurnedCover] = useState(false);
  const issue = GHANA_TABLE_ISSUES[selected];
  const welcomeMeta = issueWelcomeMeta[issue.region];
  const welcomeClip = welcomeMeta ? `${import.meta.env.BASE_URL}${welcomeMeta.clip}` : '';
  const recipeHref = `#/recipe/${issue.recipeId}`;

  useLayoutEffect(() => {
    if (!reframeCover.current) return;
    reframeCover.current = false;
    if (!mobileLayout) return;
    const title = heading.current;
    const start = masthead.current;
    if (!title || !start) return;
    const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
    const dock = document.querySelector('.mobile-bottom-dock')?.getBoundingClientRect();
    const visibleBottom = dock && dock.height > 0 ? dock.top : window.innerHeight;
    const titleBounds = title.getBoundingClientRect();
    // A tap previews the cover; keyboard users keep the selector in view to browse.
    if (titleBounds.bottom > visibleBottom - 12 || (artwork.current?.getBoundingClientRect().top ?? titleBounds.top) < headerBottom) {
      window.scrollTo({ top: window.scrollY + start.getBoundingClientRect().top - headerBottom - 12, behavior: 'instant' });
    }
  }, [selected, mobileLayout]);

  const selectIssue = (index: number, pointer: boolean) => {
    if (index === selected) return;
    reframeCover.current = pointer;
    setHasTurnedCover(true);
    player.current?.pause();
    setPlaying(false);
    setAudioError(false);
    setSelected(index);
  };

  const hearWelcome = async () => {
    const audio = player.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    setAudioError(false);
    try { await audio.play(); } catch { setPlaying(false); setAudioError(true); }
  };

  const issueShelf = (
    <div className="ghana-issue-browse">
      {mobileLayout && <p className="ghana-issue-browse-label">Browse all five issues</p>}
        <ToggleGroup<number>
          className="ghana-issue-shelf"
          activeClassName=""
          ariaLabel={formatEditorialAriaLabel('issues')}
          value={selected}
          onChange={(index, event) => selectIssue(index, event.detail > 0)}
          options={GHANA_TABLE_ISSUES.map((edition, index) => ({
            value: index,
            label: (
              <>
                <span className="ghana-issue-number">{mobileLayout ? edition.number : `Issue ${edition.number}`}</span>{' '}
                <strong className={mobileLayout ? 'ghana-issue-short-label' : 'ghana-issue-wide-label'}>
                  {mobileLayout ? shortIssueLabels[index] : edition.regionLabel}
                </strong>
              </>
            ),
          }))}
        />
    </div>
  );

  return (
    <section className="section volta-issue" aria-labelledby="volta-cover-title">
      <div className="container">
        <div className="volta-issue-masthead" ref={masthead}>
          <p>{BRAND_LOCKUP}</p><p>Issue {issue.number} <span aria-hidden="true">/</span> {issue.regionLabel}</p>
        </div>
        {!mobileLayout && issueShelf}
        <div className="sr-only" role="status">{`Issue ${issue.number}: ${issue.title}`}</div>
        <div className="volta-issue-cover" data-issue={issue.number}>
          <div className="volta-issue-copy">
            <p className="volta-issue-kicker">{issue.kicker}</p>
            <h2 id="volta-cover-title" ref={heading}>{issue.title}</h2>
            <p className="volta-issue-dek">{issue.dek}</p>
            <a className="btn-primary volta-issue-cook" href={recipeHref}>{issue.cookLabel} <ArrowRight size={designFoundations.icon.size.lg} aria-hidden="true" /></a>
            {issue.greeting && welcomeMeta && (
              <div className="volta-issue-welcome">
                <p><span lang={welcomeMeta.lang}>{issue.greeting.phrase}</span> <span>· {issue.greeting.translation}</span></p>
                <audio key={issue.number} ref={player} src={welcomeClip} preload="none"
                  onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
                  onError={() => { setPlaying(false); setAudioError(true); }} />
                <button type="button" onClick={() => void hearWelcome()}>
                  {playing ? <Pause size={designFoundations.icon.size.md} aria-hidden="true" /> : <Volume2 size={designFoundations.icon.size.md} aria-hidden="true" />}
                  {playing ? 'Pause welcome' : welcomeMeta.buttonLabel}
                </button>
                {audioError && (
                  <StatusNotice tone="warning" compact role="status">
                    Audio is unavailable. The welcome is written above.
                  </StatusNotice>
                )}
              </div>
            )}
          </div>
          <figure className="volta-issue-figure">
            <div key={issue.number} ref={artwork} className={`volta-issue-image${hasTurnedCover ? ' ghana-issue-reveal' : ''}`}>
              {'image' in issue.cover ? (
                <DishImage
                  src={`${import.meta.env.BASE_URL}images/${issue.cover.image}`}
                  alt={issue.cover.alt}
                  variant="card"
                  loading="lazy"
                  sizes="(max-width: 768px) 92vw, 480px"
                />
              ) : (
                <svg className="ghana-issue-leaf" viewBox="0 0 600 450" aria-hidden="true">
                  <path d="M-60 488C88 208 291 137 629 88 558 339 295 474-60 488Z" fill="none" stroke="currentColor" strokeWidth="2" />
                  <path d="M-7 459 562 144M77 414l89-151m-36 117 208-39m-140-9 88-126m-13 83 189-36m-107-10 86-90m-22 58 129-26" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              )}
              {issue.number === '04' && <FoodSteam scene="grill" />}
              <span className="volta-cover-word" aria-hidden="true">{issue.coverWord}</span>
            </div>
            <figcaption><IssueRegionInset story={issue.region} /><span><strong>{issue.number === '01' ? 'Volta Region, Ghana' : `${issue.regionLabel}, Ghana`}</strong><br />{issue.caption}</span></figcaption>
          </figure>
        </div>
        {mobileLayout && issueShelf}
        <nav aria-label="In this edition" className="volta-issue-index">
          <a href={recipeHref}><span aria-hidden="true">01</span><span>The dish <strong>{issue.recipeLabel}</strong></span></a>
          <a href="#/atlas"><span aria-hidden="true">02</span><span>The place <strong>Open the Atlas</strong></span></a>
          <a href="#/pantry"><span aria-hidden="true">03</span><span>The pantry <strong>Explore the ingredients</strong></span></a>
        </nav>
      </div>
    </section>
  );
}
