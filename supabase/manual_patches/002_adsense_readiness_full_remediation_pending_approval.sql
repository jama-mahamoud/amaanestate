-- ============================================================================
-- AMAAN ESTATE (https://www.amaanestate.com)
-- AdSense-Readiness Full Database Remediation Patch (REVISED — PENDING APPROVAL)
--
-- SAFETY NOTICE:
--   * DO NOT execute automatically without reviewing Section A diagnostics first.
--   * Safe to execute even when optional table public.social_links does not exist
--     (guarded with to_regclass checks so Section B transactions never abort).
--   * Preserves ALL 34 published articles, slugs, URLs, sitemap entries, and
--     historical editorial records (zero deletions of published articles).
--   * Does NOT fabricate corporate details, market statistics, or image contents.
--   * Does NOT delete or alter author bylines automatically; all 34 bylines across
--     the 4 seeded author personas are gated behind owner approval in Section C.
-- ============================================================================


-- ============================================================================
-- SECTION A: READ-ONLY PRE-CHANGE SNAPSHOT & DIAGNOSTIC QUERIES
-- (Run first and save results to support full reversibility)
-- ============================================================================

-- A1. Inspect site_settings official email, AdSense config & social_links JSONB
select
  id,
  site_name,
  editorial_email,
  adsense_enabled,
  adsense_client_id,
  social_links
from public.site_settings
order by id;

-- A2. Safely check whether optional relational social_links / seo_redirects tables exist
select
  to_regclass('public.social_links') as social_links_table,
  to_regclass('public.seo_redirects') as seo_redirects_table;

-- A3. Inspect all authors and published article counts per author (all 34 articles)
select
  coalesce(au.id::text, '(unassigned)') as author_id,
  coalesce(au.name, 'AMAAN ESTATE Editorial Desk') as author_name,
  au.slug as author_slug,
  count(a.id) as published_article_count
from public.articles a
left join public.authors au on au.id = a.author_id
where a.status = 'published'
group by au.id, au.name, au.slug
order by published_article_count desc;

-- A4. Inspect articles with verified editorial, link, heading, country, SEO, or alt defects
select
  slug,
  title,
  seo_title,
  target_country,
  (coalesce(trim(featured_image_alt), '') <> '') as has_alt_text,
  (content ~* '<p><strong>Category:</strong>.*?</p>\s*<hr\s*/?>') as has_draft_metadata_block,
  (content ~* 'Qore:\s*AmaanEstate Editorial Team') as has_embedded_qore_byline,
  (content ~* '<h1\b') as has_body_h1,
  (content ~* 'rel="noopener noreferrer nofollow"[^>]*href="https?://(?:www\.)?amaanestate\.com') as has_internal_nofollow,
  (content ~* 'arasan-Modern-apartments|uk-planning-infrastructure-act-2025-housing-reforms|sovereign-capital-logistics-europe-east-africa-2026|/news/[a-z0-9-]+') as has_broken_internal_link,
  (content ~* 'nrel\.gov|crrem\.eu|facadeengineering\.org|passivhaus\.org\.uk|stba\.org\.uk|throughput-port-of-rotterdam-shows-slight-decline') as has_broken_external_link
from public.articles
where status = 'published'
order by slug;

-- A5. Inspect Global Market Comparisons canonical overrides, rent columns & narrative copy
select
  comp.slug,
  comp.status,
  comp.canonical_url,
  comp.reporting_period,
  c.city_slot,
  c.city_name,
  c.median_monthly_rent,
  c.avg_monthly_rent,
  c.rental_price_trend_pct,
  c.rental_price_trend_dir,
  (trim(coalesce(c.market_analysis, '')) = trim(coalesce(c.investment_insights, ''))) as has_duplicate_city_analysis
from public.global_market_comparisons comp
left join public.global_market_comparison_cities c on c.comparison_id = comp.id
order by comp.slug, c.city_slot;


-- ============================================================================
-- SECTION B: TRANSACTIONAL REMEDIATION PATCH (Execute ONLY after owner approval)
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- B1. Standardize official public contact email -> info@amaanestate.com,
--     remove broken https://x.com/amaanestate from site_settings JSONB, and
--     safely guard optional public.social_links table update
-- ----------------------------------------------------------------------------
update public.site_settings
set editorial_email = 'info@amaanestate.com',
    social_links = coalesce(social_links, '{}'::jsonb) - 'twitter' - 'x',
    updated_at = now()
where coalesce(editorial_email, '') <> 'info@amaanestate.com'
   or coalesce(social_links, '{}'::jsonb) ? 'twitter'
   or coalesce(social_links, '{}'::jsonb) ? 'x';

do $$
begin
  if to_regclass('public.social_links') is not null then
    update public.social_links
    set is_active = false,
        updated_at = now()
    where is_active = true
      and (
        lower(platform) in ('twitter', 'x')
        or lower(url) like '%x.com/amaanestate%'
        or lower(url) like '%twitter.com/amaanestate%'
      );
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- B2. Correct Toledo vs Cleveland rental fields & Cleveland duplicate paragraph
-- ----------------------------------------------------------------------------
-- Verification note:
--   * Cited source: Apartment List — November 2026 Rent Report (Oct 2026 data).
--   * Comparison short_intro, seo_description, and both cities' market_overview
--     prose explicitly define $895 (Toledo) and $1,018 (Cleveland) as overall
--     MEDIAN monthly rents (previously stored in avg_monthly_rent).
--   * Moving 895 and 1018 into median_monthly_rent and clearing avg_monthly_rent
--     aligns the schema and UI labels ("Median Monthly Rent") with the source.

update public.global_market_comparison_cities c
set median_monthly_rent = 895,
    avg_monthly_rent = null,
    updated_at = now()
from public.global_market_comparisons comp
where c.comparison_id = comp.id
  and comp.slug = 'toledo-vs-cleveland-property-market'
  and c.city_slot = 'A'
  and c.city_name = 'Toledo'
  and coalesce(c.avg_monthly_rent, c.median_monthly_rent) = 895;

update public.global_market_comparison_cities c
set median_monthly_rent = 1018,
    avg_monthly_rent = null,
    market_analysis = 'Cleveland''s overall median rent declined 0.7% year over year to $1,018 per month as of October 2026, yet remained $123 per month higher than Toledo''s $895 median. The $205 monthly gap between one-bedroom apartments ($831) and two-bedroom units ($1,036) reflects a narrower bedroom premium than Toledo''s $256 spread, shaping relative value for solo renters versus multi-bedroom households. As citywide Apartment List medians, these figures indicate broad market positioning rather than submarket-specific asking rents.',
    investment_insights = 'Cleveland''s lower entry rent profile compared with larger U.S. metros may appeal to investors screening cash-flow-oriented residential markets, though the -0.7% annual rent softening highlights limited near-term pricing power. Underwriting returns at the asset level requires testing neighborhood-specific tenant demand, property condition, municipal tax rates, insurance, maintenance reserves, and vacancy alongside local acquisition pricing.',
    updated_at = now()
from public.global_market_comparisons comp
where c.comparison_id = comp.id
  and comp.slug = 'toledo-vs-cleveland-property-market'
  and c.city_slot = 'B'
  and c.city_name = 'Cleveland'
  and coalesce(c.avg_monthly_rent, c.median_monthly_rent) = 1018;

-- ----------------------------------------------------------------------------
-- B3. Clean mismatched canonical_url overrides on City Market Comparisons so
--     each comparison strictly self-canonicalizes to its own live URL
-- ----------------------------------------------------------------------------
update public.global_market_comparisons
set canonical_url = null,
    updated_at = now()
where slug in (
    'london-vs-berlin-property-market',
    'toledo-vs-cleveland-property-market'
  )
  and coalesce(trim(canonical_url), '') <> '';

-- ----------------------------------------------------------------------------
-- B4. Fix published article content, heading, link, SEO title & country defects
--     (Preserves all 34 slugs, URLs, and published status)
-- ----------------------------------------------------------------------------

-- 1) Strip pasted draft metadata blocks (<p><strong>Category:</strong>...</p><hr>)
--    and embedded Qore staff byline from Somali article
update public.articles
set content = regexp_replace(
      content,
      '<p><strong>Category:</strong>.*?</p>\s*<hr\s*/?>',
      '',
      'gi'
    ),
    updated_at = now()
