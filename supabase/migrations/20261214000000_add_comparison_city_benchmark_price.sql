-- ============================================================================
-- AMAAN ESTATE (https://www.amaanestate.com)
-- Migration: Add Composite Benchmark Price to Two-City Comparison Cities
-- Safe, additive migration. Does NOT delete or rename existing columns,
-- does NOT modify Country Market Reports (global_markets), and preserves all
-- existing comparison records, slugs, and non-null metrics.
-- ============================================================================

alter table public.global_market_comparison_cities
  add column if not exists benchmark_sale_price numeric(14, 2)
    check (benchmark_sale_price is null or benchmark_sale_price >= 0);

comment on column public.global_market_comparison_cities.benchmark_sale_price is
  'Optional independent Composite / MLS HPI Benchmark Home Price in the city reporting currency (never substituted into avg_sale_price or median_sale_price).';
