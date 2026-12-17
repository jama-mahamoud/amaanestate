import {
  GlobalMarketComparisonCity,
  GlobalMarketComparisonReport,
  GlobalMarketCountrySummary,
  GlobalMarketReport,
  MarketDataPeriodType,
  MarketTrendDirection,
} from '../types';
import { countryCodeToFlag, normalizeCountryInfo } from './countries';

export function slugifyMarketSegment(raw?: string | null): string {
  const value = (raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return value;
}

export function buildMarketReportSlug(
  title?: string | null,
  cityName?: string | null,
  fallback?: string | null
): string {
  const titleSlug = slugifyMarketSegment(title);
  const citySlug = slugifyMarketSegment(cityName);

  if (!citySlug) {
    return titleSlug || slugifyMarketSegment(fallback);
  }
  if (!titleSlug) {
    return citySlug || slugifyMarketSegment(fallback);
  }
  if (titleSlug === citySlug || titleSlug.startsWith(`${citySlug}-`)) {
    return titleSlug;
  }
  return `${citySlug}-${titleSlug}`;
}

export function deriveCountrySlug(countryName?: string | null): string {
  const normalized = normalizeCountryInfo(countryName);
  return slugifyMarketSegment(normalized?.name || countryName || '');
}

export function resolveReportCanonicalUrl(
  report: Pick<GlobalMarketReport, 'country_slug' | 'slug' | 'canonical_url'>,
  knownReports: Array<Pick<GlobalMarketReport, 'country_slug' | 'slug'>> = [],
  origin = 'https://www.amaanestate.com'
): string {
  const cleanOrigin = (origin || 'https://www.amaanestate.com').trim().replace(/\/+$/, '');
  const cleanCountrySlug = slugifyMarketSegment(report.country_slug);
  const cleanReportSlug = slugifyMarketSegment(report.slug);
  const selfCanonicalUrl = `${cleanOrigin}/global-markets/${encodeURIComponent(cleanCountrySlug)}/${encodeURIComponent(cleanReportSlug)}`;

  const override = (report.canonical_url || '').trim();
  if (!override || !isValidHttpUrl(override)) {
    return selfCanonicalUrl;
  }

  try {
    const parsedOverride = new URL(override);
    const originHost = new URL(cleanOrigin).hostname.replace(/^www\./, '').toLowerCase();
    const overrideHost = parsedOverride.hostname.replace(/^www\./, '').toLowerCase();
    const isSameSite = overrideHost === 'amaanestate.com' || overrideHost === originHost;

    if (isSameSite) {
      const cleanPath = parsedOverride.pathname.replace(/\/+$/, '');
      if (cleanPath.startsWith('/global-markets')) {
        const segments = cleanPath
          .slice('/global-markets'.length)
          .split('/')
          .filter(Boolean);

        // A report detail page should not canonicalize to a broken 404 internal report URL
        // or collapse onto a country overview hub.
        if (segments.length !== 2) {
          return selfCanonicalUrl;
        }

        const targetCountry = slugifyMarketSegment(decodeURIComponent(segments[0]));
        const targetSlug = slugifyMarketSegment(decodeURIComponent(segments[1]));
        const isSelfTarget =
          targetCountry === cleanCountrySlug && targetSlug === cleanReportSlug;

        if (!isSelfTarget) {
          const existsInKnownReports = knownReports.some(
            (candidate) =>
              slugifyMarketSegment(candidate.country_slug) === targetCountry &&
              slugifyMarketSegment(candidate.slug) === targetSlug
          );
          if (!existsInKnownReports) {
            return selfCanonicalUrl;
          }
        }
      }
    }

    return parsedOverride.toString();
  } catch {
    return selfCanonicalUrl;
  }
}

export function getCountryMapImageUrl(countryCode?: string | null): string | null {
  const clean = (countryCode || '').trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(clean)) return null;
  return `/api/global-markets/map/${clean}.svg`;
}

export function getHomepageCountryTargetHref(
  country: Pick<GlobalMarketCountrySummary, 'countrySlug' | 'reportCount' | 'primaryReportSlug'>
): string {
  const encodedCountry = encodeURIComponent(country.countrySlug);
  if (country.reportCount === 1 && country.primaryReportSlug) {
    return `/global-markets/${encodedCountry}/${encodeURIComponent(country.primaryReportSlug)}`;
  }
  return `/global-markets/${encodedCountry}`;
}