where content ~* '<p><strong>Category:</strong>.*?</p>\s*<hr\s*/?>';

update public.articles
set content = regexp_replace(
      content,
      '<p>\s*<strong>\s*Qore:\s*AmaanEstate Editorial Team\s*</strong>\s*</p>',
      '',
      'gi'
    ),
    updated_at = now()
where content ~* 'Qore:\s*AmaanEstate Editorial Team';

-- 2) Remove duplicate leading <h1> inside article bodies (page template renders <h1>)
--    and downgrade any remaining body <h1> tags to <h2>
update public.articles
set content = regexp_replace(
      regexp_replace(
        regexp_replace(content, '^\s*<h1[^>]*>[\s\S]*?</h1>\s*', '', 'i'),
        '<h1(\b[^>]*)>',
        '<h2\1>',
        'gi'
      ),
      '</h1>',
      '</h2>',
      'gi'
    ),
    updated_at = now()
where content ~* '<h1\b|</h1>';

-- 3) Strip target="_blank" and rel="noopener noreferrer nofollow" from internal
--    amaanestate.com links inside article bodies (both target+rel and rel-only)
update public.articles
set content = regexp_replace(
      content,
      '<a\s+(?:target="_blank"\s+)?rel="noopener noreferrer nofollow"\s+class="([^"]*)"\s+href="(https?://(?:www\.)?amaanestate\.com[^"]*)"',
      '<a class="\1" href="\2"',
      'gi'
    ),
    updated_at = now()
