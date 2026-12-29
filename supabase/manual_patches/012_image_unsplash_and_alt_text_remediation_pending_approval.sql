-- =============================================================================
-- AMAAN ESTATE — PATCH 012: THREE IMAGE & ALT-TEXT REMEDIATION TASKS
-- Status: PENDING MANUAL APPROVAL & EXECUTION (NOT EXECUTED BY AGENT)
-- Target Supabase Project: tfxcpdutvwjngusexvua
-- Production Site: https://www.amaanestate.com
--
-- Scope (STRICTLY THREE TASKS — NO OTHER CHANGES):
--   1. Replace unattributed external Unsplash URL in Dubai football article
--      gallery_images[0] with already-deployed local Dubai waterfront image:
--      https://www.amaanestate.com/images/articles/dubai-real-estate-strategy-2033-dld.jpg
--      (Verified HTTP 200 image/jpeg, 148,604 bytes on 2026-12-29.)
--   2. Correct seven inaccurate alt descriptions across 7 DB rows (8 columns):
--      - global_market_comparisons: san-francisco-vs-manhattan-property-market (social_image_alt)
--      - global_market_comparison_cities: San Francisco, Islamabad, New Delhi, London, Berlin (image_alt)
--      - global_markets: uk-housing-market-... (cover_image_alt & social_image_alt)
--   3. Populate all 20 missing published-article featured_image_alt values
--      (strictly guarded so non-empty alt text is never overwritten).
--
-- NOT modified:
--   - Article titles, bodies, excerpts, authors, slugs, status, SEO fields,
--     featured_image, og_image, or gallery_images[1]
--   - Market statistics, comparison prices, or unrelated records
--   - media table (orphaned row de6467f9-612d-4725-8e40-b7a5da6c4932 is left intact;
--     do not delete unless you separately clean unreferenced media library items)
-- =============================================================================

-- =============================================================================
-- SECTION A — READ-ONLY PRE-FLIGHT BACKUP (RUN FIRST & SAVE JSON OUTPUT)
-- =============================================================================
SELECT jsonb_pretty(jsonb_build_object(
  'exported_at', now(),
  'dubai_article', (
    SELECT to_jsonb(t)
    FROM (
      SELECT id, slug, featured_image, og_image, gallery_images, updated_at
      FROM public.articles
      WHERE id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
    ) t
  ),
  'global_market_comparisons', COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id)
    FROM (
      SELECT id, slug, social_image, social_image_alt, updated_at
      FROM public.global_market_comparisons
      WHERE id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
    ) t
  ), '[]'::jsonb),
  'global_market_comparison_cities', COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id)
    FROM (
      SELECT id, comparison_id, city_slot, city_name, image_url, image_alt, updated_at
      FROM public.global_market_comparison_cities
      WHERE id IN (
        'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid,
        '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid,
        '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid,
        '94f7152e-162b-4185-9875-d4cd0c461749'::uuid,
        '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid
      )
    ) t
  ), '[]'::jsonb),
  'global_markets', COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id)
    FROM (
      SELECT id, slug, cover_image, cover_image_alt, social_image, social_image_alt, updated_at
      FROM public.global_markets
      WHERE id = 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid
    ) t
  ), '[]'::jsonb),
  'articles_missing_alt', COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.slug)
    FROM (
      SELECT id, slug, featured_image, featured_image_alt, updated_at
      FROM public.articles
      WHERE id IN (
        '253cf1f6-1918-456c-a22c-512e87481bea'::uuid,
        'fcbf39c6-ad58-4e37-8bf7-844e208cfef2'::uuid,
        '247251f9-1c80-4f80-a60b-f76785ae4502'::uuid,
        '9f0d6acd-07b4-4ac6-a6e2-a74a6a8b3fd9'::uuid,
        '4ed2fd49-8ef7-45fe-a0f3-8880e12c723b'::uuid,
        '0f0a3ede-889d-4ec2-b4a2-9c7ec90ae5fd'::uuid,
        '806ac125-9228-4d06-b9a0-e52c882d387c'::uuid,
        'b0ccf936-fbdf-4bc2-9756-a18ea98c1cf5'::uuid,
        '5b425abd-54af-442a-a393-a5c126683153'::uuid,
        'b590df04-44ec-4e53-a8c1-22109397f818'::uuid,
        'd628cab3-814a-4d26-be61-5c1d54328987'::uuid,
        '2a2bd395-7e87-4845-a4ab-de9c1066f5ed'::uuid,
        '7c01b3ad-2ad7-496b-8486-8977f27de4a7'::uuid,
        '17a1d6e3-d320-490b-9b1c-7912bf6983f9'::uuid,
        'bd58baec-ad59-48e9-94ac-936b6ad03004'::uuid,
        '2c032fc8-01ad-4bf7-96b7-451b5614fc60'::uuid,
        '023c5ae7-5e02-4aa0-a21b-088d6eb82906'::uuid,
        '6ab3cdda-1bf2-4b65-be2b-80ecbcab68fb'::uuid,
        'fc41d4bd-ab46-4beb-be18-bf2eec068294'::uuid,
        'b73088ca-373e-4608-8e2c-69ab55cfe825'::uuid
      )
    ) t
  ), '[]'::jsonb)
)) AS patch_012_backup_json;


