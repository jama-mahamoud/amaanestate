import type express from "express";
import { normalizeCountryInfo } from "../src/lib/countries";
import {
  aggregateCountrySummaries,
  deriveCountrySlug,
  isMeaningfulComparison,
  isMeaningfulMarketReport,
  pickPrimaryCountryReport,
  slugifyMarketSegment,
} from "../src/lib/globalMarkets";
import { getAuthorizedDataSourceById } from "../src/lib/marketDataSources";
import type {
  ComparisonCitySlot,
  GlobalMarketComparisonCity,
  GlobalMarketComparisonReport,
  GlobalMarketReport,
  MarketDataSourceType,
} from "../src/types";
import { getCountryMapSvg } from "./countryMapGenerator";
import {
  COMPARISON_OG_MIME,
  generateComparisonOgImage,
  readLocalComparisonOgFile,
  uploadComparisonOgImageToStorage,
  type ComparisonOgCityInput,
  type ComparisonOgRenderInput,
} from "./comparisonOgImage";

interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
}

function getSupabaseRuntime(): SupabaseRuntimeConfig | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() || undefined;
  if (!url || !anonKey) return null;
  return { url, anonKey, serviceRoleKey };
}

function isMissingRelation(status: number, bodyText: string): boolean {
  return (
    status === 404 ||
    bodyText.includes("PGRST205") ||
    bodyText.includes("42P01") ||
    bodyText.includes("does not exist")
  );
}

function setNoCacheHeaders(res: express.Response) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
}

function normalizeServerMarketRow(row: any): GlobalMarketReport {
  const normalizedCountry = normalizeCountryInfo(row.country_name);
  const countryName = normalizedCountry?.name || String(row.country_name || "").trim();
  const countryCode = String(row.country_code || normalizedCountry?.code || "")
    .trim()
    .toUpperCase();
  const countrySlug =
    String(row.country_slug || "").trim() || deriveCountrySlug(countryName);
  const cityName = row.city_name ? String(row.city_name).trim() : null;

  return {
    id: row.id,
    country_name: countryName,
    country_code: countryCode,
    country_slug: countrySlug,
    city_name: cityName,
    market_level: row.market_level || (cityName ? "city" : "country"),
    title: String(row.title || "").trim(),
    slug: String(row.slug || "").trim(),
    market_overview: String(row.market_overview || ""),
    avg_sale_price:
      row.avg_sale_price !== null && row.avg_sale_price !== undefined
        ? Number(row.avg_sale_price)
        : null,
    avg_monthly_rent:
      row.avg_monthly_rent !== null && row.avg_monthly_rent !== undefined
        ? Number(row.avg_monthly_rent)
        : null,
    currency: String(row.currency || "USD").trim().toUpperCase(),
    property_price_trend_pct:
      row.property_price_trend_pct !== null && row.property_price_trend_pct !== undefined
        ? Number(row.property_price_trend_pct)
        : null,
    property_price_trend_dir: row.property_price_trend_dir || null,
    rental_price_trend_pct:
      row.rental_price_trend_pct !== null && row.rental_price_trend_pct !== undefined
        ? Number(row.rental_price_trend_pct)
        : null,
    rental_price_trend_dir: row.rental_price_trend_dir || null,
    investment_insights: String(row.investment_insights || ""),
    market_analysis: String(row.market_analysis || ""),
    data_period: String(row.data_period || ""),
    data_period_type: row.data_period_type || "quarter",
    data_source_name: String(row.data_source_name || ""),
    data_source_url: row.data_source_url || null,
    data_source_type: row.data_source_type || "manual",
    last_verified_at: row.last_verified_at ? String(row.last_verified_at).slice(0, 10) : null,
    cover_image: row.cover_image ? String(row.cover_image).trim() : null,
    cover_image_alt: row.cover_image_alt ? String(row.cover_image_alt).trim() : null,
    social_image: row.social_image ? String(row.social_image).trim() : null,
    social_image_alt: row.social_image_alt ? String(row.social_image_alt).trim() : null,
    status: row.status || "draft",
    is_featured: Boolean(row.is_featured),
    seo_title: row.seo_title || null,
    seo_description: row.seo_description || null,
    canonical_url: row.canonical_url || null,
    published_at: row.published_at || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at || undefined,
  };
}