export function isValidHttpUrl(rawUrl?: string | null): boolean {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidHttpsUrl(rawUrl?: string | null): boolean {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isSafeRootRelativeImagePath(rawUrl?: string | null): boolean {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned.startsWith('/images/')) return false;
  if (cleaned.startsWith('//') || cleaned.length <= '/images/'.length) return false;
  if (/[\s\\<>'"]/.test(cleaned) || /[\u0000-\u001F\u007F]/.test(cleaned)) return false;

  const withoutQuery = cleaned.split(/[?#]/)[0];
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    return false;
  }
  if (/\\/.test(decoded) || /\/\.\.?(\/|$)/.test(decoded) || !decoded.startsWith('/images/')) {
    return false;
  }

  try {
    const parsed = new URL(cleaned, 'https://www.amaanestate.com');
    return (
      parsed.origin === 'https://www.amaanestate.com' &&
      parsed.pathname.startsWith('/images/') &&
      parsed.pathname.length > '/images/'.length
    );
  } catch {
    return false;
  }
}

export function isValidComparisonImageUrl(rawUrl?: string | null): boolean {
  return isValidHttpsUrl(rawUrl) || isSafeRootRelativeImagePath(rawUrl);
}

export function hasFixedComparisonOgDimensions(rawUrl?: string | null): boolean {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.pathname.includes('/storage/v1/object/public/editorial-media/og-images/comparisons/') ||
      (parsed.pathname.includes('/storage/v1/object/public/editorial-media/') &&
        /-1200x630\.jpe?g$/i.test(parsed.pathname))
    );
  } catch {
    return false;
  }
}

export function isValidComparisonSocialImageUrl(rawUrl?: string | null): boolean {
  if (!isValidComparisonImageUrl(rawUrl)) return false;
  if (isSafeRootRelativeImagePath(rawUrl)) return true;
  try {
    const parsed = new URL(String(rawUrl).trim());
    return !parsed.pathname.startsWith('/api/global-markets/comparisons/og-file/');
  } catch {
    return false;
  }
}

export interface CityMarketLabelBasis {
  saleBasis: 'asking' | 'sale';
  rentBasis: 'asking' | 'market';
  saleMedianLabel: string;
  saleBenchmarkLabel: string;
  saleAvgLabel: string;
  rentMedianLabel: string;
  rentAvgLabel: string;
  methodologyLabel: string;
  geographicScopeLabel: string | null;
}

export interface ComparisonMarketBasisInput {
  city_name?: string | null;
  country_name?: string | null;
  median_sale_price?: number | string | null;
  benchmark_sale_price?: number | string | null;
  avg_sale_price?: number | string | null;
  median_monthly_rent?: number | string | null;
  avg_monthly_rent?: number | string | null;
  homes_sold?: number | string | null;
  data_period?: string | null;
  data_source_name?: string | null;
  market_overview?: string | null;
  market_analysis?: string | null;
  investment_insights?: string | null;
}

export function resolveCityMarketBasis(
  city?: ComparisonMarketBasisInput | null
): CityMarketLabelBasis {
  const rawCombined = [
    city?.data_period || '',
    city?.data_source_name || '',
    city?.market_overview || '',
    city?.market_analysis || '',
    city?.investment_insights || '',
  ]
    .join('\n')
    .replace(/\r\n?/g, '\n');

  // Remove negation comparisons like "completed transaction values rather than advertised asking prices"
  const sanitized = rawCombined.replace(
    /\b(?:rather\s+than|instead\s+of)\s+[^.;\n]{0,80}/gi,
    ' '
  );

  const hasConfirmedSales =
    normalizeNullableNumber(city?.homes_sold) !== null &&
    (/\bcompleted\s+transaction\s+values?\b/i.test(sanitized) ||
      /\b(?:TRREB|GVR|Greater Vancouver REALTORS|Redfin)\b/i.test(sanitized));

  const isAskingSale =
    !hasConfirmedSales &&
    /\b(?:(?:median|average|avg\.?|listed)?\s*asking\s+(?:apartment\s+)?prices?|advertised\s+market\s+prices?|advertised\s+(?:sale\s+)?asking\s+prices?|listing-based\s+indicators?)\b/i.test(
      sanitized
    );

  const isAskingRent =
    /\b(?:(?:median|average|avg\.?|monthly)?\s*(?:monthly\s+)?asking\s+rents?|advertised\s+(?:monthly\s+)?(?:net\s+cold\s+)?rents?|newly\s+advertised\s+rental|not\s+confirmed\s+transaction\s+prices\s+or\s+contracted\s+rents)\b/i.test(
      sanitized
    );

  const hasBenchmark = normalizeNullableNumber(city?.benchmark_sale_price) !== null;
  const hasSaleVal =
    normalizeNullableNumber(city?.median_sale_price) !== null ||
    hasBenchmark ||
    normalizeNullableNumber(city?.avg_sale_price) !== null;
  const hasRentVal =
    normalizeNullableNumber(city?.median_monthly_rent) !== null ||
    normalizeNullableNumber(city?.avg_monthly_rent) !== null;

  let methodologyLabel = 'Verified Market Indicators';
  if (isAskingSale && isAskingRent) {
    methodologyLabel = 'Advertised Listing / Asking Indicators (Not Completed Transactions)';
  } else if (hasConfirmedSales && hasBenchmark && isAskingRent) {
    methodologyLabel = 'Completed Sales & HPI Benchmark + Advertised Asking Rent';
  } else if (hasConfirmedSales && !hasRentVal) {
    methodologyLabel = 'Completed Residential Transactions';
  } else if (/\bOffice for National Statistics\b|\bONS\b/i.test(city?.data_source_name || '')) {
    methodologyLabel = 'Official Contracted Private Rent Series (ONS)';
  } else if (/\bGREIX\b/i.test(city?.data_source_name || '')) {
    methodologyLabel = 'Advertised New-Lease Rent Index (Per-m² Growth)';
  } else if (/\bApartment List\b/i.test(city?.data_source_name || '')) {
    methodologyLabel = 'Citywide Median Rent Estimates';
  } else if (isAskingSale) {
    methodologyLabel = 'Advertised Listing / Asking Sale Indicators';
  } else if (isAskingRent && !hasSaleVal) {
    methodologyLabel = 'Advertised Asking Rent Indicators';
  } else if (!hasSaleVal && !hasRentVal) {
    methodologyLabel = 'Qualitative & Index Trend Indicators';
  }

  let geographicScopeLabel: string | null = null;
  if (/\bGreater Toronto Area\b|\bTRREB\b/i.test(rawCombined)) {
    geographicScopeLabel = /\bRentals\.ca\b/i.test(rawCombined)
      ? 'Sales: Greater Toronto Area (TRREB) · Rent: City of Toronto (Rentals.ca)'
      : 'Greater Toronto Area (TRREB)';
  } else if (/\bMetro Vancouver\b|\bGVR\b|\bGreater Vancouver REALTORS\b/i.test(rawCombined)) {
    geographicScopeLabel = /\bRentals\.ca\b/i.test(rawCombined)
      ? 'Sales: Metro Vancouver (GVR) · Rent: City of Vancouver (Rentals.ca)'
      : 'Metro Vancouver (GVR)';
  } else if (/\bBorough of Manhattan\b|\bManhattan\b/i.test(city?.city_name || '')) {
    geographicScopeLabel = 'Borough of Manhattan, New York City';
  } else if (/\bCity and County of San Francisco\b|\bSan Francisco\b/i.test(city?.city_name || '')) {
    geographicScopeLabel = 'City and County of San Francisco';
  } else if (/\bNational Capital Territory\b|\bnot be confused with wider Delhi NCR\b/i.test(rawCombined)) {
    geographicScopeLabel = 'New Delhi / NCT 2-BHK Listing Scope (Excludes Wider NCR)';
  } else if (/\bGreater London\b|\bOffice for National Statistics\b/i.test(rawCombined)) {
    geographicScopeLabel = 'London Region (ONS Private Rent Statistics)';
  } else if (/\bCity of Berlin\b|\bBerlin\b/i.test(city?.city_name || '') && /\bGREIX\b/i.test(rawCombined)) {
    geographicScopeLabel = 'City of Berlin (GREIX New-Lease Index)';
  }

  return {
    saleBasis: isAskingSale ? 'asking' : 'sale',
    rentBasis: isAskingRent ? 'asking' : 'market',
    saleMedianLabel: isAskingSale ? 'Median Asking Price' : 'Median Sale Price',
    saleBenchmarkLabel: 'Composite Benchmark Price',
    saleAvgLabel: isAskingSale ? 'Avg. Asking Price' : 'Avg. Sale Price',
    rentMedianLabel: isAskingRent ? 'Median Asking Rent' : 'Median Monthly Rent',
    rentAvgLabel: isAskingRent ? 'Avg. Asking Rent' : 'Avg. Monthly Rent',
    methodologyLabel,
    geographicScopeLabel,
  };
}

export function buildComparisonSocialImageAlt(params: {
  reporting_period?: string | null;
  city_a?: ComparisonMarketBasisInput | null;
  city_b?: ComparisonMarketBasisInput | null;
}): string {
  const cityA = (params.city_a?.city_name || '').trim() || 'City A';
  const countryA = (params.city_a?.country_name || '').trim();
  const cityB = (params.city_b?.city_name || '').trim() || 'City B';
  const countryB = (params.city_b?.country_name || '').trim();
  const period = (params.reporting_period || '').trim();

  const labelA = countryA ? `${cityA}, ${countryA}` : cityA;
  const labelB = countryB ? `${cityB}, ${countryB}` : cityB;
  const periodSegment = period ? ` (${period})` : '';

  const basisA = resolveCityMarketBasis(params.city_a);
  const basisB = resolveCityMarketBasis(params.city_b);
  const usesAskingPrices = basisA.saleBasis === 'asking' || basisB.saleBasis === 'asking';
  const usesAskingRents = basisA.rentBasis === 'asking' || basisB.rentBasis === 'asking';

  const pricePhrase = usesAskingPrices ? 'asking prices' : 'housing prices';
  const rentPhrase = usesAskingRents ? 'asking rents' : 'monthly rents';

  return `${labelA} vs ${labelB} property market comparison${periodSegment} showing ${pricePhrase}, ${rentPhrase}, and market trends — AMAAN ESTATE`;
}

export const DEFAULT_MARKET_OG_IMAGE_PATH = '/images/articles/sovereign-capital-logistics-corridors.jpg';
export const DEFAULT_MARKET_OG_IMAGE_ALT =
  'AmaanEstate — Global Real Estate Media, Research & Market Intelligence';

export function resolveMarketSocialImageMetadata(params: {
  report?: Pick<
    GlobalMarketReport,
    'social_image' | 'social_image_alt' | 'cover_image' | 'cover_image_alt' | 'title'
  > | null;
  fallbackTitle?: string;
}): {
  image?: string;
  imageAlt?: string;
  source: 'social_image' | 'cover_image' | 'default';
} {
  const report = params.report;
  const fallbackTitle = (params.fallbackTitle || report?.title || '').trim();
  const dedicatedSocialUrl = (report?.social_image || '').trim();
  const coverImageUrl = (report?.cover_image || '').trim();

  if (dedicatedSocialUrl && isValidComparisonSocialImageUrl(dedicatedSocialUrl)) {
    return {
      image: dedicatedSocialUrl,
      imageAlt:
        (report?.social_image_alt || '').trim() ||
        fallbackTitle ||
        DEFAULT_MARKET_OG_IMAGE_ALT,
      source: 'social_image',
    };
  }

  if (coverImageUrl) {
    return {
      image: coverImageUrl,
      imageAlt:
        (report?.cover_image_alt || '').trim() ||
        fallbackTitle ||
        DEFAULT_MARKET_OG_IMAGE_ALT,
      source: 'cover_image',
    };
  }

  return {
    image: undefined,
    imageAlt: undefined,
    source: 'default',
  };
}

export function normalizeNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function formatMarketCurrency(
  amount?: number | null,
  currency = 'USD',
  suffix = ''
): string | null {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return null;
  }
  const numeric = Number(amount);
  if (numeric < 0) return null;

  const safeCurrency = /^[A-Z]{3}$/.test((currency || '').trim().toUpperCase())
    ? currency.trim().toUpperCase()
    : 'USD';

  try {
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      maximumFractionDigits: 0,
    }).format(numeric);
    return suffix ? `${formatted}${suffix}` : formatted;
  } catch {
    const formatted = `${safeCurrency} ${numeric.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    return suffix ? `${formatted}${suffix}` : formatted;
  }
}

export function formatCompactMarketCurrency(
  amount?: number | null,
  currency = 'USD'
): string | null {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return null;
  }
  const numeric = Number(amount);
  if (numeric < 0) return null;

  if (numeric < 1000) {
    return formatMarketCurrency(numeric, currency);
  }

  const safeCurrency = /^[A-Z]{3}$/.test((currency || '').trim().toUpperCase())
    ? currency.trim().toUpperCase()
    : 'USD';

  try {
    const options: Intl.NumberFormatOptions =
      numeric >= 1_000_000
        ? {
            style: 'currency',
            currency: safeCurrency,
            notation: 'compact',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }
        : {
            style: 'currency',
            currency: safeCurrency,
            notation: 'compact',
            maximumFractionDigits: 0,
          };
    return new Intl.NumberFormat('en-US', options).format(numeric);
  } catch {
    if (numeric >= 1_000_000) {
      return `${safeCurrency} ${(numeric / 1_000_000).toFixed(2)}M`;
    }
    return `${safeCurrency} ${Math.round(numeric / 1000)}K`;
  }
}

export function formatMarketInteger(
  value?: number | null,
  unitSingular?: string,
  unitPlural?: string
): string | null {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return null;
  }
  const numeric = Math.round(Number(value));
  if (numeric < 0) return null;
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(numeric);
  if (!unitSingular) return formatted;
  const unit = numeric === 1 ? unitSingular : unitPlural || `${unitSingular}s`;
  return `${formatted} ${unit}`;
}

export function formatDaysOnMarket(days?: number | null): string | null {
  return formatMarketInteger(days, 'day', 'days');
}

export type ResolvedMarketTrendState = 'up' | 'down' | 'flat' | 'none';

export function resolveMarketTrendDirection(
  pct?: number | null,
  dir?: MarketTrendDirection | null
): ResolvedMarketTrendState {
  const hasPct = pct !== null && pct !== undefined && Number.isFinite(Number(pct));
  const num = hasPct ? Number(pct) : null;

  if (num !== null) {
    if (dir === 'down' || (dir !== 'up' && num < 0)) return 'down';
    if (dir === 'up' || (dir !== 'flat' && num > 0)) return 'up';
    if (dir === 'flat' || num === 0) return 'flat';
  }

  if (dir === 'up' || dir === 'down' || dir === 'flat') {
    return dir;
  }

  return 'none';
}

export function formatMarketTrend(
  pct?: number | null,
  dir?: MarketTrendDirection | null
): string | null {
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) {
    if (dir === 'flat') return 'Stable';
    return null;
  }
  const num = Number(pct);
  const absFormatted = Math.abs(num).toFixed(1);
  if (dir === 'down' || (dir !== 'up' && num < 0)) {
    return `-${absFormatted}%`;
  }
  if (dir === 'flat' || num === 0) {
    return '0.0%';
  }
  return `+${absFormatted}%`;
}

export function formatMarketDateLabel(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export interface MarketReadinessResult {
  isReadyToPublish: boolean;
  issues: string[];
  warnings: string[];
}

export function getMarketPublishReadiness(
  report: Partial<GlobalMarketReport>
): MarketReadinessResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  const countryName = (report.country_name || '').trim();
  const title = (report.title || '').trim();
  const cityName = (report.city_name || '').trim();
  const overview = (report.market_overview || '').trim();
  const analysis = (report.market_analysis || '').trim();
  const insights = (report.investment_insights || '').trim();
  const sourceName = (report.data_source_name || '').trim();
  const sourceUrl = (report.data_source_url || '').trim();
  const dataPeriod = (report.data_period || '').trim();
  const lastVerifiedRaw = (report.last_verified_at || '').trim();
  const hasValidVerifiedDate =
    Boolean(lastVerifiedRaw) && !Number.isNaN(Date.parse(lastVerifiedRaw));

  if (!countryName) {
    issues.push('Country name is required.');
  }
  if (!title) {
    issues.push('Market title is required.');
  }
  if (report.market_level === 'city' && !cityName) {
    issues.push('City name is required for city-level market reports.');
  }

  const combinedEditorialLen = overview.length + analysis.length + insights.length;
  const hasAnySubstantiveSection =
    overview.length >= 40 || analysis.length >= 40 || insights.length >= 40;

  if (!hasAnySubstantiveSection || combinedEditorialLen < 80) {
    issues.push(
      'Provide substantive market intelligence (at least 40 characters in one section and 80 characters total across Overview, Market Analysis, or Investment Insights) before publishing.'
    );
  }

  if (!sourceName) {
    issues.push('Data source name is required before publishing.');
  }

  if (!hasValidVerifiedDate) {
    issues.push('Last verified / updated date is required before publishing.');
  }

  if (sourceUrl && !isValidHttpUrl(sourceUrl)) {
    issues.push('Data source URL must be a valid http:// or https:// link.');
  }

  if (
    report.social_image &&
    report.social_image.trim() &&
    !isValidComparisonSocialImageUrl(report.social_image)
  ) {
    issues.push('Social Sharing Image URL must be a valid https:// URL or safe /images/... path.');
  }

  if (report.canonical_url && report.canonical_url.trim() && !isValidHttpUrl(report.canonical_url)) {
    issues.push('Canonical URL override must be a valid http:// or https:// URL.');
  } else if (report.canonical_url && report.canonical_url.trim()) {
    try {
      const parsedCanonical = new URL(report.canonical_url.trim());
      const host = parsedCanonical.hostname.replace(/^www\./, '').toLowerCase();
      const reportCountrySlug = slugifyMarketSegment(report.country_slug || countryName);
      const reportSlug = slugifyMarketSegment(report.slug);
      const expectedPath =
        reportCountrySlug && reportSlug
          ? `/global-markets/${reportCountrySlug}/${reportSlug}`
          : '';
      const actualPath = parsedCanonical.pathname.replace(/\/+$/, '');
      if (
        host === 'amaanestate.com' &&
        actualPath.startsWith('/global-markets') &&
        expectedPath &&
        actualPath !== expectedPath
      ) {
        warnings.push(
          `Canonical URL points to "${actualPath}", which differs from this report's live route "${expectedPath}". Leave Canonical URL blank to self-canonicalize.`
        );
      }
    } catch {
      // Handled by URL check above
    }
  }

  if (!dataPeriod) {
    warnings.push('Specify a reporting data period (e.g., Q3 2026 or 2026) for reader clarity.');
  }

  return {
    isReadyToPublish: issues.length === 0,
    issues,
    warnings,
  };
}

