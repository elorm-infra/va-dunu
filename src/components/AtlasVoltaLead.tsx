import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Pause, Volume2 } from 'lucide-react';
import { GHANA_REGIONS } from '@va-dunu/core';
import { RECIPE_BY_ID } from '../data/recipes';
import { formatMinutesReadable, registerExternalSpeechStopper, stopSpeech } from '@va-dunu/core';
import { GhanaVoltaInset } from './GhanaAtlasMap';
import { DishImage } from './DishImage';
import { StatusNotice } from './ui/StatusNotice';
import './AtlasVoltaLead.css';
import { designFoundations } from '../../packages/core/src/design/tokens';

const place = GHANA_REGIONS.find(region => region.id === 'volta-ewe');
const dish = RECIPE_BY_ID['VD-026'];
const audioPath = `${import.meta.env.BASE_URL}audio/pronunciations/phrase-woezo-va-du-nu.mp3`;

interface Props {
  cookId: string;
  onSelectRecipe: (id: string) => void;
  onExploreMap: () => void;
}

export function AtlasVoltaLead({ cookId, onSelectRecipe, onExploreMap }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);

  useEffect(() => {
    const stopClip = () => {
      const clip = audio.current;
      if (!clip) return;
      if (!clip.paused) {
        clip.pause();
      }
      try {
        clip.currentTime = 0;
      } catch {
        // Ignore media seek errors when audio metadata is not loaded
      }
      setPlaying(false);
    };
    const unregister = registerExternalSpeechStopper(stopClip);
    return () => {
      unregister();
      stopClip();
    };
  }, []);

  const greeting = place?.greeting;
  if (!place || !greeting || !dish) return null;

  const toggleWelcome = () => {
    const clip = audio.current;
    if (!clip) return;
    if (!clip.paused) {
      clip.pause();
      return;
    }
    stopSpeech();
    setAudioError(false);
    void clip.play().catch(() => {
      setPlaying(false);
      setAudioError(true);
    });
  };

  return (
    <section className="atlas-volta" aria-labelledby="atlas-volta-title">
      <div className="atlas-volta-copy">
        <p className="atlas-volta-kicker">Start in Volta</p>
        <h2 id="atlas-volta-title">Where the lagoon meets the table</h2>
        <p>Fresh okra and zomi palm oil tell the story of this lagoon table. Start with fetri detsi and akple.</p>
        <button type="button" className="btn-secondary atlas-opening-map" onClick={onExploreMap}>
          Open the map <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" />
        </button>
        <div className="atlas-volta-welcome">
          <p><strong lang="ee">{greeting.phrase}</strong><br />{greeting.translation} <span>({greeting.language})</span></p>
          <audio ref={audio} preload="none" src={audioPath}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => { setPlaying(false); setAudioError(true); }}
          />
          <button type="button" className="btn-secondary" onClick={toggleWelcome}>
            {playing ? <Pause size={designFoundations.icon.size.md} aria-hidden="true" /> : <Volume2 size={designFoundations.icon.size.md} aria-hidden="true" />}
            {playing ? 'Pause welcome' : 'Hear the welcome'}
          </button>
          {audioError && (
            <StatusNotice tone="warning" compact role="status" className="atlas-volta-audio-status">
              Audio is unavailable. The welcome is written above.
            </StatusNotice>
          )}
        </div>
        <button id={cookId} type="button" className="btn-primary atlas-volta-cook" onClick={() => onSelectRecipe(dish.id)}>
          Cook fetri detsi <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" />
        </button>
        <p className="atlas-volta-time">{formatMinutesReadable(dish.totalMinutes)} · Recipe</p>
      </div>

      <figure className="atlas-volta-visual">
        {place.heroImage && (
          <DishImage
            src={place.heroImage}
            alt="Fetri detsi served with akple"
            variant="detail"
            loading="eager"
          />
        )}
        <figcaption>
          <GhanaVoltaInset />
          <div><strong>Volta Region, Ghana</strong><button type="button" className="atlas-volta-map-link" onClick={onExploreMap}>Explore the map <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" /></button></div>
        </figcaption>
      </figure>
    </section>
  );
}
