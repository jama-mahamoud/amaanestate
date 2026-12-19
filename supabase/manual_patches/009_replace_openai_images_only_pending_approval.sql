-- ============================================================================
-- AMAAN ESTATE — PATCH 009 (PENDING EXPLICIT APPROVAL)
-- PRIORITY 3 ONLY: REPLACE ALL THIRD-PARTY images.openai.com REFERENCES
--                  WITH VERIFIED, DEPLOYED, LICENSED LOCAL ASSETS
-- ============================================================================
-- DO NOT EXECUTE AUTOMATICALLY.
-- Review and run manually in Supabase SQL Editor ONLY after approval.
--
-- WHY THIS FILE EXISTS (vs Patches 005 & 006):
--   1. Live production audit confirmed 40 occurrences (12 unique URLs) of
--      images.openai.com across 17 public pages (6 articles, 4 global market
--      reports + 4 country pages inheriting them, 3 comparison pages).
--   2. Every target image below ALREADY exists in public/images/ AND returns
--      HTTP 200 on https://www.amaanestate.com, with documented Wikimedia
--      Commons creators, commercial-compatible licenses, and alt text in
--      src/lib/imageAttribution.ts.
--   3. BUG FIX vs Patch 006:
--      public.global_market_comparisons.social_image and
--      public.global_market_comparison_cities.image_url have PostgreSQL CHECK
--      constraints requiring `~* '^https://'`
--      (see supabase/migrations/20261125010000_create_global_market_comparisons.sql).
--      Patch 006 writes relative `/images/...` paths to those columns, which
--      would abort with CHECK violation (23514). Patch 009 uses canonical
--      `https://www.amaanestate.com/images/markets/...` URLs there so it
--      passes the existing schema constraint cleanly without altering DDL.
--
-- SAFETY GUARANTEES:
--   * Image & alt-text fields ONLY — zero changes to article prose/content,
--     titles, slugs, excerpts, authors, categories, prices, currencies, or
--     publication timestamps.
--   * Wrapped in a single BEGIN ... COMMIT transaction with post-update
--     verification asserting zero remaining images.openai.com / oaidalleapi
--     URLs in the remediated tables.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY PRE-FLIGHT DIAGNOSTICS
-- ----------------------------------------------------------------------------
select 'articles' as tbl, id, slug, featured_image
from public.articles
where featured_image ~* '(images\.openai\.com|oaidalleapi)'
   or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
order by slug;

select 'global_markets' as tbl, id, slug, cover_image, social_image
from public.global_markets
where cover_image ~* '(images\.openai\.com|oaidalleapi)'
   or social_image ~* '(images\.openai\.com|oaidalleapi)'
order by slug;

select 'global_market_comparisons' as tbl, id, slug, social_image
from public.global_market_comparisons
where social_image ~* '(images\.openai\.com|oaidalleapi)'
order by slug;

select 'global_market_comparison_cities' as tbl, id, comparison_id, city_slot, city_name, image_url
from public.global_market_comparison_cities
where image_url ~* '(images\.openai\.com|oaidalleapi)'
order by comparison_id, city_slot;

-- ----------------------------------------------------------------------------
-- SECTION B: TRANSACTIONAL IMAGE-ONLY REMEDIATION
-- ----------------------------------------------------------------------------
begin;