where content ~* 'rel="noopener noreferrer nofollow"[^>]*href="https?://(?:www\.)?amaanestate\.com';

-- 4) Remove dead internal showcase property line (/properties/arasan-Modern-apartments)
--    in US housing market article cleanly without leaving orphaned "Related reading" text
update public.articles
set content = regexp_replace(
      regexp_replace(
        content,
        '<p>\s*Related reading:\s*<a\b[^>]*href=["''](?:https?://(?:www\.)?amaanestate\.com)?/properties/arasan-Modern-apartments/?["''][^>]*>[\s\S]*?</a>\s*</p>',
        '',
        'gi'
      ),
      '<a\b[^>]*href=["''](?:https?://(?:www\.)?amaanestate\.com)?/properties/arasan-Modern-apartments/?["''][^>]*>([\s\S]*?)</a>',
      '\1',
      'gi'
    ),
    updated_at = now()
where slug = 'united-states-housing-market-2026-sales-hit-16-year-low'
  and content ~* '/properties/arasan-Modern-apartments';

-- 5) Fix broken internal article links pointing to pre-rename slugs & legacy /news/<slug>
update public.articles
set content = replace(
      content,
      '/articles/uk-planning-infrastructure-act-2025-housing-reforms',
      '/articles/uk-planning-infrastructure-act-2025'
    ),
    updated_at = now()
where content like '%/articles/uk-planning-infrastructure-act-2025-housing-reforms%';

update public.articles
set content = replace(
      content,
      '/articles/sovereign-capital-logistics-europe-east-africa-2026',
      '/articles/sovereign-wealth-funds-logistics-real-estate'
    ),
    updated_at = now()
where content like '%/articles/sovereign-capital-logistics-europe-east-africa-2026%';

update public.articles
set content = regexp_replace(
      content,
      '(href=["''](?:https?://(?:www\.)?amaanestate\.com)?)/news/([a-z0-9-]+/?["''])',
      '\1/articles/\2',
      'gi'
    ),
    updated_at = now()
