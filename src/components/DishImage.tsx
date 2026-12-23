import type { CSSProperties } from 'react';
import { resolveDishImageSources, type DishImageVariant } from '../utils/dishImage';

export interface DishImageProps {
  src: string;
  alt: string;
  variant?: DishImageVariant;
  sizes?: string;
  width?: number;
  height?: number;
  loading?: 'eager' | 'lazy';
  decoding?: 'async' | 'sync' | 'auto';
  fetchPriority?: 'high' | 'low' | 'auto';
  className?: string;
  style?: CSSProperties;
}

export function DishImage({
  src,
  alt,
  variant = 'card',
  sizes,
  width,
  height,
  loading,
  decoding = 'async',
  fetchPriority,
  className,
  style,
}: DishImageProps) {
  const resolved = resolveDishImageSources(src, variant);
  const resolvedLoading = loading ?? (variant === 'hero' ? 'eager' : 'lazy');

  if (!resolved) {
    return (
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={resolvedLoading}
        decoding={decoding}
        fetchPriority={fetchPriority}
        className={className}
        style={style}
      />
    );
  }

  return (
    <picture className="dish-picture">
      <source
        type="image/webp"
        srcSet={resolved.webpSrcSet}
        sizes={sizes ?? resolved.defaultSizes}
      />
      <img
        src={resolved.fallbackSrc}
        alt={alt}
        width={width ?? resolved.width}
        height={height ?? resolved.height}
        loading={resolvedLoading}
        decoding={decoding}
        fetchPriority={fetchPriority}
        className={className}
        style={style}
      />
    </picture>
  );
}