-- 1. Six Batch-2 articles (verified HTTP 200 on https://www.amaanestate.com)
update public.articles
set
  featured_image = '/images/articles/pestana-cr7-paris-hotel-2027.jpg',
  featured_image_alt = 'Contemporary commercial and mixed-use buildings along the Paris Rive Gauche district near Gare d''Austerlitz, Paris',
  gallery_images = '[]'::jsonb,
  updated_at = now()
where id = '01da9bb3-9663-42ef-bc6c-17332800a7fc';

update public.articles
set
  featured_image = '/images/articles/somali-region-cluster-development.jpg',
  featured_image_alt = 'Dhismayaal ganacsi iyo waddooyin magaalo oo ku yaalla Jigjiga, Deegaanka Soomaalida ee Itoobiya',
  gallery_images = '[]'::jsonb,
  updated_at = now()
where id = '9da08072-87bd-4466-9b44-e3307ca4d818';

update public.articles
set
  featured_image = '/images/articles/amaanestate-global-research-platform.jpg',
  featured_image_alt = 'Singapore Marina Bay waterfront and commercial skyline illuminated at dusk',
  gallery_images = '[]'::jsonb,
  updated_at = now()
where id = '91b71e17-211b-4b49-aafb-6389faa6fc1b';

update public.articles
set
  featured_image = '/images/articles/ethiopia-regional-rental-cities-2026.jpg',
  featured_image_alt = 'Panoramic hillside view across low-rise residential neighborhoods in Mekelle, Ethiopia',
  gallery_images = '[]'::jsonb,
  updated_at = now()
where id = 'a866a75b-ce64-4720-a937-9dfacdda65eb';

update public.articles
set
  featured_image = '/images/articles/london-zone1-luxury-flat-oversupply-2026.jpg',
  featured_image_alt = 'High-rise residential apartment towers and regenerated Battersea Power Station corridor in Nine Elms along the River Thames, London',
  gallery_images = '["/images/articles/london-luxury-flats-gallery-vauxhall.jpg","/images/articles/london-luxury-flats-gallery-south-quay.jpg"]'::jsonb,
  updated_at = now()
where id = '04e24f67-cb7f-43ad-8d24-f1da9e69d57b';

update public.articles
set
  featured_image = '/images/articles/toronto-vs-washington-dc-detached-homes-2026.jpg',
  featured_image_alt = 'Historic brick residential rowhouses along 22nd Street NW in Washington, D.C.',
  gallery_images = '["/images/articles/toronto-dc-gallery-cabbagetown-toronto.jpg","/images/articles/toronto-dc-gallery-washington-dc.jpg"]'::jsonb,
  updated_at = now()
where id = 'c880ed66-f505-4185-880f-c90dc0d1f93a';

-- 2. Four published global_markets reports
-- (Note: /global-markets/{country} directory pages inherit these images automatically.)
update public.global_markets
set
  cover_image = '/images/markets/china-urban-residential-skyline.jpg',
  social_image = '/images/markets/china-urban-residential-skyline.jpg',
  cover_image_alt = 'Shanghai Lujiazui high-rise urban skyline at sunset across the Huangpu River in China',
  social_image_alt = 'Shanghai Lujiazui high-rise urban skyline at sunset across the Huangpu River in China',
  updated_at = now()
where id = 'c42ab170-0d36-4f24-87d4-ec0d462d9aaa';

update public.global_markets
set
  cover_image = '/images/markets/addis-ababa-urban-skyline.jpg',
  social_image = '/images/markets/addis-ababa-urban-skyline.jpg',
  cover_image_alt = 'Addis Ababa urban skyline with mid-rise and high-rise residential and commercial buildings in Ethiopia',
  social_image_alt = 'Addis Ababa urban skyline with mid-rise and high-rise residential and commercial buildings in Ethiopia',
  updated_at = now()
where id = 'c665ad2f-706e-4860-b858-b2ca13c90441';

update public.global_markets
set
  cover_image = '/images/markets/tokyo-residential-skyline.jpg',
  social_image = '/images/markets/tokyo-residential-skyline.jpg',
  cover_image_alt = 'Central Tokyo urban and residential skyline viewed from the Tokyo Metropolitan Government Building in Shinjuku, Japan',
  social_image_alt = 'Central Tokyo urban and residential skyline viewed from the Tokyo Metropolitan Government Building in Shinjuku, Japan',
  updated_at = now()
where id = '291ec437-5904-4bc8-bce8-18b323447f34';

update public.global_markets
set
  cover_image = '/images/markets/uk-residential-housing.jpg',
  social_image = '/images/markets/uk-residential-housing.jpg',
  cover_image_alt = 'Traditional stone residential row houses along a street in Edinburgh, United Kingdom',
  social_image_alt = 'Traditional stone residential row houses along a street in Edinburgh, United Kingdom',
  updated_at = now()
where id = 'c3e456ae-4f75-4a7d-8a68-e16579a0e081';

-- 3. Five global_market_comparisons & 10 city cards
-- Canonical https://www.amaanestate.com/images/... URLs satisfy CHECK (~* '^https://')
-- while serving the verified local production assets directly.

-- Comparison 1: toronto-vs-vancouver-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/toronto-waterfront-skyline.jpg',
  social_image_alt = 'High-rise residential condominium towers along York Quay on the Toronto Harbourfront waterfront, Ontario',
  updated_at = now()
where id = '6dddd48b-8c22-4173-8445-0fd3375a9544';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/toronto-waterfront-skyline.jpg',
  image_alt = 'High-rise residential condominium towers along York Quay on the Toronto Harbourfront waterfront, Ontario',
  updated_at = now()
where id = 'e23a22d4-729c-432b-b156-fbd59abefd76'
  and comparison_id = '6dddd48b-8c22-4173-8445-0fd3375a9544'
  and city_slot = 'A';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/vancouver-coal-harbour-skyline.jpg',
  image_alt = 'Vancouver downtown residential and commercial skyline across the waterfront with the North Shore mountains behind',
  updated_at = now()
where id = 'a3a06575-45f9-4bd7-aea4-9090bf91d423'
  and comparison_id = '6dddd48b-8c22-4173-8445-0fd3375a9544'
  and city_slot = 'B';

-- Comparison 2: islamabad-vs-new-delhi-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/islamabad-residential-sector.jpg',
  social_image_alt = 'Centaurus residential and mixed-use high-rise towers in Islamabad, Pakistan',
  updated_at = now()
where id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/islamabad-residential-sector.jpg',
  image_alt = 'Centaurus residential and mixed-use high-rise towers in Islamabad, Pakistan',
  updated_at = now()
where id = '0358f503-154e-4c97-8e5d-74d7f393be17'
  and comparison_id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'
  and city_slot = 'A';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/new-delhi-residential-neighbourhood.jpg',
  image_alt = 'Aerial view of mid-rise residential apartment blocks and streets in Dwarka, New Delhi, India',
  updated_at = now()
where id = '2aed158f-4232-412f-bf6b-595d3267eedc'
  and comparison_id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'
  and city_slot = 'B';

-- Comparison 3: london-vs-berlin-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/london-residential-streets.jpg',
  social_image_alt = 'Residential townhouse and garden street along Kensington Palace Gardens in London, United Kingdom',
  updated_at = now()
where id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/london-residential-streets.jpg',
  image_alt = 'Residential townhouse and garden street along Kensington Palace Gardens in London, United Kingdom',
  updated_at = now()
where id = '94f7152e-162b-4185-9875-d4cd0c461749'
  and comparison_id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'
  and city_slot = 'A';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/berlin-residential-quarter.jpg',
  image_alt = 'Multi-family corner residential apartment building in Prenzlauer Berg, Berlin, Germany',
  updated_at = now()
where id = '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'
  and comparison_id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'
  and city_slot = 'B';

-- Comparison 4: toledo-vs-cleveland-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/toledo-ohio-residential.jpg',
  social_image_alt = 'Toledo, Ohio downtown waterfront skyline viewed across the Maumee River',
  updated_at = now()
where id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/toledo-ohio-residential.jpg',
  image_alt = 'Toledo, Ohio downtown waterfront skyline viewed across the Maumee River',
  updated_at = now()
where id = 'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'
  and comparison_id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'
  and city_slot = 'A';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/cleveland-ohio-residential.jpg',
  image_alt = 'Cleveland, Ohio downtown skyline photographed at sunrise',
  updated_at = now()
where id = 'b070da5a-afe3-46ee-98ad-9feca0d5884a'
  and comparison_id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'
  and city_slot = 'B';

-- Comparison 5: san-francisco-vs-manhattan-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg',
  social_image_alt = 'Lower Manhattan skyline viewed across the harbor from Liberty Island, New York City',
  updated_at = now()
where id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/san-francisco-residential-hills.jpg',
  image_alt = 'Victorian Painted Ladies residential row houses facing Alamo Square park in San Francisco, California',
  updated_at = now()
where id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'
  and comparison_id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'
  and city_slot = 'A';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg',
  image_alt = 'Lower Manhattan skyline viewed across the harbor from Liberty Island, New York City',
  updated_at = now()
where id = '308557a3-3832-4474-a31c-3600dde4c83b'
  and comparison_id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'
  and city_slot = 'B';

-- 4. Atomic post-update assertion: zero images.openai.com / oaidalleapi URLs remain
do $$
declare
  v_rem_articles integer;
  v_rem_gm integer;
  v_rem_cmp integer;
  v_rem_cities integer;
begin
  select count(*) into v_rem_articles
  from public.articles
  where featured_image ~* '(images\.openai\.com|oaidalleapi)'
     or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)';

  select count(*) into v_rem_gm
  from public.global_markets
  where cover_image ~* '(images\.openai\.com|oaidalleapi)'
     or social_image ~* '(images\.openai\.com|oaidalleapi)';

  select count(*) into v_rem_cmp
  from public.global_market_comparisons
  where social_image ~* '(images\.openai\.com|oaidalleapi)';

  select count(*) into v_rem_cities
  from public.global_market_comparison_cities
  where image_url ~* '(images\.openai\.com|oaidalleapi)';

  if (v_rem_articles + v_rem_gm + v_rem_cmp + v_rem_cities) > 0 then
    raise exception 'Patch 009 aborted: remaining OpenAI image URLs (articles=%, global_markets=%, comparisons=%, cities=%).',
      v_rem_articles, v_rem_gm, v_rem_cmp, v_rem_cities;
  end if;
end $$;

commit;