where content ~* 'href=["''](?:https?://(?:www\.)?amaanestate\.com)?/news/[a-z0-9-]+';

-- 6) Unwrap mismatched internal anchor pairs in London luxury flat glut article
--    ("London" -> Toronto/DC article; "Global Construction" -> EU EPBD article)
update public.articles
set content = regexp_replace(
      regexp_replace(
        content,
        '<a\b[^>]*href=["'']https?://(?:www\.)?amaanestate\.com/articles/toronto-vs-washington-d-c-what-detached-family-homes-cost-in-2026["''][^>]*>London</a>',
        'London',
        'gi'
      ),
      '<a\b[^>]*href=["'']https?://(?:www\.)?amaanestate\.com/articles/eu-building-energy-performance-mandate-commercial-retrofits["''][^>]*>\s*Global Construction</a>',
      'Global Construction',
      'gi'
    ),
    updated_at = now()
where slug = 'london-s-luxury-flat-glut-exposes-a-wider-real-estate-development-risk-in-2026';

-- 7) Repair truncated Toronto opening lead sentence (verified Q3 2026 Royal LePage figure)
--    and remove broken mid-word self-link "W<a>ashington, D.C</a>."
update public.articles
set content = regexp_replace(
      regexp_replace(
        content,
        '<p>\s*detached home within the City of Toronto\.',
        '<p>In Q3 2026, Royal LePage reported a median price of approximately <strong>CAD 1,457,300</strong> for a detached home within the City of Toronto.',
        'i'
      ),
      'W<a\b[^>]*href=["'']https?://(?:www\.)?amaanestate\.com/articles/toronto-vs-washington-d-c-what-detached-family-homes-cost-in-2026["''][^>]*>ashington,\s*D\.C</a>\.',
      'Washington, D.C.',
      'gi'
    ),
    updated_at = now()
where slug = 'toronto-vs-washington-d-c-what-detached-family-homes-cost-in-2026';

-- 8) Update broken/deprecated external domains & surgical anchor spacing/punctuation typos
update public.articles
set content = replace(
      replace(
        replace(content, 'https://www.nrel.gov', 'https://www.nlr.gov'),
        'https://nrel.gov',
        'https://www.nlr.gov'
      ),
      'http://www.nrel.gov',
      'https://www.nlr.gov'
    ),
    updated_at = now()
where content ~* 'https?://(?:www\.)?nrel\.gov';

update public.articles
set content = replace(
      replace(
        replace(content, 'https://www.crrem.eu', 'https://www.crrem.org'),
        'https://crrem.eu',
        'https://www.crrem.org'
      ),
      'http://www.crrem.eu',
      'https://www.crrem.org'
    ),
    updated_at = now()
where content ~* 'https?://(?:www\.)?crrem\.eu';

update public.articles
set content = replace(
      content,
      'https://www.portofrotterdam.com/en/news-and-press-releases/throughput-port-of-rotterdam-shows-slight-decline',
      'https://www.portofrotterdam.com/en'
    ),
    updated_at = now()
where slug = 'sovereign-wealth-funds-logistics-real-estate'
  and content like '%throughput-port-of-rotterdam-shows-slight-decline%';

update public.articles
set content = replace(
      content,
      '<a href="https://www.facadeengineering.org/" target="_blank" rel="noopener noreferrer">Society of Facade Engineering — High-Rise Over-Cladding &amp; Fire Compartmentation Guidance</a>',
      '<a href="https://www.cibse.org/" target="_blank" rel="noopener noreferrer">Chartered Institution of Building Services Engineers (CIBSE) — Facade &amp; Building Services Engineering Guidance</a>'
    ),
    updated_at = now()
where slug = 'prefabricated-facade-overcladding-occupied-retrofits'
  and content like '%facadeengineering.org%';

update public.articles
set content = replace(
      replace(
        content,
        'href="https://www.passivhaus.org.uk/"',
        'href="https://www.passivhaustrust.org.uk/"'
      ),
      'href="https://www.stba.org.uk/"',
      'href="https://stbauk.org/"'
    ),
    updated_at = now()
