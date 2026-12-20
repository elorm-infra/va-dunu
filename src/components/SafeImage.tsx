import { useState, type ImgHTMLAttributes, type SyntheticEvent } from 'react';
import './SafeImage.css';

export interface SafeImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'width' | 'height'> {
  width: number | string;
  height: number | string;
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt = '',
  width,
  height,
  decoding = 'async',
  className,
  style,
  onError,
  fallbackLabel,
  ...rest
}: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const currentSrc = src ?? '';
  const hasError = !currentSrc || failedSrc === currentSrc;

  const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
    setFailedSrc(currentSrc);
    onError?.(event);
  };

  if (hasError) {
    const label = fallbackLabel ?? (alt.trim() || 'Image unavailable');
    const numericWidth = Number(width);
    const numericHeight = Number(height);
    const fallbackStyle =
      Number.isFinite(numericWidth) &&
      numericWidth > 0 &&
      Number.isFinite(numericHeight) &&
      numericHeight > 0
        ? { aspectRatio: `${numericWidth} / ${numericHeight}`, ...style }
        : style;

    return (
      <div
        className={className ? `safe-image-fallback ${className}` : 'safe-image-fallback'}
        data-safe-image-fallback="true"
        role={alt.trim() ? 'img' : undefined}
        aria-label={alt.trim() ? alt : undefined}
        aria-hidden={alt.trim() ? undefined : true}
        style={fallbackStyle}
      >
        <span className="safe-image-fallback-label">{label}</span>
      </div>
    );
  }

  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      width={width}
      height={height}
      decoding={decoding}
      className={className}
      style={style}
      onError={handleError}
    />
  );
}
