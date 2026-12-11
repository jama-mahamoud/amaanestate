import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  buildComparisonSlug,
  buildComparisonSocialImageAlt,
  formatMarketTrend,
  normalizeNullableNumber,
  resolveCityMarketBasis,
  slugifyMarketSegment,
} from "../src/lib/globalMarkets";
import type { MarketTrendDirection } from "../src/types";
import { fetchVerifiedPublicHttpsImageBuffer } from "./networkSecurity";

export const COMPARISON_OG_WIDTH = 1200;
export const COMPARISON_OG_HEIGHT = 630;
export const COMPARISON_OG_MIME = "image/jpeg";
export const COMPARISON_OG_BUCKET = "editorial-media";
export const COMPARISON_OG_FOLDER = "og-images/comparisons";

const LOCAL_OG_CACHE_DIR = path.join(os.tmpdir(), "amaanestate-og-comparisons");

export interface ComparisonOgCityInput {
  city_name: string;
  country_name: string;
  country_code?: string | null;
  image_url?: string | null;
  median_sale_price?: number | string | null;
  avg_sale_price?: number | string | null;
  median_monthly_rent?: number | string | null;
  avg_monthly_rent?: number | string | null;
  currency?: string | null;
  property_price_trend_pct?: number | string | null;
  property_price_trend_dir?: MarketTrendDirection | null;
  rental_price_trend_pct?: number | string | null;
  rental_price_trend_dir?: MarketTrendDirection | null;
  homes_sold?: number | string | null;
  data_period?: string | null;
  data_source_name?: string | null;
  market_overview?: string | null;
  market_analysis?: string | null;
  investment_insights?: string | null;
}

export interface ComparisonOgRenderInput {
  title?: string | null;
  slug?: string | null;
  reporting_period?: string | null;
  city_a: ComparisonOgCityInput;
  city_b: ComparisonOgCityInput;
}

export interface GeneratedComparisonOgResult {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: string;
  slug: string;
  storagePath: string;
  suggestedAltText: string;
}

