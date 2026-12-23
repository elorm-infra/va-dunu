import { DISH_IMAGE_MANIFEST } from '../data/imageManifest';

export type DishImageVariant = 'thumb' | 'card' | 'detail' | 'hero';

export interface ResolvedDishImage {
  readonly fileName: string;
  readonly fallbackSrc: string;
  readonly webpSrcSet: string;
  readonly defaultSizes: string;
  readonly width: number;
  readonly height: number;
}

const DEFAULT_SIZES: Record<DishImageVariant, string> = {
  thumb: '64px',
  card: '(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 320px',
  detail: '(max-width: 768px) 100vw, 680px',
  hero: '100vw',
};

function normalizeBaseUrl(baseUrl: string): string {
  if (!baseUrl) return './';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

function extractCanonicalFileName(src: string): string | null {
  const trimmed = src.trim();
  if (!trimmed || /^(?:https?:|data:|blob:)/i.test(trimmed)) return null;
  const cleanPath = trimmed.split(/[?#]/, 1)[0];
  const match = /(?:^|\/)images\/([a-z0-9-]+\.jpg)$/i.exec(cleanPath) || /^([a-z0-9-]+\.jpg)$/i.exec(cleanPath);
  return match ? match[1] : null;
}

export function resolveDishImageSources(
  src: string,
  variant: DishImageVariant = 'card',
  baseUrl: string = import.meta.env?.BASE_URL ?? './',
): ResolvedDishImage | null {
  const fileName = extractCanonicalFileName(src);
  if (!fileName) return null;

  const entry = DISH_IMAGE_MANIFEST[fileName];
  if (!entry) return null;

  const base = normalizeBaseUrl(baseUrl);
  const slug = fileName.slice(0, -4);
  const imagePrefix = `${base}images/${slug}`;
  const fallbackSrc = `${imagePrefix}.jpg`;

  let webpSrcSet: string;
  if (variant === 'thumb') {
    const thumbWidth = entry.widths[0];
    webpSrcSet = `${imagePrefix}-${thumbWidth}w.webp ${thumbWidth}w`;
  } else {
    const responsiveWidths = entry.widths.filter((w) => w >= 640);
    const candidates = responsiveWidths.length > 0 ? responsiveWidths : entry.widths;
    webpSrcSet = candidates.map((w) => `${imagePrefix}-${w}w.webp ${w}w`).join(', ');
  }

  return {
    fileName,
    fallbackSrc,
    webpSrcSet,
    defaultSizes: DEFAULT_SIZES[variant],
    width: entry.width,
    height: entry.height,
  };
}