where slug = 'deep-energy-heritage-townhouse-retrofit-guide'
  and (content like '%passivhaus.org.uk%' or content like '%stba.org.uk%');

update public.articles
set content = replace(
      replace(
        replace(
          content,
          'https://corporate.kaufmanbroad.fr/en/pestana-buys-a-hotel-from-austerlitz-a7-a8-in-kaufman-broad/?',
          'https://corporate.kaufmanbroad.fr/en/pestana-buys-a-hotel-from-austerlitz-a7-a8-in-kaufman-broad/'
        ),
        '> Pestana</a>',
        '>Pestana</a>'
      ),
      '> investment</a>',
      '>investment</a>'
    ),
    updated_at = now()
where slug = 'cristiano-ronaldo-s-pestana-cr7-paris-hotel-210-rooms-and-2027-opening';

update public.articles
set content = replace(content, '> maalgelinta.</a>', '>maalgelinta</a>.'),
    updated_at = now()
where slug = 'nidaamka-cluster-ka-deegaanka-soomaalida-faa-iido-mise-khasaare'
  and content like '%> maalgelinta.</a>%';

update public.articles
set content = replace(content, '>affordabilit</a>y', '>affordability</a>'),
    updated_at = now()
where slug = 'cheapest-states-to-live-in-the-u-s-in-2026-top-10-affordable-places'
  and content like '%>affordabilit</a>y%';

update public.articles
set content = replace(content, '> apartment </a>', '>apartment</a> '),
    updated_at = now()
where slug = 'the-cheapest-state-to-rent-in-the-us-in-2026-why-oklahoma-stands-out'
  and content like '%> apartment </a>%';

update public.articles
set content = replace(
      content,
      '><strong>most affordable cities to rent a home in Ethiopia</strong> </a>are',
      '><strong>most affordable cities to rent a home in Ethiopia</strong></a> are'
    ),
    seo_title = coalesce(nullif(trim(seo_title), ''), '7 Most Affordable Cities to Rent in Ethiopia (2026)'),
    updated_at = now()
where slug = '7-most-affordable-cities-to-rent-a-home-in-ethiopia-in-2026';

-- 9) Align "What Is AmaanEstate?" positioning with current non-marketplace editorial
--    & market intelligence platform identity, remove stray '*', and set seo_title
update public.articles
set excerpt = 'Discover how AmaanEstate connects global real estate news, housing market research, investment insights, and architectural coverage.',
    seo_title = 'What Is AmaanEstate? Global Real Estate Platform',
    content = replace(
      replace(
        replace(
          replace(
            replace(
              replace(
                replace(
                  replace(
                    replace(
                      replace(
                        replace(
                          content,
                          '<li><p><strong>Property Marketplace:</strong> Opportunities to discover properties available for sale and rent across different locations.</p></li>',
                          '<li><p><strong>Global Market Intelligence:</strong> Comparative city rental and housing benchmarks, regional policy briefings, and market research.</p></li>'
                        ),
                        'connects real estate knowledge with property discovery.',
                        'connects independent real estate journalism with structured market research.'
                      ),
                      '<h3>4. Properties for Sale and Rent</h3><p>Finding a property is an important decision, whether someone is purchasing a home, searching for rental accommodation, or exploring a new property market.</p><p>Through its property marketplace, AmaanEstate provides a dedicated space for discovering properties listed for sale and rent.</p><p>Users can explore property opportunities, review available listing information, and search by relevant locations and property characteristics.</p><p>Our long-term objective is to make property discovery more accessible across international markets while developing a reliable environment for property owners, agents, and prospective buyers and renters.</p>',
                      '<h3>4. Global Market Comparisons and Benchmarks</h3><p>Comparing residential conditions across cities requires transparent pricing, rental metrics, and primary statistical sources.</p><p>Through its Global Markets directory and city comparison reports, AmaanEstate examines housing trends, rental affordability, and regional economic drivers side by side.</p><p>Readers can review structured city benchmarks, reporting periods, and cited public or industry sources before drawing market conclusions.</p>'
                    ),
                    '<p>Property listings should also provide clear information about their source and availability. Users are encouraged to independently verify important property details before making financial or contractual commitments.</p>',
                    '<p>Market statistics and third-party benchmarks include cited sources and reporting dates so readers can independently verify primary data before making financial or contractual commitments.</p>'
                  ),
                  '<li><p><strong>Properties for Sale:</strong> Explore available property opportunities.</p></li><li><p><strong>Properties for Rent:</strong> Find rental listings across different locations.</p></li>',
                  '<li><p><strong>Global Markets:</strong> Compare international city housing and rental benchmarks.</p></li><li><p><strong>Architecture &amp; Construction:</strong> Follow built-environment design, retrofits, and engineering developments.</p></li>'
                ),
                'AmaanEstate — Global Real Estate Media, Research &amp; Marketplace.*',
                'AmaanEstate — Global Real Estate Media, Research &amp; Market Intelligence'
              ),
              'with property discovery',
              'with market intelligence'
            ),
            'property marketplace',
            'real estate media and market intelligence platform'
          ),
          'and property discovery',
          'and market intelligence'
        ),
        'and property listings together',
        'and city market benchmarks together'
      ),
      'and digital property discovery.',
      'and structured market intelligence.'
    ),
    updated_at = now()
