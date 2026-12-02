import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../utils/motion';

interface RollingNumberProps {
  value: number;
  format?: (val: number) => string;
  durationMs?: number;
  className?: string;
}

/**
 * Smooth cubic ease-out rolling odometer for guest scalers, meal-kit prices,
 * per-plate costs, hosting quotes, and Forge Batch #001 serial counters.
 */
export function RollingNumber({
  value,
  format = (n) => String(Math.round(n)),
  durationMs = 300,
  className = 'tabular',
}: RollingNumberProps) {
  const [display, setDisplay] = useState<number>(value);
  const fromRef = useRef<number>(value);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === value || prefersReducedMotion()) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth ease-out cubic: brisk start, silky landing
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (value - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
        setDisplay(value);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      fromRef.current = value;
    };
  }, [value, durationMs]);

  return <span className={className}>{format(display)}</span>;
}

interface AcousticWaveformProps {
  active: boolean;
  color?: string;
  label?: string;
}

/**
 * Organic 5-bar acoustic waveform pulsing smoothly while Cook Mode reads aloud or listens.
 */
export function AcousticWaveform({
  active,
  color = '#F39A82',
  label = 'Audio active',
}: AcousticWaveformProps) {
  return (
    <span
      className={`acoustic-wave ${active ? 'is-active' : ''}`}
      role="status"
      aria-label={active ? label : undefined}
      aria-hidden={!active}
    >
      {[0, 1, 2, 3, 4].map((idx) => (
        <span
          key={idx}
          className="acoustic-wave-bar"
          style={{
            backgroundColor: color,
            animationDelay: `${idx * 95}ms`,
          }}
        />
      ))}
    </span>
  );
}