export function isMeaningfulMarketReport(report: Partial<GlobalMarketReport>): boolean {
  if (!report) return false;
  if (!(report.country_name || '').trim() || !(report.title || '').trim()) return false;
  if (report.market_level === 'city' && !(report.city_name || '').trim()) return false;
  if (!(report.data_source_name || '').trim()) return false;
  const lastVerifiedRaw = (report.last_verified_at || '').trim();
  if (!lastVerifiedRaw || Number.isNaN(Date.parse(lastVerifiedRaw))) return false;
  const overview = (report.market_overview || '').trim();
  const analysis = (report.market_analysis || '').trim();
  const insights = (report.investment_insights || '').trim();
  const hasSection = overview.length >= 40 || analysis.length >= 40 || insights.length >= 40;
  return hasSection && overview.length + analysis.length + insights.length >= 80;
}

function getReportTimestampMs(report: GlobalMarketReport): number {
  const candidate =
    report.last_verified_at || report.updated_at || report.published_at || report.created_at;
  if (!candidate) return 0;
  const ts = Date.parse(candidate);
  return Number.isNaN(ts) ? 0 : ts;
}

export function pickPrimaryCountryReport(reports: GlobalMarketReport[]): GlobalMarketReport {
  const sorted = [...reports].sort((a, b) => {
    // Prefer country-level featured report first, then country-level report, then newest verified date
    const aIsCountry = a.market_level === 'country' || !(a.city_name || '').trim() ? 1 : 0;
    const bIsCountry = b.market_level === 'country' || !(b.city_name || '').trim() ? 1 : 0;
    if (aIsCountry !== bIsCountry) return bIsCountry - aIsCountry;
    if (Boolean(a.is_featured) !== Boolean(b.is_featured)) {
      return a.is_featured ? -1 : 1;
    }
    return getReportTimestampMs(b) - getReportTimestampMs(a);
  });
  return sorted[0];
}