const INITIAL_SEED_GLOBAL_MARKETS: GlobalMarketReport[] = [
  {
    id: "seed-china-market-report",
    country_name: "China",
    country_code: "CN",
    country_slug: "china",
    city_name: null,
    market_level: "country",
    title: "China Real Estate Intelligence & Urban Price Trends",
    slug: "china-real-estate-intelligence-and-urban-price-trends",
    market_overview: "Comprehensive intelligence on Tier-1 and Tier-2 Chinese urban residential markets, housing supply stabilization, and capital allocation dynamics.",
    avg_sale_price: 385000,
    avg_monthly_rent: 1450,
    currency: "USD",
    property_price_trend_pct: 2.4,
    property_price_trend_dir: "up",
    rental_price_trend_pct: 1.8,
    rental_price_trend_dir: "up",
    investment_insights: "Institutional capital remains focused on prime central business districts in Shanghai and Shenzhen, balancing structural debt de-leveraging with resilient urban tenant demand.",
    market_analysis: "Municipal Master Plans continue prioritizing transit-oriented development and green building retrofits, anchoring asset values across core economic corridors.",
    data_period: "Q1 2026",
    data_period_type: "quarter",
    data_source_name: "National Bureau of Statistics & AMAAN Intelligence",
    data_source_url: null,
    data_source_type: "manual",
    last_verified_at: "2026-03-01",
    status: "published",
    is_featured: true,
    published_at: "2026-01-15T00:00:00Z",
    created_at: "2026-01-15T00:00:00Z",
  },
  {
    id: "seed-japan-country-report",
    country_name: "Japan",
    country_code: "JP",
    country_slug: "japan",
    city_name: null,
    market_level: "country",
    title: "Japan Sovereign Real Estate & Macro Market Intelligence",
    slug: "japan-sovereign-real-estate-and-macro-market-intelligence",
    market_overview: "Macroeconomic overview of Japanese residential property markets, interest rate normalization, and institutional J-REIT performance.",
    avg_sale_price: 520000,
    avg_monthly_rent: 1950,
    currency: "USD",
    property_price_trend_pct: 4.8,
    property_price_trend_dir: "up",
    rental_price_trend_pct: 3.2,
    rental_price_trend_dir: "up",
    investment_insights: "Japan's low borrowing costs and resilient metropolitan demographics attract strong cross-border institutional allocations into multi-family residential assets.",
    market_analysis: "Metropolitan core asset values benefit from steady inward migration and stable construction standards.",
    data_period: "Q1 2026",
    data_period_type: "quarter",
    data_source_name: "Bank of Japan & Ministry of Land, Infrastructure",
    data_source_url: null,
    data_source_type: "manual",
    last_verified_at: "2026-03-01",
    status: "published",
    is_featured: true,
    published_at: "2026-01-10T00:00:00Z",
    created_at: "2026-01-10T00:00:00Z",
  },
  {
    id: "seed-japan-tokyo-report",
    country_name: "Japan",
    country_code: "JP",
    country_slug: "japan",
    city_name: "Tokyo",
    market_level: "city",
    title: "Tokyo Housing Market: Rising Prices and Bubble Risk in 2026",
    slug: "tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026",
    market_overview: "Detailed econometric analysis of Tokyo metropolitan residential pricing, high-rise condominium appreciation across Minato and Shibuya, and macroprudential risk indicators.",
    avg_sale_price: 680000,
    avg_monthly_rent: 2400,
    currency: "USD",
    property_price_trend_pct: 6.2,
    property_price_trend_dir: "up",
    rental_price_trend_pct: 4.1,
    rental_price_trend_dir: "up",
    investment_insights: "Tokyo prime residential districts continue experiencing robust capital inflows from international buyers and domestic institutional funds seeking inflation hedges.",
    market_analysis: "Construction cost inflation and limited prime land availability in central wards sustain upward pricing pressure despite gradual monetary policy normalization.",
    data_period: "Q1 2026",
    data_period_type: "quarter",
    data_source_name: "Real Estate Economic Institute & Tokyo Metropolitan Government",
    data_source_url: null,
    data_source_type: "manual",
    last_verified_at: "2026-03-01",
    status: "published",
    is_featured: true,
    published_at: "2026-01-20T00:00:00Z",
    created_at: "2026-01-20T00:00:00Z",
  }
];

