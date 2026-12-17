-- ============================================================================
-- AMAAN ESTATE (https://www.amaanestate.com)
-- Phase 2, Batch 1A: Critical Comparison Data Integrity Remediation
--
-- STATUS: PENDING OWNER APPROVAL — DO NOT EXECUTE WITHOUT REVIEW
--
-- PRE-CHANGE BACKUP SAVED AT:
--   supabase/backups/global_market_comparisons_backup_2026-12-14.json
--
-- PREREQUISITE MIGRATION:
--   Run supabase/migrations/20261214000000_add_comparison_city_benchmark_price.sql
--   first so global_market_comparison_cities.benchmark_sale_price exists.
--
-- SCOPE (STRICTLY LIMITED TO THESE 5 PUBLISHED TWO-CITY COMPARISONS):
--   1. toronto-vs-vancouver-property-market
--   2. islamabad-vs-new-delhi-property-market
--   3. london-vs-berlin-property-market
--   4. toledo-vs-cleveland-property-market
--   5. san-francisco-vs-manhattan-property-market
--
-- SAFETY GUARANTEES:
--   * Preserves all existing slugs and public URLs (no redirects broken).
--   * Never fabricates metrics or silently converts currencies.
--   * Sets unverified or contradictory metrics to NULL rather than guessing.
--   * Does NOT modify articles, homepage counters, authors, or legal pages.
-- ============================================================================


-- ============================================================================
-- SECTION A: READ-ONLY DIAGNOSTIC SNAPSHOT (Inspect before applying Section B)
-- ============================================================================

select
  comp.slug,
  comp.title,
  comp.reporting_period,
  comp.reporting_granularity,
  comp.canonical_url,
  c.city_slot,
  c.city_name,
  c.currency,
  c.median_sale_price,
  c.avg_sale_price,
  c.median_monthly_rent,
  c.avg_monthly_rent,
  c.property_price_trend_pct,
  c.rental_price_trend_pct,
  c.homes_sold,
  c.days_on_market,
  c.data_period
from public.global_market_comparisons comp
join public.global_market_comparison_cities c on c.comparison_id = comp.id
where comp.slug in (
  'toronto-vs-vancouver-property-market',
  'islamabad-vs-new-delhi-property-market',
  'london-vs-berlin-property-market',
  'toledo-vs-cleveland-property-market',
  'san-francisco-vs-manhattan-property-market'
)
order by comp.slug, c.city_slot;


-- ============================================================================
-- SECTION B: TRANSACTIONAL DATA INTEGRITY PATCH (Execute ONLY after approval)
-- ============================================================================

begin;

-- Ensure prerequisite additive column exists if Section B is executed standalone
alter table public.global_market_comparison_cities
  add column if not exists benchmark_sale_price numeric(14, 2)
    check (benchmark_sale_price is null or benchmark_sale_price >= 0);

-- ----------------------------------------------------------------------------
-- 1. TORONTO VS VANCOUVER (toronto-vs-vancouver-property-market)
-- ----------------------------------------------------------------------------
-- Evidence:
--   * TRREB November 2026 Market Watch: Avg selling price C$991,853 (-4.6% YoY),
--     MLS HPI Composite Benchmark C$919,000 (-4.4% YoY), 4,471 sales, 35 LDOM.
--   * Greater Vancouver REALTORS (GVR) November 2026 Stats Package: Composite
--     Benchmark Price C$1,055,300 (-5.6% YoY), 1,741 sales (-5.7% YoY); GVR does
--     not publish a single combined all-property average sale price.
--   * Rentals.ca & Urbanation November 2026 National Rent Report: Municipal avg
--     asking rents C$2,577/mo (Toronto, +0.2% YoY) & C$2,700/mo (Vancouver, -2.9%).
-- Fixes:
--   * Reporting granularity: 'quarter' -> 'month' ('November 2026').
--   * Clear unsupported Q3 2026 mortgage affordability claim from intro/SEO desc.
--   * Clear stale canonical_url override so page self-canonicalizes.
--   * Separate Composite Benchmark Price (C$919,000 / C$1,055,300) into
--     benchmark_sale_price; keep Vancouver avg_sale_price NULL.
--   * Correct Vancouver currency USD -> CAD; move C$2,700 from
--     median_monthly_rent -> avg_monthly_rent (and set median_monthly_rent NULL).

update public.global_market_comparisons
set short_intro = 'This comparison examines Greater Toronto Area (TRREB) and Metro Vancouver (GVR) residential sales alongside November 2026 municipal asking-rent data from Rentals.ca and Urbanation. It compares composite benchmark prices, reported selling averages, asking rents and transaction volume so buyers, renters and investors can evaluate Canada''s two largest housing markets on consistent definitions.',
    reporting_period = 'November 2026',
    reporting_granularity = 'month',
    seo_description = 'Compare Toronto vs Vancouver housing affordability in November 2026, including benchmark home prices, average asking rents and residential sales activity.',
    canonical_url = null,
    updated_at = now()
where id = '6dddd48b-8c22-4173-8445-0fd3375a9544'
  and slug = 'toronto-vs-vancouver-property-market';

update public.global_market_comparison_cities
set currency = 'CAD',
    median_sale_price = null,
    benchmark_sale_price = 919000,
    avg_sale_price = 991853,
    median_monthly_rent = null,
    avg_monthly_rent = 2577,
    property_price_trend_pct = -4.4,
    property_price_trend_dir = 'down',
    rental_price_trend_pct = 0.2,
    rental_price_trend_dir = 'up',
    homes_sold = 4471,
    days_on_market = 35,
    data_period = 'November 2026',
    market_overview = 'Toronto is Canada''s largest metropolitan housing market, encompassing condominiums, townhouses and detached homes across the Greater Toronto Area (TRREB). In November 2026, the TRREB composite MLS HPI benchmark price stood at C$919,000 (-4.4% year over year), while the regional average selling price was C$991,853 (-4.6% year over year). TRREB recorded 4,471 residential sales with an average of 35 listing days on market. For the City of Toronto, Rentals.ca and Urbanation reported an average asking rent across all property types of C$2,577 per month.',
    market_analysis = 'TRREB''s November 2026 figures show the composite benchmark price down 4.4% year over year alongside a 4.6% annual decline in average selling price, reflecting broader softening across GTA property types rather than solely compositional shifts. Home sales fell 9.9% compared with November 2025. In the City of Toronto rental market, average asking rent across all property types edged up 0.2% year over year to C$2,577 per month, with one-bedroom apartments averaging C$2,226 and two-bedroom units averaging C$2,926.',
    investment_insights = 'Compared with Metro Vancouver, Toronto''s lower composite benchmark price (C$919,000 vs. C$1,055,300) and slightly lower municipal asking rent (C$2,577 vs. C$2,700) create a lower capital entry point. Note that sales indicators cover the wider Greater Toronto Area (TRREB) while asking-rent averages cover the City of Toronto (Rentals.ca). Investors should underwrite submarket rent levels, condo or property operating costs, property taxes and local vacancy rather than relying solely on metro-wide averages.',
    updated_at = now()
where id = 'e23a22d4-729c-432b-b156-fbd59abefd76'
  and comparison_id = '6dddd48b-8c22-4173-8445-0fd3375a9544'
  and city_slot = 'A';

update public.global_market_comparison_cities
set currency = 'CAD',
    median_sale_price = null,
    benchmark_sale_price = 1055300,
    avg_sale_price = null,
    median_monthly_rent = null,
    avg_monthly_rent = 2700,
    property_price_trend_pct = -5.6,
    property_price_trend_dir = 'down',
    rental_price_trend_pct = -2.9,
    rental_price_trend_dir = 'down',
    homes_sold = 1741,
    days_on_market = null,
    data_period = 'November 2026',
    market_overview = 'Metro Vancouver is a major coastal housing market spanning Vancouver and surrounding municipalities covered by Greater Vancouver REALTORS (GVR). In November 2026, GVR''s composite MLS HPI benchmark price was C$1,055,300 (-5.6% year over year) across 1,741 residential sales and 14,639 active listings; GVR reports property-type averages rather than a combined all-property average sale price. For the City of Vancouver, Rentals.ca and Urbanation reported an average asking rent across all property types of C$2,700 per month.',
    market_analysis = 'Metro Vancouver''s composite benchmark price fell 5.6% year over year and 0.6% month over month in November 2026, while total residential sales dropped 5.7% from November 2025 and active listings sat 25.4% above the ten-year seasonal average. In the City of Vancouver rental segment, average asking rent declined 2.9% year over year to C$2,700 per month, with one-bedroom apartments averaging C$2,338 and two-bedroom units averaging C$3,220.',
    investment_insights = 'Vancouver carries a higher composite benchmark price (C$1,055,300) and higher municipal average asking rent (C$2,700) than Toronto in November 2026, while higher inventory and easing rents point to softer near-term pricing power. Because GVR sales figures span Metro Vancouver whereas Rentals.ca asking rents reflect the City of Vancouver, investors should match municipal rent comps directly against local acquisition prices, strata or maintenance expenses, taxes and local financing terms.',
    updated_at = now()
where id = 'a3a06575-45f9-4bd7-aea4-9090bf91d423'
  and comparison_id = '6dddd48b-8c22-4173-8445-0fd3375a9544'
  and city_slot = 'B';


-- ----------------------------------------------------------------------------
-- 2. ISLAMABAD VS NEW DELHI (islamabad-vs-new-delhi-property-market)
-- ----------------------------------------------------------------------------
-- Evidence:
--   * Islamabad City A: Milkiyat listing guide (PKR 18M 2BR asking sale,
--     PKR 120,000 2BR asking rent); GharTrust / Patwari Zameen indices (+3% / +14%).
--   * New Delhi City B: Magicbricks 2-BHK sale page verified INR 1.13 Cr
--     (11,300,000) median and INR 1.27 Cr (12,700,000) average asking price;
--     RentNCR Oct 2026 verified INR 35,000 2-BHK median asking rent; Knight Frank
--     H1 2026 verified +18% YoY residential price growth.
--   * Previously stored avg_monthly_rent = 278000 on New Delhi has ZERO source
--     support in Magicbricks, RentNCR, or Knight Frank.
-- Fixes:
--   * Islamabad: Fix 'ovember 2026...' -> 'November 2026...' typo in data_period.
--   * New Delhi: Clear unsupported avg_monthly_rent -> NULL; align prose clearly
--     on 2-BHK listing scope vs Knight Frank macro price trend.

update public.global_market_comparison_cities
set data_period = 'November 2026 apartment listings; October 2026 house-price and rental trends',
    updated_at = now()
where id = '0358f503-154e-4c97-8e5d-74d7f393be17'
  and comparison_id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'
  and city_slot = 'A';

update public.global_market_comparison_cities
set median_sale_price = 11300000,
    avg_sale_price = 12700000,
    median_monthly_rent = 35000,
    avg_monthly_rent = null,
    currency = 'INR',
    property_price_trend_pct = 18,
    property_price_trend_dir = 'up',
    rental_price_trend_pct = 6.4,
    rental_price_trend_dir = 'up',
    market_overview = 'New Delhi is a major residential market within India''s National Capital Territory, where housing demand is anchored by government institutions, services employment, universities and transit connectivity. December 2026 Magicbricks listing data for two-bedroom apartments in New Delhi shows a median asking price of INR 11.3 million and an average asking price of INR 12.7 million. October 2026 RentNCR data shows a median monthly asking rent of INR 35,000 for two-bedroom apartments (no citywide all-property average monthly rent is reported in the dataset). These prices and rents are advertised listing indicators rather than completed deed transactions or contracted lease averages.',
    market_analysis = 'Asking prices and rents in New Delhi diverge sharply across neighbourhoods such as Dwarka, Rohini, Mayur Vihar, Saket, Vasant Kunj and Greater Kailash. Magicbricks two-bedroom apartment listings point to an INR 11.3 million median and INR 12.7 million average asking price, while RentNCR October 2026 data indicates median monthly asking rents of INR 19,000 (one-bedroom), INR 35,000 (two-bedroom) and INR 53,500 (three-bedroom). Separately, Knight Frank reported 18% year-on-year residential price growth in Delhi during H1 2026—a broader market index trend that applies citywide and should not be confused with wider Delhi NCR suburban figures.',
    updated_at = now()
where id = '2aed158f-4232-412f-bf6b-595d3267eedc'
  and comparison_id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'
  and city_slot = 'B';


-- ----------------------------------------------------------------------------
-- 3. LONDON VS BERLIN (london-vs-berlin-property-market)
-- ----------------------------------------------------------------------------
-- Evidence:
--   * ONS October 2026 PIPR bulletin: London average private rent GBP 2,338/mo in
--     September 2026 (+3.5% YoY).
--   * GREIX Q3 2026 (Mietervereinigung Berlin): Berlin average advertised net
--     cold rent EUR 15.80/m2 (+2.1% QoQ, +1.4% YoY); does NOT publish an average
--     total monthly rent of EUR 2,030.
-- Fixes:
--   * Clear stale canonical_url override.
--   * London: Move 2338 from median_monthly_rent -> avg_monthly_rent; set
--     median_monthly_rent NULL.
--   * Berlin: Clear unsupported avg_monthly_rent (2030) -> NULL and note that
--     GREIX reports per-m2 advertised net cold rent rather than citywide total.

update public.global_market_comparisons
set canonical_url = null,
    updated_at = now()
where id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'
  and slug = 'london-vs-berlin-property-market';

update public.global_market_comparison_cities
set median_monthly_rent = null,
    avg_monthly_rent = 2338,
    currency = 'GBP',
    rental_price_trend_pct = 3.5,
    rental_price_trend_dir = 'up',
    market_analysis = 'According to the Office for National Statistics (ONS Private Rent and House Prices bulletin), average private rent in London reached £2,338 per month in September 2026, representing 3.5% annual inflation over the 12 months to September 2026. The ONS measure reflects average private rents across the contracted rental stock rather than exclusively newly advertised listings. Inner London boroughs generally command materially higher rents than outer boroughs, making submarket selection essential when benchmarking yields or tenant affordability.',
    updated_at = now()
where id = '94f7152e-162b-4185-9875-d4cd0c461749'
  and comparison_id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'
  and city_slot = 'A';

update public.global_market_comparison_cities
set median_monthly_rent = null,
    avg_monthly_rent = null,
    currency = 'EUR',
    rental_price_trend_pct = 1.4,
    rental_price_trend_dir = 'up',
    market_analysis = 'The GREIX rental price index reported an average advertised net cold rent of €15.80 per square metre per month in Berlin during Q3 2026, reflecting a 2.1% quarterly increase and a 1.4% annual increase. GREIX publishes per-square-metre net cold asking rent rather than a single citywide total monthly rent figure, so total monthly rent is left unavailable rather than extrapolated from illustrative apartment sizes. These newly advertised lease figures differ sharply from Berlin''s 2026 official rent index (Mietspiegel), which reports a median net cold rent of €7.71 per square metre across existing regulated tenancies.',
    updated_at = now()
where id = '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'
  and comparison_id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'
  and city_slot = 'B';


-- ----------------------------------------------------------------------------
-- 4. TOLEDO VS CLEVELAND (toledo-vs-cleveland-property-market)
-- ----------------------------------------------------------------------------
-- Evidence:
--   * Apartment List November 2026 Rent Report (October 2026 rent data):
--     Toledo overall median rent $895 (1BR $664, 2BR $920, +1.9% YoY).
--     Cleveland overall median rent $1,018 (1BR $831, 2BR $1,036, -0.7% YoY).
-- Fixes:
--   * Set reporting_granularity = 'month' (for 'October 2026') and clear stale
--     canonical_url override.
--   * Move $895 and $1,018 from avg_monthly_rent -> median_monthly_rent and
--     clear avg_monthly_rent -> NULL.
--   * Replace Cleveland's duplicate market_analysis / investment_insights text
--     with distinct, evidence-grounded analysis referencing Apartment List data.

update public.global_market_comparisons
set reporting_granularity = 'month',
    canonical_url = null,
    updated_at = now()
where id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'
  and slug = 'toledo-vs-cleveland-property-market';

update public.global_market_comparison_cities
set median_monthly_rent = 895,
    avg_monthly_rent = null,
    currency = 'USD',
    rental_price_trend_pct = 1.9,
    rental_price_trend_dir = 'up',
    updated_at = now()
where id = 'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'
  and comparison_id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'
  and city_slot = 'A';

update public.global_market_comparison_cities
set median_monthly_rent = 1018,
    avg_monthly_rent = null,
    currency = 'USD',
    rental_price_trend_pct = -0.7,
    rental_price_trend_dir = 'down',
    market_analysis = 'Cleveland''s overall median rent declined 0.7% year over year to $1,018 per month as of October 2026, yet remained $123 per month higher than Toledo''s $895 median. The $205 monthly gap between one-bedroom apartments ($831) and two-bedroom units ($1,036) reflects a narrower bedroom premium than Toledo''s $256 spread, shaping relative value for solo renters versus multi-bedroom households. As citywide Apartment List medians, these figures indicate broad market positioning rather than submarket-specific asking rents.',
    investment_insights = 'Cleveland''s lower entry rent profile compared with larger U.S. metros may appeal to investors screening cash-flow-oriented residential markets, though the -0.7% annual rent softening highlights limited near-term pricing power. Underwriting returns at the asset level requires testing neighborhood-specific tenant demand, property condition, municipal tax rates, insurance, maintenance reserves, and vacancy alongside local acquisition pricing.',
    updated_at = now()
where id = 'b070da5a-afe3-46ee-98ad-9feca0d5884a'
  and comparison_id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'
  and city_slot = 'B';


-- ----------------------------------------------------------------------------
-- 5. SAN FRANCISCO VS MANHATTAN (san-francisco-vs-manhattan-property-market)
-- ----------------------------------------------------------------------------
-- Evidence:
--   * Redfin October 2026 San Francisco: Median sale price $1,663,843 (+18.8%
--     YoY), 1,480 homes sold, 15 days on market, 117.1% sale-to-list ratio.
--   * Redfin October 2026 Manhattan: Median sale price $1,299,096 (+3.5% YoY),
--     2,586 homes sold. However, structured days_on_market held 75 while prose
--     stated "approximately 77 days", and Upper Manhattan snippets showed 75 vs
--     77-102+ for Q4/borough without verbatim Redfin October 2026 borough DOM
--     access (Redfin blocks raw fetch). Setting Manhattan days_on_market = NULL
--     and removing the unverified "approximately 77 days" claim eliminates the
--     internal contradiction without guessing.
--   * Geographic scope: Clarify City and County of San Francisco vs Borough of
--     Manhattan (New York City) consistently across intro and both narratives.

update public.global_market_comparisons
set short_intro = 'San Francisco (City and County) and Manhattan (Borough of Manhattan, New York City) represent two of the highest-priced residential property markets in the United States. This comparison examines their October 2026 housing market performance using Redfin data, focusing on completed median sale prices, annual price growth, transaction volume and market dynamics.',
    canonical_url = null,
    updated_at = now()
where id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'
  and slug = 'san-francisco-vs-manhattan-property-market';

update public.global_market_comparison_cities
set market_overview = 'The City and County of San Francisco remains one of the United States'' highest-priced residential property markets. Redfin reported a median home sale price of $1,663,843 in October 2026, representing an 18.8% year-over-year increase across 1,480 completed home sales during the month. The reported sale price is a median of completed transactions rather than an average value or advertised asking price.',
    market_analysis = E'San Francisco''s October 2026 performance showed a markedly steeper annual price gain than the Borough of Manhattan (+18.8% vs. +3.5%). Redfin reported that homes sold in an average of 15 days over the three-month period ending October 2026, accompanied by a 117.1% sale-to-list price ratio, reflecting tight buyer competition across limited geographic supply.\n\nConcentrated technology and professional employment, geographic land constraints and neighborhood-level supply limits remain central price drivers, while high entry costs, financing conditions and local housing rules remain key underwriting factors. Past annual appreciation (+18.8%) should not be extrapolated as a guaranteed future return.',
    updated_at = now()
where id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'
  and comparison_id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'
  and city_slot = 'A';

update public.global_market_comparison_cities
set days_on_market = null,
    market_overview = 'The Borough of Manhattan in New York City is a dense, high-value residential property market anchored by global finance, commercial headquarters and cultural institutions. Redfin reported a median home sale price of $1,299,096 in October 2026, up 3.5% year over year across 2,586 completed sales during the month. This metric covers completed transactions across the borough and represents a median sale price rather than an average value or asking price.',
    market_analysis = E'Manhattan recorded far more moderate annual price growth (+3.5%) than the City and County of San Francisco (+18.8%) in October 2026. Because the exact borough-wide Redfin October 2026 average days-on-market figure could not be independently re-verified against primary Redfin archive data (previously mixed between 75 and 77 days), the structured marketing-period metric is left unavailable rather than estimated.\n\nManhattan''s housing stock relies heavily on co-operative apartments and condominiums alongside luxury developments, causing pricing and liquidity to diverge significantly by neighbourhood, building governance and unit condition. Buyers and investors must account for co-op/condo common charges, property taxes, board rules and submarket liquidity.',
    investment_insights = E'Manhattan gives investors exposure to an internationally recognized residential borough with deep transaction volume across co-operatives, condominiums and prime developments. Because October 2026 appreciation (+3.5% year over year) trailed San Francisco significantly and building-level carrying costs vary widely across the borough, underwriting requires building- and neighbourhood-level analysis rather than relying solely on borough-wide medians.\n\nKey risks include high acquisition costs, monthly maintenance or HOA fees, property taxes, financing terms and heterogeneous liquidity across property tiers.',
    updated_at = now()
where id = '308557a3-3832-4474-a31c-3600dde4c83b'
  and comparison_id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'
  and city_slot = 'B';

commit;