where slug = 'what-is-amaanestate-exploring-our-mission-vision-and-global-real-estate-platform';

-- 10) Tighten Dubai 2033 seo_title (71 chars -> 57 chars, fits cleanly under 64-char limit)
update public.articles
set seo_title = 'Dubai Real Estate Strategy 2033: Targets & Market Outlook',
    updated_at = now()
where slug = 'dubai-real-estate-strategy-2033-investment-market-outlook'
  and char_length(coalesce(seo_title, '')) > 64;

-- 11) Clear misapplied target_country values on global-audience articles without
--     forcing 'United States' or blindly copying subject geography:
--     * 'london-s-luxury-flat-glut...' ('united state' -> NULL: global English-speaking investor/industry readership)
--     * '7-most-affordable-cities-to-rent-a-home-in-ethiopia-in-2026' ('united state of America' -> NULL: global/diaspora English-speaking readership)
--     * 'nidaamka-cluster-ka-deegaanka-soomaalida-faa-iido-mise-khasaare' ('somali' language label -> NULL)
--     Note: Genuine existing values ('United States', 'Singapore', 'France') remain preserved.
update public.articles
set target_country = case
      when slug in (
        'london-s-luxury-flat-glut-exposes-a-wider-real-estate-development-risk-in-2026',
        '7-most-affordable-cities-to-rent-a-home-in-ethiopia-in-2026',
        'nidaamka-cluster-ka-deegaanka-soomaalida-faa-iido-mise-khasaare'
      )
      and lower(trim(target_country)) in ('united state', 'united state of america', 'somali')
      then null
      else nullif(trim(target_country), '')
    end,
    updated_at = now()
where target_country is not null
  and (
    lower(trim(target_country)) in ('united state', 'united state of america', 'somali')
    or target_country <> trim(target_country)
  );

-- 12) Backfill all 23 missing featured_image_alt values from visual inspection of the
--     actual image assets (zero invented visual descriptions)
update public.articles as a
set featured_image_alt = v.alt_text,
    updated_at = now()
