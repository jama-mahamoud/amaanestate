import { EDITORIAL_IMAGE_MAP } from './editorialImages';

export type ImageFormat = 'avif' | 'webp' | 'jpeg';

const ALLOWED_WIDTHS = [320, 480, 640, 800, 960, 1200] as const;

interface LocalResponsiveSpec {
  prefix: string;
  widths: number[];
  fallbackSrc: string;
}

const ARTICLE_IMAGE_SLUGS = [
  'adaptive-reuse-industrial-silos',
  'biophilic-high-rise-sky-gardens',
  'brown-discount-commercial-retrofit-yields',
  'build-to-rent-multifamily-underwriting',
  'circadian-lighting-acoustic-home-design',
  'courtyard-residences-tactile-lime-plaster',
  'data-center-power-land-real-estate',
  'deep-energy-heritage-townhouse-retrofit',
  'digital-twin-lidar-construction-productivity',
  'dubai-real-estate-strategy-2033-dld',
  'eu-construction-products-regulation-dpp',
  'eu-epbd-commercial-retrofit-mandate',
  'geopolymer-low-carbon-concrete-trials',
  'home-battery-microgrids-heat-pump-roi',
  'hybrid-mass-timber-seismic-engineering',
  'prefabricated-facade-overcladding-retrofits',
  'rammed-earth-arid-climate-architecture',
  'reit-debt-maturities-balance-sheets',
  'singapore-ura-master-plan-housing-supply',
  'small-space-urban-apartment-joinery',
  'sovereign-capital-logistics-corridors',
  'sponge-city-coastal-urban-design',
  'travertine-climate-responsive-pavilions',
  'uk-planning-infrastructure-act-housing-reform',
  'volumetric-modular-prefabrication-economics',
] as const;

const REMEDIATED_ARTICLE_IMAGE_SLUGS = [
  'amaanestate-global-research-platform',
  'dubai-al-barari-villa',
  'dubai-downtown-burj-khalifa-night',
  'ethiopia-regional-rental-cities-2026',
  'london-luxury-flats-gallery-south-quay',
  'london-luxury-flats-gallery-vauxhall',
  'london-zone1-luxury-flat-oversupply-2026',
  'oklahoma-affordable-rental-market-2026',
  'pestana-cr7-paris-hotel-2027',
  'somali-region-cluster-development',
  'toronto-dc-gallery-cabbagetown-toronto',
  'toronto-dc-gallery-washington-dc',
  'toronto-vs-washington-dc-detached-homes-2026',
  'us-affordable-places-to-buy-2027',
  'us-cheapest-states-gallery-arkansas',
  'us-cheapest-states-gallery-west-virginia',
  'us-cheapest-states-to-live-2026',
  'us-housing-market-2026-slowdown',
] as const;

const MARKET_IMAGE_SLUGS = [
  'addis-ababa-urban-skyline',
  'berlin-residential-quarter',
  'china-urban-residential-skyline',
  'cleveland-ohio-residential',
  'islamabad-residential-sector',
  'london-residential-streets',
  'manhattan-residential-skyline',
  'new-delhi-residential-neighbourhood',
  'san-francisco-residential-hills',
  'tokyo-residential-skyline',
  'toledo-ohio-residential',
  'toronto-waterfront-skyline',
  'uk-residential-housing',
  'vancouver-coal-harbour-skyline',
] as const;

const PROPERTY_IMAGE_SLUGS = [
  'bali-ubud-tropical-villa',
  'dubai-marina-penthouse',
  'london-kensington-townhouse',
  'toronto-forest-hill-residence',
] as const;