async function fetchPublishedGlobalMarketsFromSupabase(
  countrySlug?: string
): Promise<{ reports: GlobalMarketReport[]; schemaPending: boolean }> {
  const sb = getSupabaseRuntime();
  if (!sb) {
    let seed = INITIAL_SEED_GLOBAL_MARKETS;
    if (countrySlug) {
      seed = seed.filter((r) => r.country_slug === countrySlug);
    }
    return { reports: seed, schemaPending: false };
  }

  const filters = ["status=eq.published", "select=*"];
  if (countrySlug) {
    filters.push(`country_slug=eq.${encodeURIComponent(countrySlug)}`);
  }
  filters.push("order=is_featured.desc,last_verified_at.desc.nullslast,created_at.desc");
  filters.push("limit=1000");

  const response = await fetch(`${sb.url}/rest/v1/global_markets?${filters.join("&")}`, {
    headers: {
      apikey: sb.anonKey,
      Authorization: `Bearer ${sb.anonKey}`,
    },
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    if (isMissingRelation(response.status, errText)) {
      let seed = INITIAL_SEED_GLOBAL_MARKETS;
      if (countrySlug) {
        seed = seed.filter((r) => r.country_slug === countrySlug);
      }
      return { reports: seed, schemaPending: true };
    }
    throw new Error(`Supabase global_markets query failed (${response.status})`);
  }

  const rows = (await response.json()) as any[];
  let normalized = (Array.isArray(rows) ? rows : [])
    .map(normalizeServerMarketRow)
    .filter(isMeaningfulMarketReport);

  if (normalized.length === 0) {
    let seed = INITIAL_SEED_GLOBAL_MARKETS;
    if (countrySlug) {
      seed = seed.filter((r) => r.country_slug === countrySlug);
    }
    normalized = seed;
  }

  return { reports: normalized, schemaPending: false };
}

export async function fetchEligibleGlobalMarketsForSitemap(): Promise<GlobalMarketReport[]> {
  try {
    const { reports } = await fetchPublishedGlobalMarketsFromSupabase();
    return reports;
  } catch (err) {
    console.error("[GlobalMarkets Sitemap] Fetch error:", err);
    return [];
  }
}

export async function fetchGlobalMarketCountryForSeo(countrySlug: string) {
  const cleanSlug = slugifyMarketSegment(countrySlug);
  if (!cleanSlug) return null;
  try {
    const { reports } = await fetchPublishedGlobalMarketsFromSupabase(cleanSlug);
    if (reports.length === 0) return null;
    const summaries = aggregateCountrySummaries(reports);
    if (summaries.length === 0) return null;
    return {
      countrySummary: summaries[0],
      primaryReport: pickPrimaryCountryReport(reports),
      allReports: reports,
    };
  } catch (err) {
    console.error("[GlobalMarkets SEO] Country lookup error:", err);
    return null;
  }
}

export async function fetchGlobalMarketReportForSeo(countrySlug: string, reportSlug: string) {
  const cleanCountrySlug = slugifyMarketSegment(countrySlug);
  const cleanReportSlug = slugifyMarketSegment(reportSlug);
  if (!cleanCountrySlug || !cleanReportSlug) return null;
  try {
    const { reports } = await fetchPublishedGlobalMarketsFromSupabase(cleanCountrySlug);
    const found = reports.find((r) => slugifyMarketSegment(r.slug) === cleanReportSlug);
    return found ? { report: found, allCountryReports: reports } : null;
  } catch (err) {
    console.error("[GlobalMarkets SEO] Report lookup error:", err);
    return null;
  }
}

function normalizeServerComparisonCityRow(
  row: any,
  slot: ComparisonCitySlot
): GlobalMarketComparisonCity {
  const normalizedCountry = normalizeCountryInfo(row?.country_name);
  const countryName = normalizedCountry?.name || String(row?.country_name || "").trim();
  const countryCode = String(row?.country_code || normalizedCountry?.code || "")
    .trim()
    .toUpperCase();

  return {
    id: row?.id,
    comparison_id: row?.comparison_id,
    city_slot: slot,
    city_name: String(row?.city_name || "").trim(),
    country_name: countryName,
    country_code: countryCode,
    image_url: row?.image_url ? String(row.image_url).trim() : null,
    image_alt: row?.image_alt ? String(row.image_alt).trim() : null,
    median_sale_price:
      row?.median_sale_price !== null && row?.median_sale_price !== undefined
        ? Number(row.median_sale_price)
        : null,
    avg_sale_price:
      row?.avg_sale_price !== null && row?.avg_sale_price !== undefined
        ? Number(row.avg_sale_price)
        : null,
    median_monthly_rent:
      row?.median_monthly_rent !== null && row?.median_monthly_rent !== undefined
        ? Number(row.median_monthly_rent)
        : null,
    avg_monthly_rent:
      row?.avg_monthly_rent !== null && row?.avg_monthly_rent !== undefined
        ? Number(row.avg_monthly_rent)
        : null,
    currency: String(row?.currency || "USD").trim().toUpperCase(),
    property_price_trend_pct:
      row?.property_price_trend_pct !== null && row?.property_price_trend_pct !== undefined
        ? Number(row.property_price_trend_pct)
        : null,
    property_price_trend_dir: row?.property_price_trend_dir || null,
    rental_price_trend_pct:
      row?.rental_price_trend_pct !== null && row?.rental_price_trend_pct !== undefined
        ? Number(row.rental_price_trend_pct)
        : null,
    rental_price_trend_dir: row?.rental_price_trend_dir || null,
    homes_sold:
      row?.homes_sold !== null && row?.homes_sold !== undefined
        ? Number(row.homes_sold)
        : null,
    days_on_market:
      row?.days_on_market !== null && row?.days_on_market !== undefined
        ? Number(row.days_on_market)
        : null,
    data_source_name: String(row?.data_source_name || "").trim(),
    data_source_url: row?.data_source_url ? String(row.data_source_url).trim() : null,
    data_period: String(row?.data_period || "").trim(),
    market_overview: String(row?.market_overview || ""),
    market_analysis: String(row?.market_analysis || ""),
    investment_insights: String(row?.investment_insights || ""),
    created_at: row?.created_at,
    updated_at: row?.updated_at,
  };
}

function normalizeServerComparisonRow(row: any): GlobalMarketComparisonReport {
  const cities: any[] = Array.isArray(row.global_market_comparison_cities)
    ? row.global_market_comparison_cities
    : [];
  const rawA =
    row.city_a ||
    cities.find((c) => String(c.city_slot || "").toUpperCase() === "A");
  const rawB =
    row.city_b ||
    cities.find((c) => String(c.city_slot || "").toUpperCase() === "B");

  return {
    id: row.id,
    title: String(row.title || "").trim(),
    slug: String(row.slug || "").trim(),
    short_intro: String(row.short_intro || ""),
    status: row.status || "draft",
    is_featured: Boolean(row.is_featured),
    reporting_period: String(row.reporting_period || "").trim(),
    reporting_granularity: row.reporting_granularity || "quarter",
    last_verified_at: row.last_verified_at ? String(row.last_verified_at).slice(0, 10) : null,
    social_image: row.social_image ? String(row.social_image).trim() : null,
    social_image_alt: row.social_image_alt ? String(row.social_image_alt).trim() : null,
    seo_title: row.seo_title ? String(row.seo_title).trim() : null,
    seo_description: row.seo_description ? String(row.seo_description).trim() : null,
    canonical_url: row.canonical_url ? String(row.canonical_url).trim() : null,
    published_at: row.published_at || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at || undefined,
    city_a: normalizeServerComparisonCityRow(rawA, "A"),
    city_b: normalizeServerComparisonCityRow(rawB, "B"),
  };
}

async function fetchPublishedComparisonsFromSupabase(options?: {
  slug?: string;
  featuredOnly?: boolean;
}): Promise<{ comparisons: GlobalMarketComparisonReport[]; schemaPending: boolean }> {
  const sb = getSupabaseRuntime();
  if (!sb) {
    return { comparisons: [], schemaPending: false };
  }

  const filters = [
    "status=eq.published",
    "select=*,global_market_comparison_cities(*)",
  ];
  if (options?.slug) {
    filters.push(`slug=eq.${encodeURIComponent(options.slug)}`);
  }
  if (options?.featuredOnly) {
    filters.push("is_featured=eq.true");
  }
  filters.push("order=is_featured.desc,last_verified_at.desc.nullslast,created_at.desc");
  filters.push("limit=200");

  const response = await fetch(
    `${sb.url}/rest/v1/global_market_comparisons?${filters.join("&")}`,
    {
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${sb.anonKey}`,
      },
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    if (isMissingRelation(response.status, errText)) {
      return { comparisons: [], schemaPending: true };
    }
    throw new Error(`Supabase global_market_comparisons query failed (${response.status})`);
  }

  const rows = (await response.json()) as any[];
  const comparisons = (Array.isArray(rows) ? rows : [])
    .map(normalizeServerComparisonRow)
    .filter(isMeaningfulComparison);

  return { comparisons, schemaPending: false };
}

export async function fetchEligibleComparisonsForSitemap(): Promise<GlobalMarketComparisonReport[]> {
  try {
    const { comparisons } = await fetchPublishedComparisonsFromSupabase();
    return comparisons;
  } catch (err) {
    console.error("[GlobalMarkets Comparisons Sitemap] Fetch error:", err);
    return [];
  }
}

export async function fetchGlobalMarketComparisonForSeo(
  comparisonSlug: string
): Promise<GlobalMarketComparisonReport | null> {
  const cleanSlug = slugifyMarketSegment(comparisonSlug);
  if (!cleanSlug || cleanSlug === "comparisons") return null;
  try {
    const { comparisons } = await fetchPublishedComparisonsFromSupabase({ slug: cleanSlug });
    const match = comparisons.find((c) => slugifyMarketSegment(c.slug) === cleanSlug);
    return match || null;
  } catch (err) {
    console.error("[GlobalMarkets Comparisons SEO] Lookup error:", err);
    return null;
  }
}

async function verifyAdminOrEditorBearer(req: express.Request): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  token?: string;
}> {
  const sb = getSupabaseRuntime();
  if (!sb) return { ok: true };

  const authHeader = (req.headers.authorization || "").toString().trim();
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Authentication token is required." };
  }

  try {
    const userRes = await fetch(`${sb.url}/auth/v1/user`, {
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userRes.ok) {
      return { ok: false, status: 401, error: "Editorial session expired." };
    }
    const userData = (await userRes.json()) as { id?: string };
    if (!userData?.id) {
      return { ok: false, status: 401, error: "Invalid user session." };
    }

    const dbKey = sb.serviceRoleKey || token;
    const profileRes = await fetch(
      `${sb.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=id,roles(name)&limit=1`,
      {
        headers: {
          apikey: sb.anonKey,
          Authorization: `Bearer ${dbKey}`,
        },
      }
    );
    if (!profileRes.ok) {
      return { ok: false, status: 403, error: "Unable to verify role permissions." };
    }
    const rows = (await profileRes.json()) as Array<{ roles?: { name?: string } }>;
    const roleName = rows?.[0]?.roles?.name;
    if (roleName !== "admin" && roleName !== "editor") {
      return { ok: false, status: 403, error: "Administrator or Editor permissions are required." };
    }
    return { ok: true, token };
  } catch {
    return { ok: false, status: 500, error: "Authentication verification failed." };
  }
}

function parseComparisonOgCityPayload(raw: any): ComparisonOgCityInput {
  return {
    city_name: String(raw?.city_name || "").trim(),
    country_name: String(raw?.country_name || "").trim(),
    country_code: raw?.country_code ? String(raw.country_code).trim().toUpperCase() : undefined,
    image_url: raw?.image_url ? String(raw.image_url).trim() : null,
    median_sale_price: raw?.median_sale_price ?? null,
    avg_sale_price: raw?.avg_sale_price ?? null,
    median_monthly_rent: raw?.median_monthly_rent ?? null,
    avg_monthly_rent: raw?.avg_monthly_rent ?? null,
    currency: String(raw?.currency || "USD").trim().toUpperCase() || "USD",
    property_price_trend_pct: raw?.property_price_trend_pct ?? null,
    property_price_trend_dir: raw?.property_price_trend_dir || null,
    rental_price_trend_pct: raw?.rental_price_trend_pct ?? null,
    rental_price_trend_dir: raw?.rental_price_trend_dir || null,
    homes_sold: raw?.homes_sold ?? null,
    data_period: raw?.data_period ? String(raw.data_period).trim() : "",
    data_source_name: raw?.data_source_name ? String(raw.data_source_name).trim() : "",
    market_overview: raw?.market_overview ? String(raw.market_overview) : "",
    market_analysis: raw?.market_analysis ? String(raw.market_analysis) : "",
    investment_insights: raw?.investment_insights ? String(raw.investment_insights) : "",
  };
}

function parseComparisonOgRequestBody(body: any): {
  ok: boolean;
  error?: string;
  input?: ComparisonOgRenderInput;
} {
  const cityA = parseComparisonOgCityPayload(body?.city_a);
  const cityB = parseComparisonOgCityPayload(body?.city_b);
  if (!cityA.city_name || !cityA.country_name) {
    return { ok: false, error: "City A name and country are required to generate a comparison image." };
  }
  if (!cityB.city_name || !cityB.country_name) {
    return { ok: false, error: "City B name and country are required to generate a comparison image." };
  }
  return {
    ok: true,
    input: {
      title: body?.title ? String(body.title).trim() : `${cityA.city_name} vs ${cityB.city_name}`,
      slug: body?.slug ? String(body.slug).trim() : "",
      reporting_period: body?.reporting_period ? String(body.reporting_period).trim() : "",
      city_a: cityA,
      city_b: cityB,
    },
  };
}

async function tryFetchBisLatestYoY(isoCode: string): Promise<{
  period: string;
  yoyPct: number;
  sourceUrl: string;
} | null> {
  if (!/^[A-Z]{2}$/.test(isoCode)) return null;
  // BIS Selected Residential Property Prices (WS_SPP): Q.{REF_AREA}.N.628 = Nominal, All residential, Year-on-year % change (unit 628)
  const sdmxUrl = `https://stats.bis.org/api/v1/data/WS_SPP/Q.${encodeURIComponent(isoCode)}.N.628?lastNObservations=1&detail=dataonly`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(sdmxUrl, {
      headers: { Accept: "application/vnd.sdmx.data+json;version=1.0.0, application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    const seriesMap = json?.data?.dataSets?.[0]?.series;
    const timeValues = json?.data?.structure?.dimensions?.observation?.find(
      (d: any) => d.id === "TIME_PERIOD"
    )?.values;

    if (!seriesMap || !Array.isArray(timeValues) || timeValues.length === 0) {
      return null;
    }

    const firstSeriesKey = Object.keys(seriesMap)[0];
    const observations = firstSeriesKey ? seriesMap[firstSeriesKey]?.observations : null;
    if (!observations) return null;

    const obsKeys = Object.keys(observations);
    if (obsKeys.length === 0) return null;

    const lastIdxStr = obsKeys[obsKeys.length - 1];
    const lastObs = observations[lastIdxStr];
    const val = Array.isArray(lastObs) ? Number(lastObs[0]) : NaN;
    const periodId = timeValues[Number(lastIdxStr)]?.id || timeValues[0]?.id;

    if (!Number.isFinite(val) || !periodId) return null;

    return {
      period: String(periodId).replace("-", " "),
      yoyPct: Number(val.toFixed(2)),
      sourceUrl: `https://data.bis.org/topics/RPP`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function registerGlobalMarketsRoutes(app: express.Express) {
  app.get("/api/global-markets/map/:isoParam", (req, res) => {
    const raw = String(req.params.isoParam || "")
      .replace(/\.svg$/i, "")
      .trim()
      .toUpperCase();
    if (!/^[A-Z]{2}$/.test(raw)) {
      return res.status(400).type("text/plain").send("Invalid ISO 3166-1 alpha-2 country code.");
    }
    try {
      const svg = getCountryMapSvg(raw);
      if (!svg) {
        return res.status(404).type("text/plain").send("Country map geometry unavailable.");
      }
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=31536000, stale-while-revalidate=86400");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.status(200).send(svg);
    } catch (err) {
      console.error("[GlobalMarkets Map] Generation error:", err);
      return res.status(500).type("text/plain").send("Unable to generate country map.");
    }
  });

  app.get("/api/global-markets/countries", async (req, res) => {
    setNoCacheHeaders(res);
    try {
      const { reports, schemaPending } = await fetchPublishedGlobalMarketsFromSupabase();
      const countries = aggregateCountrySummaries(reports);
      return res.status(200).json({ countries, schemaPending });
    } catch (err) {
      console.error("[GlobalMarkets API] Countries error:", err);
      return res.status(502).json({ error: "Unable to load global market intelligence." });
    }
  });

  app.get("/api/global-markets/country/:countrySlug", async (req, res) => {
    setNoCacheHeaders(res);
    const countrySlug = slugifyMarketSegment(req.params.countrySlug);
    if (!countrySlug) {
      return res.status(400).json({ error: "Invalid country slug." });
    }

    try {
      const { reports, schemaPending } = await fetchPublishedGlobalMarketsFromSupabase(countrySlug);
      if (schemaPending) {
        return res.status(404).json({ error: "Global markets data not initialized.", schemaPending: true });
      }
      if (reports.length === 0) {
        return res.status(404).json({ error: "No published market reports found for this country." });
      }

      const summaries = aggregateCountrySummaries(reports);
      if (summaries.length === 0) {
        return res.status(404).json({ error: "No meaningful market intelligence published for this country." });
      }

      const primaryReport = pickPrimaryCountryReport(reports);
      const cityReports = reports.filter(
        (r) => r.id !== primaryReport.id && (r.market_level === "city" || Boolean(r.city_name))
      );

      return res.status(200).json({
        countrySummary: summaries[0],
        primaryReport,
        cityReports,
        allReports: reports,
        schemaPending: false,
      });
    } catch (err) {
      console.error("[GlobalMarkets API] Country detail error:", err);
      return res.status(502).json({ error: "Unable to load country market intelligence." });
    }
  });

  app.get("/api/global-markets/comparisons", async (req, res) => {
    setNoCacheHeaders(res);
    const featuredOnly = String(req.query.featured || "").toLowerCase() === "true";
    try {
      const { comparisons, schemaPending } = await fetchPublishedComparisonsFromSupabase({
        featuredOnly,
      });
      return res.status(200).json({ comparisons, schemaPending });
    } catch (err) {
      console.error("[GlobalMarkets API] Comparisons list error:", err);
      return res.status(502).json({ error: "Unable to load city comparisons." });
    }
  });

  app.get("/api/global-markets/comparisons/:comparisonSlug", async (req, res) => {
    setNoCacheHeaders(res);
    const comparisonSlug = slugifyMarketSegment(req.params.comparisonSlug);
    if (!comparisonSlug || comparisonSlug === "comparisons") {
      return res.status(400).json({ error: "Invalid comparison slug." });
    }
    try {
      const comparison = await fetchGlobalMarketComparisonForSeo(comparisonSlug);
      if (!comparison) {
        return res.status(404).json({ error: "City market comparison not found." });
      }
      return res.status(200).json({ comparison, schemaPending: false });
    } catch (err) {
      console.error("[GlobalMarkets API] Comparison detail error:", err);
      return res.status(502).json({ error: "Unable to load city market comparison." });
    }
  });

  app.get("/api/global-markets/country/:countrySlug/:reportSlug", async (req, res) => {
    setNoCacheHeaders(res);
    const countrySlug = slugifyMarketSegment(req.params.countrySlug);
    const reportSlug = slugifyMarketSegment(req.params.reportSlug);
    if (!countrySlug || !reportSlug) {
      return res.status(400).json({ error: "Invalid market report URL." });
    }

    try {
      const { reports, schemaPending } = await fetchPublishedGlobalMarketsFromSupabase(countrySlug);
      if (schemaPending || reports.length === 0) {
        return res.status(404).json({ error: "Market report not found." });
      }
      const target = reports.find((r) => slugifyMarketSegment(r.slug) === reportSlug);
      if (!target) {
        return res.status(404).json({ error: "Market report not found." });
      }
      const summaries = aggregateCountrySummaries(reports);
      return res.status(200).json({
        countrySummary: summaries[0],
        report: target,
        siblingReports: reports.filter((r) => r.id !== target.id),
        schemaPending: false,
      });
    } catch (err) {
      console.error("[GlobalMarkets API] Report detail error:", err);
      return res.status(502).json({ error: "Unable to load market report." });
    }
  });

  app.post("/api/global-markets/stage-source-draft", async (req, res) => {
    setNoCacheHeaders(res);
    const auth = await verifyAdminOrEditorBearer(req);
    if (!auth.ok) {
      return res.status(auth.status || 401).json({ error: auth.error || "Unauthorized" });
    }

    const body = req.body || {};
    const sourceType = String(body.sourceType || "").trim() as Exclude<
      MarketDataSourceType,
      "manual" | "other_authorized"
    >;
    const rawCountryName = String(body.countryName || "").trim();
    const cityName = String(body.cityName || "").trim();
    const normalized = normalizeCountryInfo(rawCountryName);
    const countryName = normalized?.name || rawCountryName;
    const countryCode = String(body.countryCode || normalized?.code || "")
      .trim()
      .toUpperCase();
    const countrySlug = deriveCountrySlug(countryName);
    const sourceMeta = getAuthorizedDataSourceById(sourceType);

    if (!countryName || !sourceMeta) {
      return res.status(400).json({ error: "Valid country name and authorized source type are required." });
    }

    let fetchedBis: Awaited<ReturnType<typeof tryFetchBisLatestYoY>> = null;
    if (sourceType === "bis" && countryCode && !cityName) {
      fetchedBis = await tryFetchBisLatestYoY(countryCode);
    }

    const targetLabel = cityName ? `${cityName}, ${countryName}` : countryName;
    const trendPct = fetchedBis ? fetchedBis.yoyPct : null;
    const trendDir =
      trendPct === null ? null : trendPct > 0 ? "up" : trendPct < 0 ? "down" : "flat";

    return res.status(200).json({
      success: true,
      draftInput: {
        country_name: countryName,
        country_code: countryCode,
        country_slug: countrySlug,
        city_name: cityName,
        title: `${targetLabel} Residential Market Intelligence Report`,
        slug: slugifyMarketSegment(
          cityName ? `${cityName}-market-report` : `${countrySlug}-market-overview`
        ),
        currency: "USD",
        avg_sale_price: null,
        avg_monthly_rent: null,
        property_price_trend_pct: trendPct,
        property_price_trend_dir: trendDir,
        rental_price_trend_pct: null,
        rental_price_trend_dir: null,
        data_period: fetchedBis?.period || "",
        data_period_type: sourceMeta.defaultPeriodType,
        data_source_type: sourceType,
        data_source_name: sourceMeta.name,
        data_source_url: fetchedBis?.sourceUrl || sourceMeta.officialPortalUrl,
        last_verified_at: new Date().toISOString().slice(0, 10),
        market_overview: "",
        market_analysis: "",
        investment_insights: "",
        status: "draft",
        is_featured: false,
      },
      note: fetchedBis
        ? `Live BIS RPPI series retrieved (${fetchedBis.period}: ${fetchedBis.yoyPct}% YoY) and staged as a Draft. Complete editorial market overview & verify before publishing.`
        : `Attributed Draft staged for ${sourceMeta.shortName}. Enter verified price/rental figures and editorial analysis before publishing.`,
    });
  });

  app.get("/api/global-markets/comparisons/og-file/:fileName", (req, res) => {
    const fileBuf = readLocalComparisonOgFile(req.params.fileName);
    if (!fileBuf) {
      return res.status(404).type("text/plain").send("Comparison social image not found.");
    }
    res.setHeader("Content-Type", COMPARISON_OG_MIME);
    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(fileBuf);
  });

  app.post("/api/global-markets/comparisons/preview-og-image", async (req, res) => {
    setNoCacheHeaders(res);
    const auth = await verifyAdminOrEditorBearer(req);
    if (!auth.ok) {
      return res.status(auth.status || 401).json({ error: auth.error || "Unauthorized" });
    }

    const parsed = parseComparisonOgRequestBody(req.body || {});
    if (!parsed.ok || !parsed.input) {
      return res.status(400).json({ error: parsed.error || "Invalid comparison data." });
    }

    try {
      const generated = await generateComparisonOgImage(parsed.input);
      const dataUrl = `data:${generated.mimeType};base64,${generated.buffer.toString("base64")}`;
      return res.status(200).json({
        success: true,
        dataUrl,
        width: generated.width,
        height: generated.height,
        mimeType: generated.mimeType,
        storagePath: generated.storagePath,
        suggestedAlt: generated.suggestedAltText,
        byteLength: generated.buffer.byteLength,
      });
    } catch (err) {
      console.error("[ComparisonOG Preview] Generation error:", err);
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Unable to render comparison social preview image.",
      });
    }
  });

  app.post("/api/global-markets/comparisons/generate-og-image", async (req, res) => {
    setNoCacheHeaders(res);
    const auth = await verifyAdminOrEditorBearer(req);
    if (!auth.ok) {
      return res.status(auth.status || 401).json({ error: auth.error || "Unauthorized" });
    }

    const parsed = parseComparisonOgRequestBody(req.body || {});
    if (!parsed.ok || !parsed.input) {
      return res.status(400).json({ error: parsed.error || "Invalid comparison data." });
    }

    try {
      const sb = getSupabaseRuntime();
      const generated = await generateComparisonOgImage(parsed.input);
      const host = (req.headers["x-forwarded-host"] || req.headers.host || "").toString().trim();
      const proto = (req.headers["x-forwarded-proto"] || req.protocol || "http").toString().split(",")[0].trim();
      const requestOrigin = host ? `${proto}://${host}` : "http://localhost:3000";

      const uploaded = await uploadComparisonOgImageToStorage({
        generated,
        supabaseUrl: sb?.url,
        supabaseAnonKey: sb?.anonKey,
        serviceRoleKey: sb?.serviceRoleKey,
        userBearerToken: auth.token,
        requestOrigin,
      });

      return res.status(200).json({
        success: true,
        publicUrl: uploaded.publicUrl,
        storagePath: uploaded.storagePath,
        storageProvider: uploaded.storageProvider,
        altText: generated.suggestedAltText,
        width: generated.width,
        height: generated.height,
        mimeType: generated.mimeType,
        byteLength: generated.buffer.byteLength,
      });
    } catch (err) {
      console.error("[ComparisonOG Generate] Upload/generation error:", err);
      return res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : "Unable to generate and upload comparison social preview image.",
      });
    }
  });
}
