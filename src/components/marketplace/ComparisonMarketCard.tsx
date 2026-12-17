import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import {
  GlobalMarketComparisonCity,
  GlobalMarketComparisonReport,
  MarketTrendDirection,
} from '../../types';
import {
  formatCompactMarketCurrency,
  formatMarketCurrency,
  formatMarketGranularityLabel,
  formatMarketTrend,
  getComparisonMetricScope,
  isValidComparisonImageUrl,
  resolveCityMarketBasis,
  resolveMarketTrendDirection,
} from '../../lib/globalMarkets';
import CountryFlag from '../ui/CountryFlag';
import { CurvedTrendSparkline } from './MarketTrendIndicator';
import OptimizedImage from '../ui/OptimizedImage';
import { prefetchRoute } from '../../lib/routePrefetch';

interface ComparisonMarketCardProps {
  comparison: GlobalMarketComparisonReport;
}

function CityHalfVisual({
  cityName,
  countryCode,
  imageUrl,
  imageAlt,
  side,
}: {
  cityName: string;
  countryCode: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
  side: 'left' | 'right';
}) {
  const [failed, setFailed] = useState(false);
  const cleanUrl = (imageUrl || '').trim();
  const hasImage = Boolean(cleanUrl) && isValidComparisonImageUrl(cleanUrl) && !failed;
  const iso = (countryCode || '').trim().toLowerCase();

  if (hasImage) {
    return (
      <div className="relative h-full w-full overflow-hidden rounded-[5px] bg-[#0F233D] ring-1 ring-[#E5E0D8]">
        <OptimizedImage
          src={cleanUrl}
          alt={imageAlt || `${cityName} residential market`}
          widths={[320, 480]}
          sizes="(max-width: 767px) 46vw, 195px"
          quality={76}
          width={400}
          height={224}
          onError={() => setFailed(true)}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0A182B]/35 via-transparent to-transparent"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-[5px] ring-1 ring-[#E5E0D8] flex flex-col items-center justify-center px-2 text-center ${
        side === 'left'
          ? 'bg-gradient-to-br from-[#0F233D] to-[#1A3557]'
          : 'bg-gradient-to-bl from-[#132946] to-[#1E3A5F]'
      }`}
    >
      <div className="flex items-center gap-1.5 text-white/95">
        <CountryFlag
          code={iso}
          className="w-4 h-3 rounded-[2px] ring-1 ring-white/25 shrink-0"
          fallbackSize={13}
          fallbackClassName="text-[#C9A45C] shrink-0"
        />
        <span className="font-serif text-xs font-semibold truncate max-w-[96px]">
          {cityName}
        </span>
      </div>
    </div>
  );
}

function CompactTrendRow({
  pct,
  dir,
  label,
  unavailableLabel,
}: {
  pct?: number | null;
  dir?: MarketTrendDirection | null;
  label: string;
  unavailableLabel: string;
}) {
  const trendState = resolveMarketTrendDirection(pct, dir);
  const trendFormatted = formatMarketTrend(pct, dir);
  const trendColorClass =
    trendState === 'up'
      ? 'text-[#15803D]'
      : trendState === 'down'
      ? 'text-[#B91C1C]'
      : trendState === 'flat'
      ? 'text-[#475569]'
      : 'text-[#5C5A55]';

  return (
    <div className="flex items-center gap-1 min-w-0 pt-0.5 leading-tight">
      {trendFormatted || trendState === 'flat' ? (
        <>
          <span
            className={`inline-flex items-center gap-1 font-mono font-semibold text-[11px] sm:text-xs tabular-nums shrink-0 ${trendColorClass}`}
          >
            <CurvedTrendSparkline pct={pct} dir={dir} size="sm" />
            <span>{trendFormatted || 'Stable'}</span>
          </span>
          <span className="text-[9.5px] sm:text-[10px] text-[#5C5A55] truncate">
            {label}
          </span>
        </>
      ) : (
        <span className="text-[10.5px] italic text-[#5C5A55] truncate">
          {unavailableLabel}
        </span>
      )}
    </div>
  );
}

function CityCompactMetricCell({
  city,
  showSale,
  showRent,
  hasAnyMedianSalePrice,
  hasAnyBenchmarkSalePrice,
  hasAnyMedianMonthlyRent,
}: {
  city: GlobalMarketComparisonCity;
  showSale: boolean;
  showRent: boolean;
  hasAnyMedianSalePrice: boolean;
  hasAnyBenchmarkSalePrice: boolean;
  hasAnyMedianMonthlyRent: boolean;
}) {
  const isMixed = showSale && showRent;
  const basis = resolveCityMarketBasis(city);

  const medianSaleFormatted = formatCompactMarketCurrency(city.median_sale_price, city.currency);
  const benchmarkSaleFormatted = formatCompactMarketCurrency(city.benchmark_sale_price, city.currency);
  const avgSaleFormatted = formatCompactMarketCurrency(city.avg_sale_price, city.currency);
  const saleValue = medianSaleFormatted || benchmarkSaleFormatted || avgSaleFormatted;
  const saleLabel = medianSaleFormatted
    ? basis.saleMedianLabel
    : benchmarkSaleFormatted
    ? basis.saleBenchmarkLabel
    : avgSaleFormatted
    ? basis.saleAvgLabel
    : hasAnyMedianSalePrice
    ? basis.saleMedianLabel
    : hasAnyBenchmarkSalePrice
    ? basis.saleBenchmarkLabel
    : basis.saleAvgLabel;

  const medianRentFormatted = formatMarketCurrency(
    city.median_monthly_rent,
    city.currency,
    '/mo'
  );
  const avgRentFormatted = formatMarketCurrency(
    city.avg_monthly_rent,
    city.currency,
    '/mo'
  );
  const rentValue = medianRentFormatted || avgRentFormatted;
  const rentLabel = medianRentFormatted
    ? basis.rentMedianLabel
    : avgRentFormatted
    ? basis.rentAvgLabel
    : hasAnyMedianMonthlyRent
    ? basis.rentMedianLabel
    : basis.rentAvgLabel;

  const cleanPeriod = (city.data_period || '').trim();
  const cleanCurrency = (city.currency || '').trim().toUpperCase();

  return (
    <div className="min-h-[100px] bg-[#FAF8F5] border border-[#E5E0D8] rounded-[5px] px-2.5 py-2 min-w-0 flex flex-col justify-between gap-1.5">
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <CountryFlag
            code={city.country_code}
            className="w-4 h-3 rounded-[2px] ring-1 ring-black/15 shrink-0"
            fallbackSize={13}
            fallbackClassName="text-[#C9A45C] shrink-0"
          />
          <span className="text-xs font-semibold text-[#1E3A5F] truncate">
            {city.city_name}
          </span>
        </div>
        {cleanCurrency && (
          <span className="text-[9.5px] font-mono font-semibold text-[#5C5A55] shrink-0">
            {cleanCurrency}
          </span>
        )}
      </div>

      <div className="space-y-2 min-w-0">
        {showSale && (
          <div className="min-w-0 space-y-0.5">
            {isMixed && (
              <div className="text-[9px] uppercase tracking-wider font-semibold text-[#8C4A27] leading-none">
                Sale Market
              </div>
            )}
            {saleValue ? (
              <div
                className={`font-mono font-bold tabular-nums text-[#141413] leading-tight truncate ${
                  isMixed ? 'text-sm sm:text-[15px]' : 'text-base sm:text-lg'
                }`}
              >
                {saleValue}
              </div>
            ) : (
              <div className="text-[11px] italic text-[#5C5A55] leading-tight truncate">
                Data unavailable
              </div>
            )}
            <div className="text-[10px] font-medium text-[#5C5A55] leading-tight truncate">
              {saleLabel}
            </div>
            {(medianSaleFormatted || benchmarkSaleFormatted) && avgSaleFormatted && (
              <div className="text-[9.5px] font-mono tabular-nums text-[#5C5A55] leading-tight truncate">
                Avg: {avgSaleFormatted}
              </div>
            )}
            <CompactTrendRow
              pct={city.property_price_trend_pct}
              dir={city.property_price_trend_dir}
              label="Property Price Trend"
              unavailableLabel="Price Trend unavailable"
            />
          </div>
        )}

        {showRent && (
          <div
            className={`min-w-0 space-y-0.5 ${
              isMixed ? 'pt-1.5 border-t border-[#E5E0D8]/90' : ''
            }`}
          >
            {isMixed && (
              <div className="text-[9px] uppercase tracking-wider font-semibold text-[#1E3A5F] leading-none">
                Rental Market
              </div>
            )}
            {rentValue ? (
              <div
                className={`font-mono font-bold tabular-nums text-[#141413] leading-tight truncate ${
                  isMixed ? 'text-sm sm:text-[15px]' : 'text-base sm:text-lg'
                }`}
              >
                {rentValue}
              </div>
            ) : (
              <div className="text-[11px] italic text-[#5C5A55] leading-tight truncate">
                Data unavailable
              </div>
            )}
            <div className="text-[10px] font-medium text-[#5C5A55] leading-tight truncate">
              {rentLabel}
            </div>
            {medianRentFormatted && avgRentFormatted && (
              <div className="text-[9.5px] font-mono tabular-nums text-[#5C5A55] leading-tight truncate">
                Avg: {avgRentFormatted}
              </div>
            )}
            <CompactTrendRow
              pct={city.rental_price_trend_pct}
              dir={city.rental_price_trend_dir}
              label="Rental Price Trend"
              unavailableLabel="Rental Trend unavailable"
            />
          </div>
        )}

        {!showSale && !showRent && (
          <div className="text-[11px] text-[#5C5A55] leading-snug">
            Qualitative market research comparison
          </div>
        )}
      </div>

      {cleanPeriod && (
        <div className="pt-1 border-t border-[#ECE7DD] text-[9.5px] font-mono tabular-nums text-[#5C5A55] truncate">
          Period: {cleanPeriod}
        </div>
      )}
    </div>
  );
}

export default function ComparisonMarketCard({ comparison }: ComparisonMarketCardProps) {
  const { city_a, city_b } = comparison;
  const scope = getComparisonMetricScope(comparison);
  const href = `/global-markets/comparisons/${encodeURIComponent(comparison.slug)}`;
  const warmComparison = () => prefetchRoute(href);

  return (
    <Link
      to={href}
      onMouseEnter={warmComparison}
      onFocus={warmComparison}
      onTouchStart={warmComparison}
      aria-label={`${comparison.title} — Compare Markets`}
      className="group flex flex-col justify-between bg-white border border-[#E5E0D8] hover:border-[#1E3A5F] hover:bg-[#FCFBF8] rounded-md overflow-hidden transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F5] min-w-0"
    >
      {/* Balanced Compact Split Header with Centered Glowing Red VS Badge */}
      <div className="p-2.5 pb-0">
        <div className="relative h-24 sm:h-28 w-full grid grid-cols-2 gap-1.5">
          <CityHalfVisual
            cityName={city_a.city_name}
            countryCode={city_a.country_code}
            imageUrl={city_a.image_url}
            imageAlt={city_a.image_alt}
            side="left"
          />
          <CityHalfVisual
            cityName={city_b.city_name}
            countryCode={city_b.country_code}
            imageUrl={city_b.image_url}
            imageAlt={city_b.image_alt}
            side="right"
          />
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-[#EF4444] to-[#DC2626] text-white text-[10px] sm:text-[11px] font-extrabold tracking-wider flex items-center justify-center ring-2 ring-white shadow-[0_0_14px_rgba(239,68,68,0.65)] select-none"
          >
            VS
          </span>
        </div>
      </div>

      {/* Compact Two-City Summary Grid + Footer CTA */}
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
        <div className="grid grid-cols-2 gap-2 min-w-0 items-stretch">
          <CityCompactMetricCell
            city={city_a}
            showSale={scope.hasAnySaleData}
            showRent={scope.hasAnyRentalData}
            hasAnyMedianSalePrice={scope.hasAnyMedianSalePrice}
            hasAnyBenchmarkSalePrice={scope.hasAnyBenchmarkSalePrice}
            hasAnyMedianMonthlyRent={scope.hasAnyMedianMonthlyRent}
          />
          <CityCompactMetricCell
            city={city_b}
            showSale={scope.hasAnySaleData}
            showRent={scope.hasAnyRentalData}
            hasAnyMedianSalePrice={scope.hasAnyMedianSalePrice}
            hasAnyBenchmarkSalePrice={scope.hasAnyBenchmarkSalePrice}
            hasAnyMedianMonthlyRent={scope.hasAnyMedianMonthlyRent}
          />
        </div>

        <div className="pt-2 border-t border-[#F0ECE1] min-h-[38px] flex items-center justify-between gap-2 min-w-0">
          <p className="text-[10.5px] sm:text-[11px] text-[#5C5A55] tabular-nums truncate min-w-0">
            {comparison.reporting_period} &middot;{' '}
            {formatMarketGranularityLabel(comparison.reporting_granularity)} Comparison
          </p>

          <span className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded bg-[#1E3A5F] group-hover:bg-[#152B47] text-white border border-[#C9A45C]/60 group-hover:border-[#C9A45C] text-[11px] font-semibold tracking-wide transition-colors shrink-0 whitespace-nowrap">
            <span>Compare Markets</span>
            <ArrowRight size={12} className="text-[#C9A45C]" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}