export function aggregateCountrySummaries(
  reports: GlobalMarketReport[]
): GlobalMarketCountrySummary[] {
  const eligible = reports.filter(
    (r) => r.status === 'published' && isMeaningfulMarketReport(r)
  );

  const grouped = new Map<string, GlobalMarketReport[]>();
  for (const report of eligible) {
    const slug = report.country_slug || deriveCountrySlug(report.country_name);
    if (!slug) continue;
    const list = grouped.get(slug) || [];
    list.push(report);
    grouped.set(slug, list);
  }

  const summaries: GlobalMarketCountrySummary[] = [];

  for (const [countrySlug, group] of grouped.entries()) {
    const primary = pickPrimaryCountryReport(group);
    const normalized = normalizeCountryInfo(primary.country_name);
    const countryName = normalized?.name || primary.country_name.trim();
    const countryCode = (primary.country_code || normalized?.code || '').trim().toUpperCase();
    const flag = countryCodeToFlag(countryCode);

    const citySet = new Set<string>();
    let latestMs = 0;
    let latestUpdatedAt: string | null = null;
    let latestDataPeriod: string | null = null;
    let anyFeatured = false;
    let coverImage: string | null = primary.cover_image || null;
    let coverImageAlt: string | null = primary.cover_image_alt || null;

    // Indicators: prefer primary report's non-null indicators, else fall back to most recent report in country with that indicator
    const sortedByDate = [...group].sort(
      (a, b) => getReportTimestampMs(b) - getReportTimestampMs(a)
    );

    for (const item of sortedByDate) {
      if (item.city_name && item.city_name.trim()) {
        citySet.add(item.city_name.trim());
      }
      if (item.is_featured) {
        anyFeatured = true;
      }
      if (!coverImage && item.cover_image) {
        coverImage = item.cover_image;
        coverImageAlt = item.cover_image_alt || null;
      }
      const ts = getReportTimestampMs(item);
      if (ts >= latestMs) {
        latestMs = ts;
        latestUpdatedAt =
          item.last_verified_at || item.updated_at || item.published_at || item.created_at;
        if (item.data_period && item.data_period.trim()) {
          latestDataPeriod = item.data_period.trim();
        }
      }
    }

    const pickMetricReport = (predicate: (r: GlobalMarketReport) => boolean) =>
      predicate(primary) ? primary : sortedByDate.find(predicate) || null;

    const saleMetricSource = pickMetricReport(
      (r) => normalizeNullableNumber(r.avg_sale_price) !== null
    );
    const rentMetricSource = pickMetricReport(
      (r) => normalizeNullableNumber(r.avg_monthly_rent) !== null
    );
    const priceTrendSource = pickMetricReport(
      (r) =>
        normalizeNullableNumber(r.property_price_trend_pct) !== null ||
        Boolean(r.property_price_trend_dir)
    );
    const rentalTrendSource = pickMetricReport(
      (r) =>
        normalizeNullableNumber(r.rental_price_trend_pct) !== null ||
        Boolean(r.rental_price_trend_dir)
    );

    summaries.push({
      countryName,
      countryCode,
      countrySlug,
      flag,
      reportCount: group.length,
      cityCount: citySet.size,
      cities: Array.from(citySet).sort((a, b) => a.localeCompare(b)),
      latestUpdatedAt,
      latestDataPeriod: latestDataPeriod || primary.data_period || null,
      coverImage,
      coverImageAlt,
      socialImage: primary.social_image ? primary.social_image.trim() : null,
      socialImageAlt: primary.social_image_alt ? primary.social_image_alt.trim() : null,
      primaryCoverImage: primary.cover_image ? primary.cover_image.trim() : null,
      primaryCoverImageAlt: primary.cover_image_alt ? primary.cover_image_alt.trim() : null,
      primaryReportSlug: primary.slug,
      primaryTitle: primary.title,
      primaryOverview: primary.market_overview || primary.market_analysis || primary.investment_insights,
      avgSalePrice: saleMetricSource ? normalizeNullableNumber(saleMetricSource.avg_sale_price) : null,
      avgMonthlyRent: rentMetricSource ? normalizeNullableNumber(rentMetricSource.avg_monthly_rent) : null,
      currency: (
        saleMetricSource?.currency ||
        rentMetricSource?.currency ||
        primary.currency ||
        'USD'
      ).toUpperCase(),
      propertyPriceTrendPct: priceTrendSource
        ? normalizeNullableNumber(priceTrendSource.property_price_trend_pct)
        : null,
      propertyPriceTrendDir: priceTrendSource?.property_price_trend_dir || null,
      rentalPriceTrendPct: rentalTrendSource
        ? normalizeNullableNumber(rentalTrendSource.rental_price_trend_pct)
        : null,
      rentalPriceTrendDir: rentalTrendSource?.rental_price_trend_dir || null,
      isFeatured: anyFeatured,
    });
  }

  return summaries.sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    if (b.reportCount !== a.reportCount) return b.reportCount - a.reportCount;
    return a.countryName.localeCompare(b.countryName);
  });
}