-- =============================================================================
-- SECTION B — TRANSACTIONAL, GUARDED REMEDIATION UPDATE
-- =============================================================================
BEGIN;

DO $$
DECLARE
  v_old_unsplash constant text := 'https://images.unsplash.com/photo-1546412414-8035e1776c9a?q=80&w=870&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D';
  v_new_dubai    constant text := 'https://www.amaanestate.com/images/articles/dubai-real-estate-strategy-2033-dld.jpg';
  v_dubai_gal    jsonb;
  v_dubai_hits   integer;
  v_count        integer;
  v_missing_cnt  integer;
BEGIN
  -- ---------------------------------------------------------------------------
  -- PRE-FLIGHT GUARD 1: Confirm Task 1 Dubai football article matches snapshot
  -- ---------------------------------------------------------------------------
  SELECT gallery_images INTO v_dubai_gal
  FROM public.articles
  WHERE id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
    AND slug = 'football-stars-buying-property-in-dubai-inside-the-luxury-homes-trend'
  FOR UPDATE;

  IF v_dubai_gal IS NULL THEN
    RAISE EXCEPTION 'Pre-flight failed: Dubai football article not found.';
  END IF;
  IF jsonb_array_length(v_dubai_gal) <> 2 THEN
    RAISE EXCEPTION 'Pre-flight failed: Expected 2 gallery images on Dubai article, got %.', jsonb_array_length(v_dubai_gal);
  END IF;
  IF (v_dubai_gal->>0) IS DISTINCT FROM v_old_unsplash THEN
    RAISE EXCEPTION 'Pre-flight failed: Dubai gallery_images[0] has drifted from expected Unsplash URL.';
  END IF;
  IF (v_dubai_gal->>1) IS DISTINCT FROM 'https://www.amaanestate.com/images/articles/dubai-al-barari-villa.jpg' THEN
    RAISE EXCEPTION 'Pre-flight failed: Dubai gallery_images[1] has drifted from expected Al Barari URL.';
  END IF;

  -- ---------------------------------------------------------------------------
  -- PRE-FLIGHT GUARD 2: Confirm all 7 Task 2 target rows exist with expected URLs
  -- ---------------------------------------------------------------------------
  IF NOT EXISTS (
    SELECT 1 FROM public.global_market_comparisons
    WHERE id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
      AND slug = 'san-francisco-vs-manhattan-property-market'
      AND social_image = 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg'
  ) THEN
    RAISE EXCEPTION 'Pre-flight failed: global_market_comparisons SF vs Manhattan row missing or drifted.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.global_market_comparison_cities
  WHERE (id, image_url) IN (
    ('f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid, 'https://www.amaanestate.com/images/markets/san-francisco-residential-hills.jpg'),
    ('0358f503-154e-4c97-8e5d-74d7f393be17'::uuid, 'https://www.amaanestate.com/images/markets/islamabad-residential-sector.jpg'),
    ('2aed158f-4232-412f-bf6b-595d3267eedc'::uuid, 'https://www.amaanestate.com/images/markets/new-delhi-residential-neighbourhood.jpg'),
    ('94f7152e-162b-4185-9875-d4cd0c461749'::uuid, 'https://www.amaanestate.com/images/markets/london-residential-streets.jpg'),
    ('0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid, 'https://www.amaanestate.com/images/markets/berlin-residential-quarter.jpg')
  );
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Pre-flight failed: Expected 5 matching comparison city rows, got %.', v_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.global_markets
    WHERE id = 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid
      AND slug = 'uk-housing-market-house-prices-rental-growth-and-investment-outlook-2026'
      AND cover_image = 'https://www.amaanestate.com/images/markets/uk-residential-housing.jpg'
      AND social_image = 'https://www.amaanestate.com/images/markets/uk-residential-housing.jpg'
  ) THEN
    RAISE EXCEPTION 'Pre-flight failed: global_markets UK row missing or drifted.';
  END IF;

  -- ---------------------------------------------------------------------------
  -- PRE-FLIGHT GUARD 3: Confirm exactly 20 published articles missing alt
  -- ---------------------------------------------------------------------------
  SELECT count(*) INTO v_missing_cnt
  FROM public.articles
  WHERE status = 'published'
    AND coalesce(btrim(featured_image_alt), '') = '';
  IF v_missing_cnt <> 20 THEN
    RAISE EXCEPTION 'Pre-flight failed: Expected exactly 20 published articles missing featured_image_alt, got %.', v_missing_cnt;
  END IF;

  -- ---------------------------------------------------------------------------
  -- TASK 1 UPDATE: Replace Unsplash URL in Dubai football article gallery[0]
  -- ---------------------------------------------------------------------------
  UPDATE public.articles
  SET gallery_images = jsonb_set(gallery_images, '{0}', to_jsonb(v_new_dubai), false),
      updated_at = now()
  WHERE id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
    AND (gallery_images->>0) = v_old_unsplash;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Task 1 failed: Expected 1 article updated, got %.', v_count;
  END IF;

  -- ---------------------------------------------------------------------------
  -- TASK 2 UPDATES: Correct 7 inaccurate alt records (7 rows / 8 column values)
  -- ---------------------------------------------------------------------------
  UPDATE public.global_market_comparisons
  SET social_image_alt = 'Lower Manhattan skyline viewed across the harbor under a clear blue sky, featuring One World Trade Center and waterfront towers.',
      updated_at = now()
  WHERE id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
    AND social_image = 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Task 2.1 failed: Expected 1 comparison row updated, got %.', v_count;
  END IF;

  WITH updates(id, expected_url, new_alt) AS (
    VALUES
      ('f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid, 'https://www.amaanestate.com/images/markets/san-francisco-residential-hills.jpg',
       'Colorful Victorian Painted Ladies row houses lining a hillside street beside the grassy slope of Alamo Square park in San Francisco.'),
      ('0358f503-154e-4c97-8e5d-74d7f393be17'::uuid, 'https://www.amaanestate.com/images/markets/islamabad-residential-sector.jpg',
       'Three high-rise residential and mixed-use towers of the Centaurus complex above a curved podium against a dusk sky in Islamabad.'),
      ('2aed158f-4232-412f-bf6b-595d3267eedc'::uuid, 'https://www.amaanestate.com/images/markets/new-delhi-residential-neighbourhood.jpg',
       'Aerial view of mid-rise residential apartment blocks, tree-lined avenues, and green plots in Dwarka, New Delhi, India.'),
      ('94f7152e-162b-4185-9875-d4cd0c461749'::uuid, 'https://www.amaanestate.com/images/markets/london-residential-streets.jpg',
       'Cream stucco-fronted residential townhouse behind mature trees, black wrought-iron railings, and a flagpole on Kensington Palace Gardens in London.'),
      ('0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid, 'https://www.amaanestate.com/images/markets/berlin-residential-quarter.jpg',
       'Five-story historic pale-yellow corner apartment building with balconies, street trees, and a ground-floor pharmacy in Prenzlauer Berg, Berlin.')
  )
  UPDATE public.global_market_comparison_cities c
  SET image_alt = u.new_alt,
      updated_at = now()
  FROM updates u
  WHERE c.id = u.id
    AND c.image_url = u.expected_url;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Task 2.2-2.6 failed: Expected 5 comparison city rows updated, got %.', v_count;
  END IF;

  UPDATE public.global_markets
  SET cover_image_alt = 'Traditional stone row houses with crow-stepped gables, white sash windows, and slate roofs under a clear blue sky in Edinburgh, United Kingdom.',
      social_image_alt = 'Traditional stone row houses with crow-stepped gables, white sash windows, and slate roofs under a clear blue sky in Edinburgh, United Kingdom.',
      updated_at = now()
  WHERE id = 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid
    AND cover_image = 'https://www.amaanestate.com/images/markets/uk-residential-housing.jpg'
    AND social_image = 'https://www.amaanestate.com/images/markets/uk-residential-housing.jpg';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Task 2.7 failed: Expected 1 global_markets row updated, got %.', v_count;
  END IF;

  -- ---------------------------------------------------------------------------
  -- TASK 3 UPDATES: Populate 20 missing published-article featured_image_alt
  -- ---------------------------------------------------------------------------
  WITH alt_updates(id, expected_slug, expected_image, new_alt) AS (
    VALUES
      ('253cf1f6-1918-456c-a22c-512e87481bea'::uuid, 'adaptive-reuse-industrial-silos-cultural-commons', '/images/articles/adaptive-reuse-industrial-silos.jpg',
       'Converted concrete industrial grain silos with geometric glass window openings beside a waterfront pedestrian promenade and moored boats.'),
      ('fcbf39c6-ad58-4e37-8bf7-844e208cfef2'::uuid, 'biophilic-high-rise-sky-gardens-urban-microclimate', '/images/articles/biophilic-high-rise-sky-gardens.jpg',
       'Timber-clad high-rise tower at dusk featuring stepped planted terraces, an illuminated central atrium, and a street-level tram corridor.'),
      ('247251f9-1c80-4f80-a60b-f76785ae4502'::uuid, 'brown-discount-commercial-office-retrofit-yields', '/images/articles/brown-discount-commercial-retrofit-yields.jpg',
       'Historic sandstone arched building combined with a modern glass rear wing and landscaped rooftop terraces along a tree-lined tram street.'),
      ('9f0d6acd-07b4-4ac6-a6e2-a74a6a8b3fd9'::uuid, 'build-to-rent-multifamily-underwriting-global-cities', '/images/articles/build-to-rent-multifamily-underwriting.jpg',
       'Mid-rise brick and timber apartment building with planted balconies beside a landscaped pedestrian and cycling greenway.'),
      ('4ed2fd49-8ef7-45fe-a0f3-8880e12c723b'::uuid, 'circadian-lighting-acoustic-residential-interior-design', '/images/articles/circadian-lighting-acoustic-home-design.jpg',
       'Sunlit living and dining room with slatted oak acoustic ceiling, warm cove lighting, linen curtains, and built-in wood shelving.'),
      ('0f0a3ede-889d-4ec2-b4a2-9c7ec90ae5fd'::uuid, 'data-center-real-estate-power-land-underwriting', '/images/articles/data-center-power-land-real-estate.jpg',
       'Low-slung concrete and louvered glass technology campus topped with solar arrays, surrounded by native grasses, walkways, and a retention pond.'),
      ('806ac125-9228-4d06-b9a0-e52c882d387c'::uuid, 'deep-energy-heritage-townhouse-retrofit-guide', '/images/articles/deep-energy-heritage-townhouse-retrofit.jpg',
       'Renovated heritage townhouse interior featuring deep-set dark sash windows, lime-plastered walls, exposed brickwork, herringbone parquet, and a fireplace.'),
      ('b0ccf936-fbdf-4bc2-9756-a18ea98c1cf5'::uuid, 'digital-twin-lidar-robotics-construction-productivity', '/images/articles/digital-twin-lidar-construction-productivity.jpg',
       'Construction engineers reviewing a 3D structural model on a site monitor beside workers operating a tripod-mounted laser scanner inside a steel frame.'),
      ('5b425abd-54af-442a-a393-a5c126683153'::uuid, 'eu-construction-products-regulation-2024-digital-product-passports', '/images/articles/eu-construction-products-regulation-dpp.jpg',
       'Precast concrete manufacturing yard organized with rows of labeled beams, wall panels, storage silos, a red gantry crane, and two inspecting engineers.'),
      ('b590df04-44ec-4e53-a8c1-22109397f818'::uuid, 'geopolymer-low-carbon-concrete-site-trials', '/images/articles/geopolymer-low-carbon-concrete-trials.jpg',
       'Covered concrete colonnade supported by cylindrical columns beside a glass-walled materials testing laboratory where researchers examine samples.'),
      ('d628cab3-814a-4d26-be61-5c1d54328987'::uuid, 'hybrid-mass-timber-high-rise-seismic-standards', '/images/articles/hybrid-mass-timber-seismic-engineering.jpg',
       'Multi-story cross-laminated timber building frame under construction with diagonal steel seismic bracing and a crane lifting a roof panel.'),
      ('2a2bd395-7e87-4845-a4ab-de9c1066f5ed'::uuid, 'passive-cooling-travertine-courtyard-residences', '/images/articles/courtyard-residences-tactile-lime-plaster.jpg',
       'Warm living room with lime-plastered walls, travertine fireplace, timber ceiling beams, and folding glass doors opening to a planted stone courtyard.'),
      ('7c01b3ad-2ad7-496b-8486-8977f27de4a7'::uuid, 'prefabricated-facade-overcladding-occupied-retrofits', '/images/articles/prefabricated-facade-overcladding-retrofits.jpg',
       'Mobile crane hoisting a prefabricated dark-framed window panel onto an existing brick apartment block alongside newly installed timber cladding.'),
      ('17a1d6e3-d320-490b-9b1c-7912bf6983f9'::uuid, 'rammed-earth-thermal-mass-arid-architecture', '/images/articles/rammed-earth-arid-climate-architecture.jpg',
       'Low-rise rammed-earth courtyard complex with arched colonnades, perforated screen walls, a central reflecting pool, and desert palms against arid hills.'),
      ('bd58baec-ad59-48e9-94ac-936b6ad03004'::uuid, 'reit-debt-maturities-refinancing-cycles', '/images/articles/reit-debt-maturities-balance-sheets.jpg',
       'Illuminated Hong Kong financial district skyline viewed across Victoria Harbour at twilight with ferry boats on the water and mountain peaks behind.'),
      ('2c032fc8-01ad-4bf7-96b7-451b5614fc60'::uuid, 'small-space-urban-apartment-joinery-solutions', '/images/articles/small-space-urban-apartment-joinery.jpg',
       'Compact daylight-filled apartment featuring a full-wall pale oak storage system, recessed desk niche, sliding bedroom door, and tall black-framed windows.'),
      ('023c5ae7-5e02-4aa0-a21b-088d6eb82906'::uuid, 'smart-grid-home-batteries-residential-roi', '/images/articles/home-battery-microgrids-heat-pump-roi.jpg',
       'Modern timber-clad coastal home at sunset with a dark standing-seam solar roof and an exterior air-source heat pump unit on a concrete pad.'),
      ('6ab3cdda-1bf2-4b65-be2b-80ecbcab68fb'::uuid, 'sponge-city-coastal-urban-design-resilience', '/images/articles/sponge-city-coastal-urban-design.jpg',
       'Urban waterfront park integrating sunken vegetated tidal wetlands, curved boardwalks, timber shade pavilions, and mid-rise brick residential buildings.'),
      ('fc41d4bd-ab46-4beb-be18-bf2eec068294'::uuid, 'travertine-climate-responsive-civic-pavilions', '/images/articles/travertine-climate-responsive-pavilions.jpg',
       'Single-story travertine and glass civic pavilion with a wide overhanging roof reflecting in a calm shallow pool at sunset.'),
      ('b73088ca-373e-4608-8e2c-69ab55cfe825'::uuid, 'volumetric-modular-prefabrication-economics', '/images/articles/volumetric-modular-prefabrication-economics.jpg',
       'Carpenters assembling timber-framed modular housing units with installed windows on steel assembly-line tracks inside an industrial factory hall.')
  )
  UPDATE public.articles a
  SET featured_image_alt = u.new_alt,
      updated_at = now()
  FROM alt_updates u
  WHERE a.id = u.id
    AND a.slug = u.expected_slug
    AND a.status = 'published'
    AND a.featured_image = u.expected_image
    AND coalesce(btrim(a.featured_image_alt), '') = '';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 20 THEN
    RAISE EXCEPTION 'Task 3 failed: Expected 20 articles updated, got %.', v_count;
  END IF;

  -- ---------------------------------------------------------------------------
  -- IN-TRANSACTION POST-CHECKS (ROLLS BACK EVERYTHING ON ANY FAILURE)
  -- ---------------------------------------------------------------------------
  SELECT count(*) INTO v_dubai_hits
  FROM public.articles
  WHERE id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
    AND (
      coalesce(featured_image, '') LIKE '%1546412414-8035e1776c9a%'
      OR coalesce(og_image, '') LIKE '%1546412414-8035e1776c9a%'
      OR coalesce(gallery_images::text, '') LIKE '%1546412414-8035e1776c9a%'
      OR coalesce(content, '') LIKE '%1546412414-8035e1776c9a%'
    );
  IF v_dubai_hits <> 0 THEN
    RAISE EXCEPTION 'Post-check failed: Old Unsplash URL still referenced in Dubai article.';
  END IF;

  SELECT gallery_images INTO v_dubai_gal
  FROM public.articles
  WHERE id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid;
  IF (v_dubai_gal->>0) IS DISTINCT FROM v_new_dubai
     OR (v_dubai_gal->>1) IS DISTINCT FROM 'https://www.amaanestate.com/images/articles/dubai-al-barari-villa.jpg' THEN
    RAISE EXCEPTION 'Post-check failed: Dubai gallery_images final values unexpected.';
  END IF;

  SELECT count(*) INTO v_missing_cnt
  FROM public.articles
  WHERE status = 'published'
    AND coalesce(btrim(featured_image_alt), '') = '';
  IF v_missing_cnt <> 0 THEN
    RAISE EXCEPTION 'Post-check failed: % published articles still missing featured_image_alt.', v_missing_cnt;
  END IF;

  RAISE NOTICE 'Patch 012 post-checks PASSED: 1 Dubai gallery URL replaced, 7 alt records (8 columns) corrected, 20 featured_image_alt populated.';
END $$;

COMMIT;


-- =============================================================================
-- SECTION C — READ-ONLY POST-EXECUTION VERIFICATION QUERIES
-- =============================================================================
SELECT 'dubai_unsplash_remaining' AS check_name, count(*) AS actual, 0 AS expected
FROM public.articles
WHERE id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
  AND (
    coalesce(featured_image, '') LIKE '%1546412414-8035e1776c9a%'
    OR coalesce(og_image, '') LIKE '%1546412414-8035e1776c9a%'
    OR coalesce(gallery_images::text, '') LIKE '%1546412414-8035e1776c9a%'
    OR coalesce(content, '') LIKE '%1546412414-8035e1776c9a%'
  )
UNION ALL
SELECT 'published_articles_missing_featured_alt', count(*), 0
FROM public.articles
WHERE status = 'published'
  AND coalesce(btrim(featured_image_alt), '') = ''
UNION ALL
SELECT 'task2_incorrect_alt_remaining',
  (SELECT count(*) FROM public.global_market_comparisons WHERE id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid AND social_image_alt ILIKE '%San Francisco%')
  + (SELECT count(*) FROM public.global_market_comparison_cities WHERE id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid AND image_alt ILIKE '%Bay%')
  + (SELECT count(*) FROM public.global_market_comparison_cities WHERE id = '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid AND image_alt ILIKE '%Faisal Mosque%')
  + (SELECT count(*) FROM public.global_market_comparison_cities WHERE id = '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid AND image_alt ILIKE '%India Gate%')
  + (SELECT count(*) FROM public.global_market_comparison_cities WHERE id = '94f7152e-162b-4185-9875-d4cd0c461749'::uuid AND image_alt ILIKE '%Westminster%')
  + (SELECT count(*) FROM public.global_market_comparison_cities WHERE id = '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid AND image_alt ILIKE '%Brandenburg Gate%')
  + (SELECT count(*) FROM public.global_markets WHERE id = 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid AND (cover_image_alt ILIKE '%London%' OR social_image_alt ILIKE '%London%')),
  0;


-- =============================================================================
-- SECTION D — SAFE ROLLBACK TEMPLATE (COMMENTED OUT; PASTE SECTION A JSON)
-- =============================================================================
/*
BEGIN;

DO $$
DECLARE
  v_backup jsonb := $backup_json$
  -- PASTE THE EXACT JSON OUTPUT OF SECTION A HERE
  $backup_json$::jsonb;
  v_count integer;
BEGIN
  IF v_backup IS NULL OR jsonb_typeof(v_backup) <> 'object' THEN
    RAISE EXCEPTION 'Rollback aborted: backup JSON is null or not an object.';
  END IF;
  IF NOT (v_backup ? 'dubai_article'
          AND v_backup ? 'global_market_comparisons'
          AND v_backup ? 'global_market_comparison_cities'
          AND v_backup ? 'global_markets'
          AND v_backup ? 'articles_missing_alt') THEN
    RAISE EXCEPTION 'Rollback aborted: backup JSON is missing required top-level keys.';
  END IF;
  IF jsonb_array_length(v_backup->'global_market_comparisons') <> 1
     OR jsonb_array_length(v_backup->'global_market_comparison_cities') <> 5
     OR jsonb_array_length(v_backup->'global_markets') <> 1
     OR jsonb_array_length(v_backup->'articles_missing_alt') <> 20 THEN
    RAISE EXCEPTION 'Rollback aborted: backup JSON array counts do not match expected (1, 5, 1, 20).';
  END IF;

  -- Restore Dubai article gallery_images
  UPDATE public.articles a
  SET gallery_images = v_backup->'dubai_article'->'gallery_images',
      updated_at = (v_backup->'dubai_article'->>'updated_at')::timestamptz
  WHERE a.id = (v_backup->'dubai_article'->>'id')::uuid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Rollback aborted: dubai_article restored % rows (expected 1).', v_count;
  END IF;

  -- Restore global_market_comparisons
  UPDATE public.global_market_comparisons c
  SET social_image_alt = x.r->>'social_image_alt',
      updated_at = (x.r->>'updated_at')::timestamptz
  FROM jsonb_array_elements(v_backup->'global_market_comparisons') AS x(r)
  WHERE c.id = (x.r->>'id')::uuid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Rollback aborted: global_market_comparisons restored % rows (expected 1).', v_count;
  END IF;

  -- Restore global_market_comparison_cities
  UPDATE public.global_market_comparison_cities c
  SET image_alt = x.r->>'image_alt',
      updated_at = (x.r->>'updated_at')::timestamptz
  FROM jsonb_array_elements(v_backup->'global_market_comparison_cities') AS x(r)
  WHERE c.id = (x.r->>'id')::uuid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Rollback aborted: global_market_comparison_cities restored % rows (expected 5).', v_count;
  END IF;

  -- Restore global_markets
  UPDATE public.global_markets g
  SET cover_image_alt = x.r->>'cover_image_alt',
      social_image_alt = x.r->>'social_image_alt',
      updated_at = (x.r->>'updated_at')::timestamptz
  FROM jsonb_array_elements(v_backup->'global_markets') AS x(r)
  WHERE g.id = (x.r->>'id')::uuid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Rollback aborted: global_markets restored % rows (expected 1).', v_count;
  END IF;

  -- Restore articles_missing_alt (preserves SQL NULL via ->>'featured_image_alt')
  UPDATE public.articles a
  SET featured_image_alt = x.r->>'featured_image_alt',
      updated_at = (x.r->>'updated_at')::timestamptz
  FROM jsonb_array_elements(v_backup->'articles_missing_alt') AS x(r)
  WHERE a.id = (x.r->>'id')::uuid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 20 THEN
    RAISE EXCEPTION 'Rollback aborted: articles_missing_alt restored % rows (expected 20).', v_count;
  END IF;

  RAISE NOTICE 'Patch 012 rollback complete: 28 rows restored.';
END $$;

COMMIT;
*/
