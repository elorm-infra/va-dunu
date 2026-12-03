import { useRef, useState } from 'react';
import { ArrowRight, Pause, Volume2 } from 'lucide-react';
import { GHANA_REGIONS } from '../data/atlasAndGlossary';
import { RECIPE_BY_ID } from '../data/recipes';
import { formatMinutesReadable, stopSpeech } from '../utils/formatters';
import './AtlasVoltaLead.css';

const place = GHANA_REGIONS.find(region => region.id === 'volta-ewe');
const dish = RECIPE_BY_ID['VD-026'];
const audioPath = `${import.meta.env.BASE_URL}audio/pronunciations/phrase-woezor-va-du-nu.mp3`;

interface Props {
  geometry: readonly { id: string; path: string }[];
  onSelectRecipe: (id: string) => void;
  onExploreMap: () => void;
}

export function AtlasVoltaLead({ geometry, onSelectRecipe, onExploreMap }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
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
        <p>Fresh okra, lagoon seafood and zomi palm oil tell the story of this table. Start with fetri detsi, a silky okra soup to serve with akple.</p>
        <div className="atlas-volta-welcome">
          <p><strong lang="ee">{greeting.phrase}</strong><br />{greeting.translation} <span>({greeting.language})</span></p>
          <audio ref={audio} preload="none" src={audioPath}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => { setPlaying(false); setAudioError(true); }}
          />
          <button type="button" className="btn-secondary" onClick={toggleWelcome}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
            {playing ? 'Pause welcome' : 'Hear the welcome'}
          </button>
          <p className="atlas-volta-audio-status" role="status">{audioError ? 'Audio is unavailable. The welcome is written above.' : ''}</p>
        </div>
        <button type="button" className="btn-primary atlas-volta-cook" onClick={() => onSelectRecipe(dish.id)}>
          Cook fetri detsi <ArrowRight size={16} aria-hidden="true" />
        </button>
        <p className="atlas-volta-time">{formatMinutesReadable(dish.totalMinutes)} · Recipe</p>
      </div>

      <figure className="atlas-volta-visual">
        {place.heroImage && <img src={place.heroImage} alt="Fetri detsi served with akple" />}
        <figcaption>
          <svg viewBox="50 25 300 455" width="42" height="60" aria-hidden="true">
            {geometry.map(({ id, path }) => (
              <path key={id} d={path} className={id === place.id ? 'atlas-volta-outline is-volta' : 'atlas-volta-outline'} />
            ))}
          </svg>
          <div><strong>Volta Region, Ghana</strong><button type="button" className="atlas-volta-map-link" onClick={onExploreMap}>Explore the map <ArrowRight size={15} aria-hidden="true" /></button></div>
        </figcaption>
      </figure>
    </section>
  );
}
