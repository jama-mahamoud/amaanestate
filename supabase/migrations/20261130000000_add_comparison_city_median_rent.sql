-- ============================================================================
-- AMAAN ESTATE (https://www.amaanestate.com)
-- Migration: Add Median Monthly Rent to Two-City Property Market Comparison Cities
-- Safe, additive migration. Does NOT delete or rename existing columns,
-- does NOT modify Country Market Reports (global_markets), and preserves all
-- existing comparison records and slugs.
-- ============================================================================

alter table public.global_market_comparison_cities
  add column if not exists median_monthly_rent numeric(14, 2)
    check (median_monthly_rent is null or median_monthly_rent >= 0);

comment on column public.global_market_comparison_cities.median_monthly_rent is
  'Optional independent Median Monthly Rent in the city reporting currency (never substituted into avg_monthly_rent).';