// ============================================================================
// Two-City Property Market Comparison Helpers
// ============================================================================

export function formatMarketGranularityLabel(granularity?: MarketDataPeriodType | null): string {
  if (granularity === 'month') return 'Monthly';
  if (granularity === 'year') return 'Annual';
  return 'Quarterly';
}

export function buildComparisonSlug(
  cityAName?: string | null,
  cityBName?: string | null,
  title?: string | null
): string {
  const slugA = slugifyMarketSegment(cityAName);
  const slugB = slugifyMarketSegment(cityBName);
  if (slugA && slugB) {
    return `${slugA}-vs-${slugB}-property-market`;
  }
  const titleSlug = slugifyMarketSegment(title);
  if (titleSlug && titleSlug !== 'comparisons') {
    return titleSlug;
  }
  return '';
}

export function resolveComparisonCanonicalUrl(
  comparison: Pick<GlobalMarketComparisonReport, 'slug' | 'canonical_url'>,
  origin = 'https://www.amaanestate.com'
): string {
  const cleanOrigin = (origin || 'https://www.amaanestate.com').trim().replace(/\/+$/, '');
  const cleanSlug = slugifyMarketSegment(comparison.slug);
  const selfCanonicalUrl = `${cleanOrigin}/global-markets/comparisons/${encodeURIComponent(cleanSlug)}`;

  const override = (comparison.canonical_url || '').trim();
  if (!override || !isValidHttpUrl(override)) {
    return selfCanonicalUrl;
  }

  try {
    const parsedOverride = new URL(override);
    const originHost = new URL(cleanOrigin).hostname.replace(/^www\./, '').toLowerCase();
    const overrideHost = parsedOverride.hostname.replace(/^www\./, '').toLowerCase();
    const isSameSite = overrideHost === 'amaanestate.com' || overrideHost === originHost;

    if (isSameSite) {
      const cleanPath = parsedOverride.pathname.replace(/\/+$/, '');
      if (cleanPath.startsWith('/global-markets')) {
        const expectedPath = `/global-markets/comparisons/${cleanSlug}`;
        if (cleanPath !== expectedPath) {
          return selfCanonicalUrl;
        }
      }
    }
    return parsedOverride.toString();
  } catch {
    return selfCanonicalUrl;
  }
}