const LOCAL_RESPONSIVE_MAP: Record<string, LocalResponsiveSpec> = (() => {
  const map: Record<string, LocalResponsiveSpec> = {};

  const registerKeyAndResolved = (key: string, spec: LocalResponsiveSpec) => {
    map[key] = spec;
    const resolved = EDITORIAL_IMAGE_MAP[key];
    if (resolved) {
      map[resolved] = spec;
    }
  };

  registerKeyAndResolved('hero-pavilion', {
    prefix: '/images/hero/hero-pavilion',
    widths: [400, 640, 768, 960, 1200],
    fallbackSrc: '/images/hero/hero-pavilion-768.jpg',
  });

  for (const key of [
    'investment-skyline',
    'architecture-pavilion',
    'construction-timber',
    'home-living',
    'global-news',
  ]) {
    registerKeyAndResolved(key, {
      prefix: `/images/opt/editorial/${key}`,
      widths: [480, 640, 960],
      fallbackSrc: EDITORIAL_IMAGE_MAP[key] || `/images/opt/editorial/${key}-640.webp`,
    });
  }

  registerKeyAndResolved('author-portrait', {
    prefix: '/images/opt/editorial/author-portrait',
    widths: [96, 160],
    fallbackSrc: EDITORIAL_IMAGE_MAP['author-portrait'] || '/images/opt/editorial/author-portrait-96.webp',
  });

  for (const slug of ARTICLE_IMAGE_SLUGS) {
    const publicPath = `/images/articles/${slug}.jpg`;
    registerKeyAndResolved(publicPath, {
      prefix: `/images/opt/articles/${slug}`,
      widths: [480, 640, 960],
      fallbackSrc: EDITORIAL_IMAGE_MAP[publicPath] || publicPath,
    });
  }

  for (const slug of REMEDIATED_ARTICLE_IMAGE_SLUGS) {
    const spec: LocalResponsiveSpec = {
      prefix: `/images/opt/articles/${slug}`,
      widths: [480, 640, 960],
      fallbackSrc: `/images/articles/${slug}.jpg`,
    };
    map[`/images/articles/${slug}.jpg`] = spec;
    map[`/images/articles/${slug}.webp`] = spec;
  }

  for (const slug of MARKET_IMAGE_SLUGS) {
    const spec: LocalResponsiveSpec = {
      prefix: `/images/opt/markets/${slug}`,
      widths: [480, 640, 960],
      fallbackSrc: `/images/markets/${slug}.jpg`,
    };
    map[`/images/markets/${slug}.jpg`] = spec;
    map[`/images/markets/${slug}.webp`] = spec;
  }

  for (const slug of PROPERTY_IMAGE_SLUGS) {
    const publicPath = `/images/properties/${slug}.jpg`;
    map[publicPath] = {
      prefix: `/images/opt/properties/${slug}`,
      widths: [480, 800],
      fallbackSrc: publicPath,
    };
  }

  return map;
})();

function resolveLocalSpec(cleanUrl: string): LocalResponsiveSpec | null {
  if (LOCAL_RESPONSIVE_MAP[cleanUrl]) {
    return LOCAL_RESPONSIVE_MAP[cleanUrl];
  }
  try {
    const parsed = new URL(cleanUrl, 'https://www.amaanestate.com');
    const host = parsed.hostname.toLowerCase();
    if (host === 'amaanestate.com' || host === 'www.amaanestate.com') {
      if (LOCAL_RESPONSIVE_MAP[parsed.pathname]) {
        return LOCAL_RESPONSIVE_MAP[parsed.pathname];
      }
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}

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
  hasResponsiveSources: boolean;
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
  const localSpec = resolveLocalSpec(cleanUrl);
  if (localSpec) {
    const maxRequested = widths.length > 0 ? Math.max(...widths) : localSpec.widths[localSpec.widths.length - 1];
    const filteredWidths = localSpec.widths.filter((w) => w <= maxRequested);
    const selectedWidths = filteredWidths.length > 0 ? filteredWidths : [localSpec.widths[0]];

    const avifSrcSet = selectedWidths
      .map((w) => `${localSpec.prefix}-${w}.avif ${w}w`)
      .join(', ');
    const webpSrcSet = selectedWidths
      .map((w) => `${localSpec.prefix}-${w}.webp ${w}w`)
      .join(', ');
    const fallbackWidth = selectedWidths[selectedWidths.length - 1];

    return {
      isExternal: false,
      hasResponsiveSources: true,
      originalSrc: cleanUrl,
      avifSrcSet,
      webpSrcSet,
      fallbackSrc: `${localSpec.prefix}-${fallbackWidth}.webp`,
    };
  }

  if (!isOptimizableExternalImageUrl(cleanUrl)) {
    return {
      isExternal: false,
      hasResponsiveSources: false,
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
    hasResponsiveSources: true,
    originalSrc: cleanUrl,
    avifSrcSet,
    webpSrcSet,
    fallbackSrc: buildOptimizedImageUrl(cleanUrl, fallbackWidth, 'webp', quality),
  };
}