from (values
  ('the-cheapest-state-to-rent-in-the-us-in-2026-why-oklahoma-stands-out', 'Four-story modern beige-and-wood-trim apartment building with glass-and-metal balconies framed by green trees, hedges, and a paved walkway'),
  ('hybrid-mass-timber-high-rise-seismic-standards', 'Multi-story hybrid mass-timber frame under construction with diagonal steel X-bracing, construction workers, and a crane hoisting a timber floor panel'),
  ('prefabricated-facade-overcladding-occupied-retrofits', 'Yellow mobile crane hoisting a dark metal-framed insulated window facade panel onto an existing brick mid-rise apartment building during cladding retrofit'),
  ('volumetric-modular-prefabrication-economics', 'Modular housing factory assembly line with timber-framed room modules on steel floor tracks, overhead gantry cranes, and technicians installing framing and windows'),
  ('circadian-lighting-acoustic-residential-interior-design', 'Sunlit modern living and dining room with slatted wood acoustic ceiling and wall paneling, warm cove lighting, beige linen drapery, oak dining set, and courtyard doors'),
  ('small-space-urban-apartment-joinery-solutions', 'Compact urban apartment interior with floor-to-ceiling pale oak built-in cabinetry, integrated desk alcove, gray sofa, round oak dining table, and tall street-facing windows'),
  ('reit-debt-maturities-refinancing-cycles', 'Illuminated financial district commercial skyscrapers at twilight reflected across calm harbor water'),
  ('build-to-rent-multifamily-underwriting-global-cities', 'Mid-rise brick and timber build-to-rent apartment building with planted balconies beside a landscaped pedestrian and cycling greenway'),
  ('eu-building-energy-performance-mandate-commercial-retrofits', 'European commercial streetscape with scaffolded stone building retrofits, vertical greenery balconies, glass office facades, pedestrians, and cyclists'),
  ('biophilic-high-rise-sky-gardens-urban-microclimate', 'Contemporary timber-and-glass high-rise tower with stepped landscaped sky gardens, vertical atrium greenery, and street-level tram corridor at dusk'),
  ('brown-discount-commercial-office-retrofit-yields', 'Restored historic stone commercial building integrated with a modern glass curtain-wall wing and planted rooftop terrace along a tree-lined avenue'),
  ('rammed-earth-thermal-mass-arid-architecture', 'Contemporary rammed-earth courtyard complex in an arid palm-oasis landscape with arched colonnades, perforated screen walls, and a central reflecting pool'),
  ('data-center-real-estate-power-land-underwriting', 'Low-rise concrete and vertical-louver data center buildings with rooftop solar panels surrounded by native meadow grasses and stormwater retention ponds'),
  ('travertine-climate-responsive-civic-pavilions', 'Travertine stone and glass civic pavilion with a wide cantilevered flat roof reflected in a calm stone-edged water basin at sunset'),
  ('adaptive-reuse-industrial-silos-cultural-commons', 'Converted cylindrical concrete industrial grain silos with geometric faceted glass cutouts overlooking a pedestrian harborfront promenade'),
  ('geopolymer-low-carbon-concrete-site-trials', 'Concrete and glass materials research laboratory with cylindrical concrete colonnade columns, lab technicians testing samples behind glazing, and a researcher on the walkway'),
  ('sponge-city-coastal-urban-design-resilience', 'Coastal waterfront district with mid-rise brick buildings, elevated timber boardwalks, pedestrian bridges, and sunken vegetated stormwater bioswale basins'),
  ('digital-twin-lidar-robotics-construction-productivity', 'Construction engineers in safety vests and hard hats reviewing a 3D structural BIM model on a touchscreen beside a tripod-mounted LiDAR scanner overlooking a steel-frame site'),
  ('passive-cooling-travertine-courtyard-residences', 'Lime-plastered residential living room with exposed timber ceiling beams, travertine fireplace, woven armchairs, and folding wood doors opening onto a shaded stone courtyard'),
  ('smart-grid-home-batteries-residential-roi', 'Modern wood-clad and dark-stucco coastal home with a pitched dark-tile solar roof and an exterior heat pump unit overlooking water and forested hills at sunset'),
  ('uk-planning-infrastructure-act-2025', 'Mid-rise red-brick apartment buildings and ground-floor retail beside a modern glass rail station, pedestrian plaza, cyclists, and commuter train'),
  ('eu-construction-products-regulation-2024-digital-product-passports', 'Outdoor precast concrete manufacturing yard with stacked labeled concrete slabs and beams, vertical cement silos, an overhead gantry crane, forklift, and two engineers'),
  ('deep-energy-heritage-townhouse-retrofit-guide', 'Restored historic brick townhouse room featuring an exposed brick wall, three tall dark-framed sash windows, herringbone oak parquet floor, marble fireplace, and leather armchair')
) as v(slug, alt_text)
where a.slug = v.slug
  and coalesce(trim(a.featured_image_alt), '') = '';

