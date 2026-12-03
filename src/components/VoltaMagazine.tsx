import { useRef, useState } from 'react';
import { ArrowRight, Pause, Volume2 } from 'lucide-react';
import { GHANA_REGIONS } from '../data/atlasAndGlossary';
import { GhanaVoltaInset } from './GhanaAtlasMap';
import './VoltaMagazine.css';

const volta = GHANA_REGIONS.find((region) => region.id === 'volta-ewe');
const welcomeClip = `${import.meta.env.BASE_URL}audio/pronunciations/phrase-woezor-va-du-nu.mp3`;

export function VoltaMagazine() {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);

  const hearWelcome = async () => {
    const audio = player.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    setAudioError(false);
    try { await audio.play(); } catch { setPlaying(false); setAudioError(true); }
  };

  return (
    <section className="section volta-issue" aria-labelledby="volta-cover-title">
      <div className="container">
        <div className="volta-issue-masthead">
          <p>The Ghana Table</p><p>Issue 01 <span aria-hidden="true">/</span> Volta</p>
        </div>
        <div className="volta-issue-cover">
          <div className="volta-issue-copy">
            <p className="volta-issue-kicker">Field notes from the Ghanaian kitchen</p>
            <h2 id="volta-cover-title">Where the lagoon meets the table.</h2>
            <p className="volta-issue-dek">Okra, smoked fish, a little zomi. In this edition we start with a bowl of fetri detsi and a piece of akple to scoop it up.</p>
            <a className="btn-primary volta-issue-cook" href="#/recipe/VD-026">Cook fetri detsi <ArrowRight size={18} aria-hidden="true" /></a>
            {volta?.greeting && (
              <div className="volta-issue-welcome">
                <p><span lang="ee">{volta.greeting.phrase}</span> <span>· {volta.greeting.translation}</span></p>
                <audio ref={player} src={welcomeClip} preload="none"
                  onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
                  onError={() => { setPlaying(false); setAudioError(true); }} />
                <button type="button" onClick={() => void hearWelcome()}>
                  {playing ? <Pause size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
                  {playing ? 'Pause welcome' : 'Hear the Ewe welcome'}
                </button>
                {audioError && <p role="status">Audio is unavailable. The welcome is written above.</p>}
              </div>
            )}
          </div>
          {volta?.heroImage && (
            <figure className="volta-issue-figure">
              <div className="volta-issue-image">
                <img src={volta.heroImage} alt="Fetri detsi served with akple" loading="lazy" />
                <span aria-hidden="true">VOLTA</span>
              </div>
              <figcaption><GhanaVoltaInset /><span><strong>Volta Region, Ghana</strong><br />Fetri detsi and akple</span></figcaption>
            </figure>
          )}
        </div>
        <nav aria-label="In this edition" className="volta-issue-index">
          <a href="#/recipe/VD-026"><span aria-hidden="true">01</span><span>The dish <strong>Fetri detsi</strong></span></a>
          <a href="#/atlas"><span aria-hidden="true">02</span><span>The place <strong>Open the Atlas</strong></span></a>
          <a href="#/pantry"><span aria-hidden="true">03</span><span>The pantry <strong>Explore the ingredients</strong></span></a>
        </nav>
      </div>
    </section>
  );
}