export function resolveComparisonSocialImageMetadata(params: {
  comparison?: Pick<
    GlobalMarketComparisonReport,
    'title' | 'social_image' | 'social_image_alt' | 'city_a' | 'city_b'
  > | null;
}): {
  image?: string;
  imageAlt?: string;
  source: 'social_image' | 'city_a' | 'city_b' | 'default';
} {
  const comp = params.comparison;
  if (!comp) {
    return { image: undefined, imageAlt: undefined, source: 'default' };
  }

  const dedicated = (comp.social_image || '').trim();
  if (dedicated && isValidComparisonSocialImageUrl(dedicated)) {
    return {
      image: dedicated,
      imageAlt: (comp.social_image_alt || '').trim() || comp.title || DEFAULT_MARKET_OG_IMAGE_ALT,
      source: 'social_image',
    };
  }

  const cityAImg = (comp.city_a?.image_url || '').trim();
  if (cityAImg && isValidComparisonImageUrl(cityAImg)) {
    return {
      image: cityAImg,
      imageAlt:
        (comp.city_a?.image_alt || '').trim() ||
        `${comp.city_a?.city_name || 'City A'} residential market — ${comp.title}`,
      source: 'city_a',
    };
  }

  const cityBImg = (comp.city_b?.image_url || '').trim();
  if (cityBImg && isValidComparisonImageUrl(cityBImg)) {
    return {
      image: cityBImg,
      imageAlt:
        (comp.city_b?.image_alt || '').trim() ||
        `${comp.city_b?.city_name || 'City B'} residential market — ${comp.title}`,
      source: 'city_b',
    };
  }

  return { image: undefined, imageAlt: undefined, source: 'default' };
}