-- 13) Guarded 301 redirect rules for renamed seed article slugs (only if table exists)
do $$
begin
  if to_regclass('public.seo_redirects') is not null then
    insert into public.seo_redirects (source_path, target_path, status_code, is_active, notes)
    values
      (
        '/articles/uk-planning-infrastructure-act-2025-housing-reforms',
        '/articles/uk-planning-infrastructure-act-2025',
        301,
        true,
        'Canonical redirect for renamed UK Planning and Infrastructure Act 2025 article'
      ),
      (
        '/articles/sovereign-capital-logistics-europe-east-africa-2026',
        '/articles/sovereign-wealth-funds-logistics-real-estate',
        301,
        true,
        'Canonical redirect for renamed Logistics Real Estate article'
      )
    on conflict (source_path) do nothing;
  end if;
end $$;

commit;


-- ============================================================================
-- SECTION C: OWNER-GATED AUTHOR ATTRIBUTION CLEANUP (COMMENTED OUT)
-- ============================================================================
-- All 34 published articles are currently assigned across 4 seeded personas:
--   * Dr. Kenji Takahashi (kenji-takahashi): 14 articles
--   * Marcus Thorne (marcus-thorne): 8 articles
--   * Eleanor Vance (eleanor-vance): 6 articles
--   * Nadia Al-Mansoor (nadia-al-mansoor): 6 articles
--
-- If these personas do NOT represent real, verifiable AMAAN ESTATE contributors,
-- uncomment and run ONE of the options below ONLY with explicit owner approval:
--
-- Option A (Recommended when real individual writer bios are not verified):
-- Unassign articles to display "AMAAN ESTATE Editorial Desk" (Organization schema)
-- and remove fictional seeded author records without altering any article URLs:
--
-- begin;
-- alter table public.articles alter column author_id drop not null;
-- update public.articles
-- set author_id = null,
--     updated_at = now()
-- where author_id in (
--   select id from public.authors
--   where slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
-- );
-- delete from public.authors
-- where slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor');
-- commit;


-- ============================================================================
-- SECTION D: POST-CHANGE VERIFICATION QUERIES (Safe to run after Section B)
-- ============================================================================

select editorial_email, adsense_enabled, adsense_client_id, social_links
from public.site_settings;

select
  slug,
  target_country,
  seo_title,
  (coalesce(trim(featured_image_alt), '') <> '') as has_alt_text,
  (content ~* '<p><strong>Category:</strong>|Qore:\s*AmaanEstate|<h1\b|arasan-Modern-apartments|uk-planning-infrastructure-act-2025-housing-reforms|sovereign-capital-logistics-europe-east-africa-2026|https?://(?:www\.)?nrel\.gov|https?://(?:www\.)?crrem\.eu|facadeengineering\.org|passivhaus\.org\.uk|stba\.org\.uk|throughput-port-of-rotterdam-shows-slight-decline|rel="noopener noreferrer nofollow"[^>]*href="https?://(?:www\.)?amaanestate\.com') as has_remaining_issues
from public.articles
where status = 'published'
order by slug;

select
  comp.slug,
  comp.status,
  comp.canonical_url,
  c.city_slot,
  c.city_name,
  c.median_monthly_rent,
  c.avg_monthly_rent,
  (trim(coalesce(c.market_analysis, '')) = trim(coalesce(c.investment_insights, ''))) as has_duplicate_city_analysis
from public.global_market_comparisons comp
join public.global_market_comparison_cities c on c.comparison_id = comp.id
where comp.slug in ('london-vs-berlin-property-market', 'toledo-vs-cleveland-property-market')
order by comp.slug, c.city_slot;
