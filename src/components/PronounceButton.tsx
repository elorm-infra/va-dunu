import type { CSSProperties } from 'react';
import { Volume2 } from 'lucide-react';
import { designFoundations } from '../../packages/core/src/design/tokens';

export interface PronounceButtonProps {
  term: string;
  playing: boolean;
  onClick: () => void;
  activeLabel?: 'Speaking' | 'Stop';
  idleLabel?: 'Listen';
  className?: string;
  style?: CSSProperties;
  labelStyle?: CSSProperties;
  iconSize?: number;
}

export function PronounceButton({
  term,
  playing,
  onClick,
  activeLabel = 'Speaking',
  idleLabel = 'Listen',
  className,
  style,
  labelStyle,
  iconSize = designFoundations.icon.size.md,
}: PronounceButtonProps) {
  const visibleLabel = playing ? activeLabel : idleLabel;

  return (
    <button
      type="button"
      className={className}
      style={style}
      aria-pressed={playing}
      onClick={onClick}
    >
      <Volume2 size={iconSize} aria-hidden="true" />
      {labelStyle ? <span style={labelStyle}>{visibleLabel}</span> : visibleLabel}
      <span className="sr-only"> to {term}</span>
    </button>
  );
}
