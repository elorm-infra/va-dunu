import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import './FoodSteam.css';

type SteamScene = 'home' | 'jollof' | 'kelewele' | 'grill';
type Wisp = readonly [x: number, y: number, width: number, drift: number, delay: number];

// Anchors are in source-image coordinates so they follow the food through object-fit crops.
const scenes: Record<SteamScene, { ratio: number; wisps: readonly Wisp[] }> = {
  home: { ratio: 1376 / 768, wisps: [[54, 41, 8, -15, 0], [57, 42, 7, 12, 330], [72, 23, 7, 10, 100], [75, 23, 6, -8, 470]] },
  jollof: { ratio: 1200 / 896, wisps: [[50, 48, 10, -13, 80], [58, 48, 9, 14, 390]] },
  kelewele: { ratio: 1200 / 896, wisps: [[34, 42, 9, -10, 50], [45, 46, 8, 12, 400]] },
  grill: { ratio: 1200 / 896, wisps: [[42, 50, 11, -12, 0], [54, 47, 10, 14, 370]] },
};

export function FoodSteam({ scene }: { scene: SteamScene }) {
  const host = useRef<HTMLSpanElement>(null);
  const [inFrame, setInFrame] = useState(false);
  const gradient = useId();
  const { ratio, wisps } = scenes[scene];

  useEffect(() => {
    const node = host.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setInFrame(entry.isIntersecting && entry.intersectionRatio >= 0.18), { threshold: 0.18 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <span ref={host} className="food-steam" data-scene={scene} data-in-frame={inFrame}
      aria-hidden="true" style={{ '--steam-image-ratio': ratio } as CSSProperties}>
      <span className="food-steam-sheet">
        {wisps.map(([x, y, width, drift, delay], i) => (
          <span className="food-steam-origin" key={i} data-origin-x={x} data-origin-y={y}
            style={{
              '--steam-x': `${x}%`, '--steam-y': `${y}%`, '--steam-width': `${width}%`,
              '--steam-drift': `${drift}%`, '--steam-delay': `${delay}ms`,
            } as CSSProperties}>
            <svg className="food-steam-wisp" viewBox="0 0 96 146" focusable="false">
              <defs>
                <linearGradient id={`${gradient}-${i}`} x1="0%" y1="100%" x2="0%" y2="0%" gradientUnits="objectBoundingBox">
                  <stop offset="0" stopColor="currentColor" stopOpacity="0" />
                  <stop offset=".28" stopColor="currentColor" stopOpacity=".53" />
                  <stop offset=".66" stopColor="currentColor" stopOpacity=".28" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={i % 2 ? 'M50 145C26 116 74 96 48 78S33 41 64 23 66 8 58 0' : 'M46 145C68 119 31 102 58 80S74 47 44 29 36 9 46 0'}
                fill="none" stroke={`url(#${gradient}-${i})`} strokeWidth="12" strokeLinecap="round" />
            </svg>
          </span>
        ))}
      </span>
    </span>
  );
}