function validateComparisonCityPublish(
  city: Partial<GlobalMarketComparisonCity> | undefined,
  slotLabel: 'City A' | 'City B',
  issues: string[]
) {
  if (!city) {
    issues.push(`${slotLabel} details are required.`);
    return;
  }

  const cityName = (city.city_name || '').trim();
  const countryName = (city.country_name || '').trim();
  const imageUrl = (city.image_url || '').trim();
  const sourceName = (city.data_source_name || '').trim();
  const sourceUrl = (city.data_source_url || '').trim();
  const currency = (city.currency || '').trim();
  const overview = (city.market_overview || '').trim();
  const analysis = (city.market_analysis || '').trim();
  const insights = (city.investment_insights || '').trim();

  if (!cityName) {
    issues.push(`${slotLabel}: City Name is required.`);
  }
  if (!countryName) {
    issues.push(`${slotLabel}: Country Name is required.`);
  }
  if (!currency || !/^[A-Za-z]{3,8}$/.test(currency)) {
    issues.push(`${slotLabel}: Valid Currency ISO code is required (e.g., GBP, AED, USD).`);
  }
  if (imageUrl && !isValidComparisonImageUrl(imageUrl)) {
    issues.push(
      `${slotLabel}: City Image URL must be a valid public https:// URL or root-relative /images/... path.`
    );
  }
  if (!sourceName) {
    issues.push(`${slotLabel}: Data Source Name is required before publishing.`);
  }
  if (sourceUrl && !isValidHttpUrl(sourceUrl)) {
    issues.push(`${slotLabel}: Data Source URL must be a valid http:// or https:// link.`);
  }
  if (overview.length + analysis.length + insights.length < 40) {
    issues.push(
      `${slotLabel}: Provide substantive market overview, analysis, or investment insights (at least 40 characters combined) before publishing.`
    );
  }
}

export function getComparisonPublishReadiness(
  comparison: Partial<GlobalMarketComparisonReport>
): MarketReadinessResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  const title = (comparison.title || '').trim();
  const slug = slugifyMarketSegment(comparison.slug);
  const reportingPeriod = (comparison.reporting_period || '').trim();
  const lastVerifiedRaw = (comparison.last_verified_at || '').trim();
  const hasValidVerifiedDate =
    Boolean(lastVerifiedRaw) && !Number.isNaN(Date.parse(lastVerifiedRaw));

  if (!title) {
    issues.push('Comparison Title is required.');
  }
  if (!slug || slug === 'comparisons') {
    issues.push('A valid Comparison URL slug is required.');
  }
  if (!reportingPeriod) {
    issues.push('Reporting Period is required before publishing.');
  }
  if (!hasValidVerifiedDate) {
    issues.push('Last Verified Date is required before publishing.');
  }

  if (
    comparison.social_image &&
    comparison.social_image.trim() &&
    !isValidComparisonSocialImageUrl(comparison.social_image)
  ) {
    issues.push('Social Sharing Image URL must be a valid public https:// URL.');
  }

  if (
    comparison.canonical_url &&
    comparison.canonical_url.trim() &&
    !isValidHttpUrl(comparison.canonical_url)
  ) {
    issues.push('Canonical URL override must be a valid http:// or https:// URL.');
  }

  validateComparisonCityPublish(comparison.city_a, 'City A', issues);
  validateComparisonCityPublish(comparison.city_b, 'City B', issues);

  if (!(comparison.short_intro || '').trim()) {
    warnings.push('Add a short introduction to summarize the comparison thesis for readers.');
  }

  return {
    isReadyToPublish: issues.length === 0,
    issues,
    warnings,
  };
}

export function isMeaningfulComparison(
  comparison: Partial<GlobalMarketComparisonReport> | null | undefined
): boolean {
  if (!comparison) return false;
  if (!(comparison.title || '').trim() || !(comparison.slug || '').trim()) return false;
  if (!(comparison.reporting_period || '').trim()) return false;
  const lastVerifiedRaw = (comparison.last_verified_at || '').trim();
  if (!lastVerifiedRaw || Number.isNaN(Date.parse(lastVerifiedRaw))) return false;
  if (!comparison.city_a || !comparison.city_b) return false;
  if (
    !(comparison.city_a.city_name || '').trim() ||
    !(comparison.city_a.country_name || '').trim() ||
    !(comparison.city_b.city_name || '').trim() ||
    !(comparison.city_b.country_name || '').trim()
  ) {
    return false;
  }
  return true;
}

export interface CityMetricAvailability {
  hasMedianSalePrice: boolean;
  hasBenchmarkSalePrice: boolean;
  hasAvgSalePrice: boolean;
  hasSalePrice: boolean;
  hasSaleTrend: boolean;
  hasHomesSold: boolean;
  hasDaysOnMarket: boolean;
  hasAnySaleData: boolean;
  hasMedianMonthlyRent: boolean;
  hasAvgMonthlyRent: boolean;
  hasRentPrice: boolean;
  hasRentalTrend: boolean;
  hasAnyRentalData: boolean;
}

export interface ComparisonMetricScope {
  hasAnySaleData: boolean;
  hasAnyRentalData: boolean;
  hasAnyMedianSalePrice: boolean;
  hasAnyBenchmarkSalePrice: boolean;
  hasAnyAvgSalePrice: boolean;
  hasAnySaleTrend: boolean;
  hasAnyMedianMonthlyRent: boolean;
  hasAnyAvgMonthlyRent: boolean;
  hasAnyRentalTrend: boolean;
  hasAnyHomesSold: boolean;
  hasAnyDaysOnMarket: boolean;
  cityA: CityMetricAvailability;
  cityB: CityMetricAvailability;
}

