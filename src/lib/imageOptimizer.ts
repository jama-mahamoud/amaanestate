export type ImageFormat = 'avif' | 'webp' | 'jpeg';

const ALLOWED_WIDTHS = [320, 480, 640, 800, 960, 1200] as const;

export function isOptimizableExternalImageUrl(rawUrl?: string | null): boolean {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned || !/^https:\/\//i.test(cleaned)) return false;

  try {
    const parsed = new URL(cleaned);
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return false;
    }
    if (host === 'amaanestate.com' || host === 'www.amaanestate.com') {
      return false;
    }
    if (/\.svg(\?|$)/i.test(parsed.pathname)) {
      return false;
    }
    if (/^\/api\/img\b/i.test(parsed.pathname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function snapWidth(width: number): number {
  for (const allowed of ALLOWED_WIDTHS) {
    if (width <= allowed) return allowed;
  }
  return ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1];
}

export function buildOptimizedImageUrl(
  rawUrl: string,
  width: number,
  format: ImageFormat = 'webp',
  quality = 76
): string {
  const safeWidth = snapWidth(width);
  const safeQuality = Math.max(60, Math.min(85, Math.round(quality)));
  return `/api/img?url=${encodeURIComponent(rawUrl)}&w=${safeWidth}&q=${safeQuality}&fmt=${format}`;
}

export interface ResponsiveExternalImageSources {
  isExternal: boolean;
  originalSrc: string;
  avifSrcSet?: string;
  webpSrcSet?: string;
  fallbackSrc: string;
}

export function getResponsiveImageSources(
  rawUrl: string,
  widths: number[] = [480, 800],
  quality = 76
): ResponsiveExternalImageSources {
  const cleanUrl = (rawUrl || '').trim();
  if (!isOptimizableExternalImageUrl(cleanUrl)) {
    return {
      isExternal: false,
      originalSrc: cleanUrl,
      fallbackSrc: cleanUrl,
    };
  }

  const normalizedWidths = Array.from(new Set(widths.map(snapWidth))).sort((a, b) => a - b);
  const avifSrcSet = normalizedWidths
    .map((w) => `${buildOptimizedImageUrl(cleanUrl, w, 'avif', quality)} ${w}w`)
    .join(', ');
  const webpSrcSet = normalizedWidths
    .map((w) => `${buildOptimizedImageUrl(cleanUrl, w, 'webp', quality)} ${w}w`)
    .join(', ');
  const fallbackWidth = normalizedWidths[normalizedWidths.length - 1] || 800;

  return {
    isExternal: true,
    originalSrc: cleanUrl,
    avifSrcSet,
    webpSrcSet,
    fallbackSrc: buildOptimizedImageUrl(cleanUrl, fallbackWidth, 'webp', quality),
  };
}