function stripControlChars(value?: string | null): string {
  return String(value || "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

function escapeXml(value?: string | null): string {
  return stripControlChars(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateLabel(value: string, maxChars: number): string {
  const clean = stripControlChars(value);
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function formatIsoCurrencyAmount(
  amount?: number | string | null,
  currency = "USD",
  suffix = ""
): string | null {
  const numeric = normalizeNullableNumber(amount);
  if (numeric === null || numeric < 0) return null;

  const cleanCurrency =
    stripControlChars(currency).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8) || "USD";

  const hasFraction = !Number.isInteger(numeric) && numeric < 1000;
  const formattedNumber = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(numeric);

  return `${cleanCurrency} ${formattedNumber}${suffix}`;
}

interface MetricCardItem {
  label: string;
  value: string;
  sublabel?: string;
  tone: "neutral" | "up" | "down" | "flat";
}

function collectCityMetrics(city: ComparisonOgCityInput): MetricCardItem[] {
  const currency = stripControlChars(city.currency || "USD").toUpperCase() || "USD";
  const items: MetricCardItem[] = [];
  const basis = resolveCityMarketBasis({
    homes_sold: normalizeNullableNumber(city.homes_sold),
    data_period: city.data_period || "",
    data_source_name: city.data_source_name || "",
    market_overview: city.market_overview || "",
    market_analysis: city.market_analysis || "",
    investment_insights: city.investment_insights || "",
  });

  const medianSale = formatIsoCurrencyAmount(city.median_sale_price, currency);
  const avgSale = formatIsoCurrencyAmount(city.avg_sale_price, currency);
  if (medianSale) {
    items.push({
      label: basis.saleMedianLabel.toUpperCase(),
      value: medianSale,
      sublabel: avgSale ? `Avg: ${avgSale}` : undefined,
      tone: "neutral",
    });
  } else if (avgSale) {
    items.push({
      label: basis.saleAvgLabel.toUpperCase(),
      value: avgSale,
      tone: "neutral",
    });
  }

  const medianRent = formatIsoCurrencyAmount(city.median_monthly_rent, currency, "/mo");
  const avgRent = formatIsoCurrencyAmount(city.avg_monthly_rent, currency, "/mo");
  if (medianRent) {
    items.push({
      label: basis.rentMedianLabel.toUpperCase(),
      value: medianRent,
      sublabel: avgRent ? `Avg: ${avgRent}` : undefined,
      tone: "neutral",
    });
  } else if (avgRent) {
    items.push({
      label: basis.rentAvgLabel.toUpperCase(),
      value: avgRent,
      tone: "neutral",
    });
  }

  const propPct = normalizeNullableNumber(city.property_price_trend_pct);
  const propTrendStr = formatMarketTrend(propPct, city.property_price_trend_dir);
  if (propTrendStr) {
    const dir =
      city.property_price_trend_dir ||
      (propPct !== null ? (propPct > 0 ? "up" : propPct < 0 ? "down" : "flat") : "flat");
    items.push({
      label: "PRICE TREND",
      value:
        dir === "up"
          ? `▲ ${propTrendStr}`
          : dir === "down"
          ? `▼ ${propTrendStr}`
          : `• ${propTrendStr}`,
      tone: dir === "up" ? "up" : dir === "down" ? "down" : "flat",
    });
  }

  const rentPct = normalizeNullableNumber(city.rental_price_trend_pct);
  const rentTrendStr = formatMarketTrend(rentPct, city.rental_price_trend_dir);
  if (rentTrendStr) {
    const dir =
      city.rental_price_trend_dir ||
      (rentPct !== null ? (rentPct > 0 ? "up" : rentPct < 0 ? "down" : "flat") : "flat");
    items.push({
      label: "RENT TREND",
      value:
        dir === "up"
          ? `▲ ${rentTrendStr}`
          : dir === "down"
          ? `▼ ${rentTrendStr}`
          : `• ${rentTrendStr}`,
      tone: dir === "up" ? "up" : dir === "down" ? "down" : "flat",
    });
  }

  return items;
}

export function buildComparisonOgAltText(input: ComparisonOgRenderInput): string {
  return buildComparisonSocialImageAlt({
    reporting_period: stripControlChars(input.reporting_period),
    city_a: {
      city_name: stripControlChars(input.city_a?.city_name),
      country_name: stripControlChars(input.city_a?.country_name),
      homes_sold: normalizeNullableNumber(input.city_a?.homes_sold),
      data_period: input.city_a?.data_period || "",
      data_source_name: input.city_a?.data_source_name || "",
      market_overview: input.city_a?.market_overview || "",
      market_analysis: input.city_a?.market_analysis || "",
      investment_insights: input.city_a?.investment_insights || "",
    },
    city_b: {
      city_name: stripControlChars(input.city_b?.city_name),
      country_name: stripControlChars(input.city_b?.country_name),
      homes_sold: normalizeNullableNumber(input.city_b?.homes_sold),
      data_period: input.city_b?.data_period || "",
      data_source_name: input.city_b?.data_source_name || "",
      market_overview: input.city_b?.market_overview || "",
      market_analysis: input.city_b?.market_analysis || "",
      investment_insights: input.city_b?.investment_insights || "",
    },
  });
}

export function resolveComparisonOgSlug(input: ComparisonOgRenderInput): string {
  const clean =
    slugifyMarketSegment(input.slug) ||
    buildComparisonSlug(input.city_a?.city_name, input.city_b?.city_name, input.title);
  if (!clean || clean === "comparisons" || !/^[a-z0-9][a-z0-9-]{0,140}$/.test(clean)) {
    throw new Error("A valid comparison slug is required to generate the social preview image.");
  }
  return clean;
}

async function prepareCityPhotoComposite(
  imageUrl: string | null | undefined,
  width: number,
  height: number
): Promise<Buffer | null> {
  const cleanUrl = stripControlChars(imageUrl);
  if (!cleanUrl || !cleanUrl.startsWith("https://")) return null;

  try {
    const { buffer } = await fetchVerifiedPublicHttpsImageBuffer(cleanUrl, {
      timeoutMs: 8000,
      maxBytes: 10 * 1024 * 1024,
      maxRedirects: 2,
    });

    const maskSvg = Buffer.from(
      `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <path d="M 8 0 L ${width - 8} 0 Q ${width} 0 ${width} 8 L ${width} ${height} L 0 ${height} L 0 8 Q 0 0 8 0 Z" fill="#ffffff"/>
      </svg>`
    );

    const cropped = await sharp(buffer)
      .rotate()
      .resize(width, height, { fit: "cover", position: "centre" })
      .ensureAlpha()
      .png()
      .toBuffer();

    return await sharp(cropped)
      .composite([{ input: maskSvg, blend: "dest-in" }])
      .png()
      .toBuffer();
  } catch (err) {
    console.warn(
      "[ComparisonOG] City photo download/resize skipped (falling back to architectural backdrop):",
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

function buildSkylineFallbackPaths(x: number, y: number, w: number, h: number): string {
  const baseY = y + h;
  return `
    <g opacity="0.34" fill="#C9A45C">
      <rect x="${x + 28}" y="${baseY - 68}" width="28" height="68" rx="1"/>
      <rect x="${x + 62}" y="${baseY - 108}" width="36" height="108" rx="1"/>
      <rect x="${x + 104}" y="${baseY - 82}" width="30" height="82" rx="1"/>
      <rect x="${x + 144}" y="${baseY - 132}" width="44" height="132" rx="1"/>
      <rect x="${x + 196}" y="${baseY - 94}" width="32" height="94" rx="1"/>
      <rect x="${x + 238}" y="${baseY - 118}" width="40" height="118" rx="1"/>
      <rect x="${x + 288}" y="${baseY - 78}" width="34" height="78" rx="1"/>
      <rect x="${x + 332}" y="${baseY - 140}" width="46" height="140" rx="1"/>
      <rect x="${x + 386}" y="${baseY - 96}" width="36" height="96" rx="1"/>
      <rect x="${x + 432}" y="${baseY - 112}" width="38" height="112" rx="1"/>
      <rect x="${x + 478}" y="${baseY - 70}" width="28" height="70" rx="1"/>
    </g>
    <line x1="${x}" y1="${baseY - 1}" x2="${x + w}" y2="${baseY - 1}" stroke="#C9A45C" stroke-opacity="0.35" stroke-width="1"/>
  `;
}

function renderCityMetricCardsSvg(
  cardX: number,
  topY: number,
  metrics: MetricCardItem[]
): string {
  const padX = 16;
  const innerX = cardX + padX;
  const innerW = 534 - padX * 2; // 502
  const gap = 12;

  if (metrics.length === 0) {
    return `
      <rect x="${innerX}" y="${topY + 40}" width="${innerW}" height="128" rx="6" fill="#0D1F34" stroke="#264568" stroke-width="1" />
      <text x="${innerX + innerW / 2}" y="${topY + 98}" text-anchor="middle" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="14" font-weight="700" fill="#B8C5D4" letter-spacing="1.4">RESIDENTIAL MARKET PROFILE</text>
      <text x="${innerX + innerW / 2}" y="${topY + 124}" text-anchor="middle" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="13" fill="#8FA3BA">Editorial analysis and local market benchmarks available on AmaanEstate</text>
    `;
  }

  const getValueFontSize = (val: string, boxWidth: number) => {
    const len = val.length;
    if (boxWidth > 360) {
      return len > 24 ? 19 : 23;
    }
    if (len >= 19) return 15;
    if (len >= 15) return 17;
    if (len >= 13) return 19;
    return 21;
  };

  const getToneColor = (tone: MetricCardItem["tone"]) => {
    if (tone === "up") return "#34D399";
    if (tone === "down") return "#F87171";
    return "#FFFFFF";
  };

  const getCardCoords = (idx: number, total: number) => {
    const halfW = (innerW - gap) / 2; // 245
    const rowH = total <= 2 ? 176 : 96;
    const row1Y = total <= 2 ? topY + 18 : topY + 8;
    const row2Y = row1Y + rowH + gap;

    if (total === 1) {
      return { x: innerX, y: topY + 34, w: innerW, h: 140 };
    }
    if (total === 2) {
      return { x: innerX + idx * (halfW + gap), y: row1Y, w: halfW, h: rowH };
    }
    if (total === 3) {
      if (idx < 2) {
        return { x: innerX + idx * (halfW + gap), y: row1Y, w: halfW, h: rowH };
      }
      return { x: innerX, y: row2Y, w: innerW, h: rowH };
    }
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    return {
      x: innerX + col * (halfW + gap),
      y: row === 0 ? row1Y : row2Y,
      w: halfW,
      h: rowH,
    };
  };

  return metrics
    .slice(0, 4)
    .map((m, idx) => {
      const box = getCardCoords(idx, Math.min(metrics.length, 4));
      const valFontSize = getValueFontSize(m.value, box.w);
      const valColor = getToneColor(m.tone);
      const hasSub = Boolean(m.sublabel);
      const labelY = box.y + (box.h > 130 ? 60 : 26);
      const valueY = box.y + (box.h > 130 ? 102 : hasSub ? 57 : 66);
      const subY = box.y + (box.h > 130 ? 130 : 80);

      return `
        <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="6" fill="#0D1F34" stroke="#244366" stroke-width="1" />
        <text x="${box.x + 14}" y="${labelY}" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="11" font-weight="700" fill="#C9A45C" letter-spacing="1.2">${escapeXml(m.label)}</text>
        <text x="${box.x + 14}" y="${valueY}" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="${valFontSize}" font-weight="700" fill="${valColor}">${escapeXml(m.value)}</text>
        ${
          m.sublabel
            ? `<text x="${box.x + 14}" y="${subY}" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="12" font-weight="500" fill="#B8C5D4">${escapeXml(truncateLabel(m.sublabel, 30))}</text>`
            : ""
        }
      `;
    })
    .join("");
}

function buildBaseCanvasSvg(
  input: ComparisonOgRenderInput,
  hasPhotoA: boolean,
  hasPhotoB: boolean
): string {
  const cityAName = stripControlChars(input.city_a.city_name) || "City A";
  const countryAName = stripControlChars(input.city_a.country_name) || "";
  const cityBName = stripControlChars(input.city_b.city_name) || "City B";
  const countryBName = stripControlChars(input.city_b.country_name) || "";
  const reportingPeriod = stripControlChars(input.reporting_period);

  const labelA = (countryAName ? `${cityAName}, ${countryAName}` : cityAName).toUpperCase();
  const labelB = (countryBName ? `${cityBName}, ${countryBName}` : cityBName).toUpperCase();
  const combinedLen = labelA.length + labelB.length + 4;
  const headlineSize = combinedLen > 56 ? 20 : combinedLen > 44 ? 23 : 27;

  const badgeText = reportingPeriod
    ? truncateLabel(`MARKET COMPARISON · ${reportingPeriod.toUpperCase()}`, 34)
    : "TWO-CITY MARKET COMPARISON";
  const badgeWidth = Math.min(340, Math.max(195, badgeText.length * 7.6 + 28));
  const badgeX = 1152 - badgeWidth;

  const cardY = 122;
  const cardW = 534;
  const cardH = 444;
  const photoH = 192;

  return `<svg width="${COMPARISON_OG_WIDTH}" height="${COMPARISON_OG_HEIGHT}" viewBox="0 0 ${COMPARISON_OG_WIDTH} ${COMPARISON_OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0B1C2F"/>
        <stop offset="55%" stop-color="#0F243C"/>
        <stop offset="100%" stop-color="#142B47"/>
      </linearGradient>
      <linearGradient id="fallbackPhotoGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#1A3A5C"/>
        <stop offset="100%" stop-color="#0D1F34"/>
      </linearGradient>
    </defs>

    <!-- Full Canvas Background -->
    <rect width="1200" height="630" fill="url(#bgGrad)"/>

    <!-- Top Brand Gold Rule -->
    <rect x="0" y="0" width="1200" height="5" fill="#C9A45C"/>

    <!-- Subtle Ambient Geometric Grid Accents -->
    <line x1="48" y1="108" x2="1152" y2="108" stroke="#244366" stroke-width="1"/>

    <!-- Header Top Row: Brand & Reporting Badge -->
    <rect x="48" y="23" width="10" height="10" transform="rotate(45 53 28)" fill="#C9A45C"/>
    <text x="68" y="34">
      <tspan font-family="'DejaVu Serif', 'Liberation Serif', Georgia, serif" font-size="17" font-weight="700" fill="#FFFFFF" letter-spacing="1.4">AMAAN ESTATE</tspan>
      <tspan font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="12" font-weight="700" fill="#C9A45C" letter-spacing="1.8">   ·   GLOBAL MARKETS INTELLIGENCE</tspan>
    </text>

    <rect x="${badgeX}" y="17" width="${badgeWidth}" height="28" rx="4" fill="#132B47" stroke="#C9A45C" stroke-opacity="0.7" stroke-width="1"/>
    <text x="${badgeX + badgeWidth / 2}" y="35" text-anchor="middle" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="11" font-weight="700" fill="#F3E4C3" letter-spacing="1.2">${escapeXml(badgeText)}</text>

    <!-- Comparison Headline -->
    <text x="48" y="83" font-family="'DejaVu Serif', 'Liberation Serif', Georgia, serif" font-size="${headlineSize}" font-weight="700" fill="#FFFFFF" letter-spacing="0.4">
      <tspan fill="#FFFFFF">${escapeXml(truncateLabel(labelA, 32))}</tspan>
      <tspan fill="#C9A45C">  VS  </tspan>
      <tspan fill="#FFFFFF">${escapeXml(truncateLabel(labelB, 32))}</tspan>
    </text>

    <!-- City A & City B Card Containers -->
    <rect x="48" y="${cardY}" width="${cardW}" height="${cardH}" rx="8" fill="#132B47" stroke="#294A70" stroke-width="1.2"/>
    <rect x="618" y="${cardY}" width="${cardW}" height="${cardH}" rx="8" fill="#132B47" stroke="#294A70" stroke-width="1.2"/>

    <!-- Photo Backdrops (fallback architectural skyline when remote image unavailable) -->
    ${
      !hasPhotoA
        ? `<path d="M 56 ${cardY} L ${48 + cardW - 8} ${cardY} Q ${48 + cardW} ${cardY} ${48 + cardW} ${cardY + 8} L ${48 + cardW} ${cardY + photoH} L 48 ${cardY + photoH} L 48 ${cardY + 8} Q 48 ${cardY} 56 ${cardY} Z" fill="url(#fallbackPhotoGrad)"/>${buildSkylineFallbackPaths(48, cardY, cardW, photoH)}`
        : ""
    }
    ${
      !hasPhotoB
        ? `<path d="M 626 ${cardY} L ${618 + cardW - 8} ${cardY} Q ${618 + cardW} ${cardY} ${618 + cardW} ${cardY + 8} L ${618 + cardW} ${cardY + photoH} L 618 ${cardY + photoH} L 618 ${cardY + 8} Q 618 ${cardY} 626 ${cardY} Z" fill="url(#fallbackPhotoGrad)"/>${buildSkylineFallbackPaths(618, cardY, cardW, photoH)}`
        : ""
    }

    <!-- Vertical Divider Spine -->
    <line x1="600" y1="${cardY + 14}" x2="600" y2="${cardY + cardH - 14}" stroke="#2A4B72" stroke-width="1"/>
  </svg>`;
}

function buildForegroundOverlaySvg(input: ComparisonOgRenderInput): string {
  const cardY = 122;
  const cardW = 534;
  const photoH = 192;
  const metricsTopY = cardY + photoH + 8;

  const cityA = input.city_a;
  const cityB = input.city_b;
  const currencyA = stripControlChars(cityA.currency || "USD").toUpperCase() || "USD";
  const currencyB = stripControlChars(cityB.currency || "USD").toUpperCase() || "USD";
  const currenciesDiffer = currencyA !== currencyB;

  const metricsA = collectCityMetrics(cityA);
  const metricsB = collectCityMetrics(cityB);

  const cityNameFontSize = (name: string) => {
    const len = stripControlChars(name).length;
    if (len > 18) return 22;
    if (len > 14) return 25;
    return 28;
  };

  const renderCityPhotoOverlay = (
    cardX: number,
    city: ComparisonOgCityInput,
    slotTag: "CITY A" | "CITY B"
  ) => {
    const cityLabel = truncateLabel(stripControlChars(city.city_name), 24);
    const countryLabel = truncateLabel(stripControlChars(city.country_name).toUpperCase(), 24);
    const currLabel = stripControlChars(city.currency || "USD").toUpperCase() || "USD";

    return `
      <!-- Photo Dark Scrim Gradient for Crisp Contrast -->
      <path d="M ${cardX + 8} ${cardY} L ${cardX + cardW - 8} ${cardY} Q ${cardX + cardW} ${cardY} ${cardX + cardW} ${cardY + 8} L ${cardX + cardW} ${cardY + photoH} L ${cardX} ${cardY + photoH} L ${cardX} ${cardY + 8} Q ${cardX} ${cardY} ${cardX + 8} ${cardY} Z" fill="url(#photoScrim)"/>
      <line x1="${cardX}" y1="${cardY + photoH}" x2="${cardX + cardW}" y2="${cardY + photoH}" stroke="#C9A45C" stroke-opacity="0.55" stroke-width="1.5"/>

      <!-- Slot Micro-Badge -->
      <rect x="${cardX + 16}" y="${cardY + 14}" width="64" height="22" rx="3" fill="#0B1C2F" fill-opacity="0.86" stroke="#C9A45C" stroke-opacity="0.7" stroke-width="1"/>
      <text x="${cardX + 48}" y="${cardY + 29}" text-anchor="middle" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="10" font-weight="700" fill="#C9A45C" letter-spacing="1.4">${slotTag}</text>

      <!-- City & Country Title Overlaid on Scrim -->
      <text x="${cardX + 18}" y="${cardY + photoH - 36}" font-family="'DejaVu Serif', 'Liberation Serif', Georgia, serif" font-size="${cityNameFontSize(cityLabel)}" font-weight="700" fill="#FFFFFF">${escapeXml(cityLabel)}</text>
      <text x="${cardX + 18}" y="${cardY + photoH - 14}" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="12" font-weight="700" fill="#E6D2A8" letter-spacing="1.3">${escapeXml(countryLabel)}  ·  ${escapeXml(currLabel)}</text>
    `;
  };

  const footerRightNote = currenciesDiffer
    ? `Local currencies (${currencyA} vs ${currencyB}) · amaanestate.com`
    : `${currencyA} Market Figures · amaanestate.com`;

  return `<svg width="${COMPARISON_OG_WIDTH}" height="${COMPARISON_OG_HEIGHT}" viewBox="0 0 ${COMPARISON_OG_WIDTH} ${COMPARISON_OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="photoScrim" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#0A192C" stop-opacity="0.15"/>
        <stop offset="45%" stop-color="#0A192C" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="#0A192C" stop-opacity="0.94"/>
      </linearGradient>
    </defs>

    ${renderCityPhotoOverlay(48, cityA, "CITY A")}
    ${renderCityPhotoOverlay(618, cityB, "CITY B")}

    <!-- Center VS Medallion -->
    <circle cx="600" cy="${cardY + photoH / 2}" r="22" fill="#0F243C" stroke="#C9A45C" stroke-width="2"/>
    <text x="600" y="${cardY + photoH / 2 + 5}" text-anchor="middle" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="13" font-weight="700" fill="#C9A45C" letter-spacing="1">VS</text>

    <!-- Quantitative Comparison Metric Cards -->
    ${renderCityMetricCardsSvg(48, metricsTopY, metricsA)}
    ${renderCityMetricCardsSvg(618, metricsTopY, metricsB)}

    <!-- Subtle Bottom Source Attribution Bar -->
    <line x1="48" y1="582" x2="1152" y2="582" stroke="#244366" stroke-width="1"/>
    <text x="48" y="608">
      <tspan font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="12" font-weight="700" fill="#C9A45C" letter-spacing="1.2">SOURCE: AMAAN ESTATE</tspan>
      <tspan font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="12" font-weight="500" fill="#B8C5D4">   ·   Independent Global Real Estate Market Intelligence</tspan>
    </text>
    <text x="1152" y="608" text-anchor="end" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif" font-size="12" font-weight="600" fill="#CBD5E1">${escapeXml(footerRightNote)}</text>
  </svg>`;
}

export async function generateComparisonOgImage(
  input: ComparisonOgRenderInput
): Promise<GeneratedComparisonOgResult> {
  const cleanSlug = resolveComparisonOgSlug(input);
  const storagePath = `${COMPARISON_OG_FOLDER}/${cleanSlug}.jpg`;

  const [photoA, photoB] = await Promise.all([
    prepareCityPhotoComposite(input.city_a?.image_url, 534, 192),
    prepareCityPhotoComposite(input.city_b?.image_url, 534, 192),
  ]);

  const baseSvg = buildBaseCanvasSvg(input, Boolean(photoA), Boolean(photoB));
  const overlaySvg = buildForegroundOverlaySvg(input);

  const composites: sharp.OverlayOptions[] = [];
  if (photoA) {
    composites.push({ input: photoA, left: 48, top: 122 });
  }
  if (photoB) {
    composites.push({ input: photoB, left: 618, top: 122 });
  }
  composites.push({ input: Buffer.from(overlaySvg), left: 0, top: 0 });

  const jpegBuffer = await sharp(Buffer.from(baseSvg))
    .composite(composites)
    .jpeg({
      quality: 88,
      mozjpeg: true,
      progressive: true,
    })
    .toBuffer();

  return {
    buffer: jpegBuffer,
    width: COMPARISON_OG_WIDTH,
    height: COMPARISON_OG_HEIGHT,
    mimeType: COMPARISON_OG_MIME,
    slug: cleanSlug,
    storagePath,
    suggestedAltText: buildComparisonOgAltText(input),
  };
}

function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}

export async function uploadComparisonOgImageToStorage(params: {
  generated: GeneratedComparisonOgResult;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  serviceRoleKey?: string;
  userBearerToken?: string;
  requestOrigin?: string;
}): Promise<{
  publicUrl: string;
  storagePath: string;
  storageProvider: "supabase" | "local_fallback";
}> {
  const { generated, supabaseUrl, supabaseAnonKey, serviceRoleKey, userBearerToken } = params;
  const cleanUrl = (supabaseUrl || "").trim().replace(/\/+$/, "");
  const cleanAnon = (supabaseAnonKey || "").trim();
  const cleanService = (serviceRoleKey || "").trim();

  if (cleanUrl && (cleanAnon || cleanService)) {
    const authKey = cleanService || (userBearerToken || "").trim();
    if (!authKey) {
      throw new Error("An authenticated editorial session or service key is required to upload comparison preview images.");
    }

    const encodedPath = generated.storagePath
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");

    const uploadRes = await fetch(
      `${cleanUrl}/storage/v1/object/${COMPARISON_OG_BUCKET}/${encodedPath}`,
      {
        method: "POST",
        headers: {
          apikey: cleanService || cleanAnon,
          Authorization: `Bearer ${authKey}`,
          "Content-Type": COMPARISON_OG_MIME,
          "x-upsert": "true",
          "cache-control": "300",
        },
        body: new Uint8Array(generated.buffer),
      }
    );

    if (!uploadRes.ok) {
      const errBody = await uploadRes.text().catch(() => "");
      throw new Error(
        `Supabase Storage upload failed (${uploadRes.status}): ${errBody || uploadRes.statusText}`
      );
    }

    const version = Date.now();
    const publicUrl = `${cleanUrl}/storage/v1/object/public/${COMPARISON_OG_BUCKET}/${encodedPath}?v=${version}`;

    return {
      publicUrl,
      storagePath: generated.storagePath,
      storageProvider: "supabase",
    };
  }

  if (isProductionRuntime()) {
    throw new Error(
      "Supabase Storage (SUPABASE_URL and SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY) is required in production. Temporary local filesystem storage is disabled."
    );
  }

  // Local non-Supabase development preview fallback (never permitted in production)
  fs.mkdirSync(LOCAL_OG_CACHE_DIR, { recursive: true });
  const fileName = `${generated.slug}.jpg`;
  const targetFile = path.join(LOCAL_OG_CACHE_DIR, fileName);
  fs.writeFileSync(targetFile, generated.buffer);

  const origin = (params.requestOrigin || "http://localhost:3000").replace(/\/+$/, "");
  return {
    publicUrl: `${origin}/api/global-markets/comparisons/og-file/${encodeURIComponent(fileName)}?v=${Date.now()}`,
    storagePath: generated.storagePath,
    storageProvider: "local_fallback",
  };
}

export function readLocalComparisonOgFile(rawFileName: string): Buffer | null {
  if (isProductionRuntime()) {
    return null;
  }
  const clean = path.basename(String(rawFileName || "").trim());
  if (!/^[a-z0-9][a-z0-9-]{0,140}\.jpg$/i.test(clean)) {
    return null;
  }
  const fullPath = path.join(LOCAL_OG_CACHE_DIR, clean);
  if (!fullPath.startsWith(LOCAL_OG_CACHE_DIR) || !fs.existsSync(fullPath)) {
    return null;
  }
  return fs.readFileSync(fullPath);
}