export function getCityMetricAvailability(
  city?: Partial<GlobalMarketComparisonCity> | null
): CityMetricAvailability {
  const hasMedianSalePrice = normalizeNullableNumber(city?.median_sale_price) !== null;
  const hasBenchmarkSalePrice = normalizeNullableNumber(city?.benchmark_sale_price) !== null;
  const hasAvgSalePrice = normalizeNullableNumber(city?.avg_sale_price) !== null;
  const hasSalePrice = hasMedianSalePrice || hasBenchmarkSalePrice || hasAvgSalePrice;
  const hasSaleTrend =
    normalizeNullableNumber(city?.property_price_trend_pct) !== null ||
    Boolean(city?.property_price_trend_dir);
  const hasHomesSold = normalizeNullableNumber(city?.homes_sold) !== null;
  const hasDaysOnMarket = normalizeNullableNumber(city?.days_on_market) !== null;
  const hasAnySaleData = hasSalePrice || hasSaleTrend || hasHomesSold;

  const hasMedianMonthlyRent = normalizeNullableNumber(city?.median_monthly_rent) !== null;
  const hasAvgMonthlyRent = normalizeNullableNumber(city?.avg_monthly_rent) !== null;
  const hasRentPrice = hasMedianMonthlyRent || hasAvgMonthlyRent;
  const hasRentalTrend =
    normalizeNullableNumber(city?.rental_price_trend_pct) !== null ||
    Boolean(city?.rental_price_trend_dir);
  const hasAnyRentalData = hasRentPrice || hasRentalTrend;

  return {
    hasMedianSalePrice,
    hasBenchmarkSalePrice,
    hasAvgSalePrice,
    hasSalePrice,
    hasSaleTrend,
    hasHomesSold,
    hasDaysOnMarket,
    hasAnySaleData,
    hasMedianMonthlyRent,
    hasAvgMonthlyRent,
    hasRentPrice,
    hasRentalTrend,
    hasAnyRentalData,
  };
}

export function getComparisonMetricScope(
  comparison: Pick<GlobalMarketComparisonReport, 'city_a' | 'city_b'>
): ComparisonMetricScope {
  const cityA = getCityMetricAvailability(comparison.city_a);
  const cityB = getCityMetricAvailability(comparison.city_b);

  return {
    hasAnySaleData: cityA.hasAnySaleData || cityB.hasAnySaleData,
    hasAnyRentalData: cityA.hasAnyRentalData || cityB.hasAnyRentalData,
    hasAnyMedianSalePrice: cityA.hasMedianSalePrice || cityB.hasMedianSalePrice,
    hasAnyBenchmarkSalePrice: cityA.hasBenchmarkSalePrice || cityB.hasBenchmarkSalePrice,
    hasAnyAvgSalePrice: cityA.hasAvgSalePrice || cityB.hasAvgSalePrice,
    hasAnySaleTrend: cityA.hasSaleTrend || cityB.hasSaleTrend,
    hasAnyMedianMonthlyRent: cityA.hasMedianMonthlyRent || cityB.hasMedianMonthlyRent,
    hasAnyAvgMonthlyRent: cityA.hasAvgMonthlyRent || cityB.hasAvgMonthlyRent,
    hasAnyRentalTrend: cityA.hasRentalTrend || cityB.hasRentalTrend,
    hasAnyHomesSold: cityA.hasHomesSold || cityB.hasHomesSold,
    hasAnyDaysOnMarket: cityA.hasDaysOnMarket || cityB.hasDaysOnMarket,
    cityA,
    cityB,
  };
}

export interface ComparisonTableMetricLabels {
  saleMedianLabel: string;
  saleBenchmarkLabel: string;
  saleAvgLabel: string;
  rentMedianLabel: string;
  rentAvgLabel: string;
}

export function resolveComparisonTableMetricLabels(
  cityA: ComparisonMarketBasisInput | null | undefined,
  cityB: ComparisonMarketBasisInput | null | undefined,
  scope: ComparisonMetricScope
): ComparisonTableMetricLabels {
  const basisA = resolveCityMarketBasis(cityA);
  const basisB = resolveCityMarketBasis(cityB);

  const pickLabel = (
    hasA: boolean,
    hasB: boolean,
    valA: 'asking' | 'sale' | 'market',
    valB: 'asking' | 'sale' | 'market',
    askingLabel: string,
    mixedLabel: string,
    standardLabel: string
  ) => {
    const activeBases: Array<'asking' | 'sale' | 'market'> = [];
    if (hasA) activeBases.push(valA);
    if (hasB) activeBases.push(valB);
    if (activeBases.length === 0) {
      activeBases.push(valA, valB);
    }
    const allAsking = activeBases.every((b) => b === 'asking');
    const anyAsking = activeBases.some((b) => b === 'asking');
    if (allAsking) return askingLabel;
    if (anyAsking) return mixedLabel;
    return standardLabel;
  };

  return {
    saleMedianLabel: pickLabel(
      scope.cityA.hasMedianSalePrice,
      scope.cityB.hasMedianSalePrice,
      basisA.saleBasis,
      basisB.saleBasis,
      'Median Asking Price',
      'Median Asking / Sale Price',
      'Median Sale Price'
    ),
    saleBenchmarkLabel: 'Composite Benchmark Price',
    saleAvgLabel: pickLabel(
      scope.cityA.hasAvgSalePrice,
      scope.cityB.hasAvgSalePrice,
      basisA.saleBasis,
      basisB.saleBasis,
      'Average Asking Price',
      'Average Asking / Sale Price',
      'Average Property Sale Price'
    ),
    rentMedianLabel: pickLabel(
      scope.cityA.hasMedianMonthlyRent,
      scope.cityB.hasMedianMonthlyRent,
      basisA.rentBasis,
      basisB.rentBasis,
      'Median Asking Rent',
      'Median Asking / Monthly Rent',
      'Median Monthly Rent'
    ),
    rentAvgLabel: pickLabel(
      scope.cityA.hasAvgMonthlyRent,
      scope.cityB.hasAvgMonthlyRent,
      basisA.rentBasis,
      basisB.rentBasis,
      'Average Asking Rent',
      'Average Asking / Monthly Rent',
      'Average Monthly Rent'
    ),
  };
}
