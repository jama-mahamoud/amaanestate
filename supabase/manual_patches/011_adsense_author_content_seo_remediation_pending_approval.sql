-- ============================================================================
-- AMAAN ESTATE — PATCH 011 (FINAL CORRECTED — PENDING MANUAL APPROVAL)
-- AUTHOR ATTRIBUTION, SEO METADATA, LANGUAGE BACKFILL & MARKET-REPORT REMEDIATION
-- ============================================================================
-- File:    supabase/manual_patches/011_adsense_author_content_seo_remediation_pending_approval.sql
-- Project: tfxcpdutvwjngusexvua
-- Revised: 2026-12-29
-- Companion to:
--   supabase/manual_patches/008_complete_image_cleanup_and_replacement_pending_approval.sql
--   (Run Patch 008 separately for the 30 OpenAI/Unsplash+ image URL replacements.
--    Do NOT run superseded Patch 009 or Patch 010 — they reference older image filenames.)
--
-- EXECUTION STATUS:
--   * DO NOT EXECUTE until all manual prerequisites below are satisfied.
--   * No SQL has been executed, no Supabase connection/change has been made,
--     and no deployment has been triggered.
--
-- MANDATORY DEPLOYMENT PREREQUISITE (TOKYO SLUG 301 REDIRECT):
--   The conditional 301 redirect from:
--     /global-markets/japan/tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026
--   to:
--     /global-markets/japan/tokyo-housing-market-rising-prices-and-bubble-risk-in-2026
--   exists in repository file server.ts (lines 2537–2553), HOWEVER it has NOT
--   been verified as deployed or tested on production (https://www.amaanestate.com).
--   C3.3 enforces: v_tokyo_redirect_verified_prod constant boolean := false;
--   Section C will intentionally ABORT until you deploy server.ts, confirm the
--   live 301 redirect in production, and manually set that flag to true.
--
-- MANDATORY BACKUP & ROLLBACK PROCEDURE:
--   1. Run SECTION A (read-only preflight diagnostics & A5 summary checks).
--      Stop if any assumption does not show PASS.
--   2. Run SECTION B (read-only targeted backup export) and SAVE the complete
--      JSON output locally BEFORE running Section C.
--   3. Only after deploying/verifying the Tokyo 301 redirect on production and
--      confirming Section A + saving Section B, flip v_tokyo_redirect_verified_prod
--      to true and run SECTION C (one atomic BEGIN ... COMMIT transaction).
--   4. Run SECTION D (read-only post-commit verification).
--   5. If rollback is required, paste the complete saved Section B JSON inside
--      the $backup_json$...$backup_json$ literal in SECTION E and execute it.
--      Section E validates the JSON, keys, array lengths, recorded counts, and
--      duplicate/missing IDs, uses explicit jsonb_array_elements(...) AS x(r)
--      aliases, verifies exact row counts, preserves SQL NULL values, and checks
--      post-rollback field equality inside a single atomic transaction.
--      NOTE: Rollback overwrites the backed-up columns back to their Section B
--      snapshot values; review any post-commit manual edits to those columns first.
--
-- SCHEMA SAFETY:
--   * Zero DDL changes: no new tables, no new columns, no functions, no extensions.
--   * Zero DELETE statements: the 4 fictional author rows are deactivated (active = false).
--   * Zero changes to authors.email, authors.avatar_url, authors.profile_id,
--     authors.twitter_url, authors.linkedin_url, or authors.slug.
--   * Sections A, B, and D are strictly read-only.
--   * Sections C and E each run inside a single atomic BEGIN ... COMMIT transaction.
--
-- SOURCE VERIFICATION STATUS (public non-Supabase checks, 2026-12-28/29):
--   DIRECTLY VERIFIED HTTP 200:
--     - https://www.ons.gov.uk/economy/inflationandpriceindices/bulletins/privaterentandhousepricesuk/november2026
--       (Confirmed in HTML: "273,000", "1.2%", "1,411", "3.8%", "September 2026", "October 2026")
--     - https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp
--     - https://www.stats.gov.cn/english/
--     - https://www.boj.or.jp/en/mopo/index.htm
--     - https://www.mlit.go.jp/totikensangyo/totikensangyo_fr4_000043.html
--     - https://www.stat.go.jp/english/
--     - https://nbe.gov.et/
--   NOT INDEPENDENTLY VERIFIED (DO NOT TREAT HTTP 401/403 OR SEARCH SNIPPETS AS VERIFICATION):
--     - https://www.reuters.com/markets/asia/china-home-prices-seen-falling-again-2027-reuters-poll-shows-2026-11-20/
--       (HTTP 401 — restricted; poll figures remain analyst forecasts, not finalized NBS data.)
--     - https://www.ubs.com/global/en/media/display-page-ndp/en-20260922-grebi26.html
--       (HTTP 403 — bot protection is NOT source verification.)
--     - Tokyo Kantei / The Japan Times used-condo figures (¥112.74 million / -0.2% MoM):
--       No verified direct japantimes.co.jp URL or direct primary Tokyo Kantei release
--       was independently fetched and confirmed; explicitly flagged as unverified secondary claims.
--     - https://ethiopiapropertycentre.com/market-reports/q4-2026
--       (HTTP 403 — bot protection is NOT source verification; ETB 11.7M and ETB 390,778
--        are preserved only with explicit unverified/advertised-listings qualification.)
-- ============================================================================


-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY PREFLIGHT DIAGNOSTICS & ASSUMPTION SUMMARY
-- ----------------------------------------------------------------------------

-- A1. Inspect all authors, exact UUID/slug matches, active flags, and article counts
select
  a.id,
  a.slug,
  a.name,
  a.title,
  a.active,
  a.email,
  a.avatar_url,
  length(coalesce(a.bio, '')) as bio_len,
  count(art.id) as article_count
from public.authors a
left join public.articles art on art.author_id = a.id
group by a.id, a.slug, a.name, a.title, a.active, a.email, a.avatar_url, a.bio
order by article_count desc, a.slug asc;

-- A2. Inspect ALL articles missing seo_title or with NULL language (published or non-published)
select
  id,
  slug,
  status,
  author_id,
  seo_title,
  language
from public.articles
where seo_title is null
   or btrim(seo_title) = ''
   or language is null
order by status, slug;

-- A3. Inspect target article identities and exact content-marker occurrence counts for C1 & C4
select
  id,
  slug,
  status,
  author_id,
  seo_title,
  language,
  (length(coalesce(content, '')) - length(replace(coalesce(content, ''), 'Qore: AmaanEstate Editorial Team', '')))
    / length('Qore: AmaanEstate Editorial Team') as old_somali_byline_hits,
  (length(coalesce(content, '')) - length(replace(coalesce(content, ''), 'Marketplace.*', '')))
    / length('Marketplace.*') as stray_asterisk_hits,
  (length(coalesce(content, '')) - length(replace(coalesce(content, ''), '<h2>Data Sources &amp; Limitations</h2>', '')))
    / length('<h2>Data Sources &amp; Limitations</h2>') as ethiopia_sources_heading_hits,
  (coalesce(content, '') like '%https://nbe.gov.et/%') as has_nbe_link
from public.articles
where id in (
  '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid,
  '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
  'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid
)
order by slug;

-- A4. Inspect the 4 target global_markets rows and check for Tokyo slug collision
select
  id,
  country_slug,
  slug,
  data_source_name,
  data_source_url,
  length(coalesce(market_overview, '')) as ov_chars,
  length(coalesce(market_analysis, '')) as an_chars,
  length(coalesce(investment_insights, '')) as inv_chars
from public.global_markets
where id in (
  'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid,
  'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid,
  '291ec437-5904-4bc8-bce8-18b323447f34'::uuid,
  'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid
)
   or slug = 'tokyo-housing-market-rising-prices-and-bubble-risk-in-2026'
   or slug = 'tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026'
order by country_slug, slug;

-- A5. Read-only PASS/FAIL summary verifying EVERY Section C assumption before running Section B/C
with expected_authors(id, slug, must_be_active) as (
  values
    ('6ae0b976-8e8e-4ac4-bed7-6b4836bbedb6'::uuid, 'amaan-estate-editorial-desk', null::boolean),
    ('1dd777a2-583b-4d44-994c-360a22c37e90'::uuid, 'kenji-takahashi', true),
    ('7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid, 'marcus-thorne', true),
    ('958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid, 'eleanor-vance', true),
    ('abd83000-153c-485f-b48f-1cd22e6854fa'::uuid, 'nadia-al-mansoor', true)
),
checks as (
  select
    'exact_5_authors_id_slug' as check_name,
    '5' as expected,
    (select count(*)::text from public.authors a join expected_authors e on a.id = e.id and a.slug = e.slug) as actual,
    (select count(*) = 5 from public.authors a join expected_authors e on a.id = e.id and a.slug = e.slug) as passed
  union all
  select
    'fictional_4_authors_currently_active',
    '4',
    (select count(*)::text from public.authors a join expected_authors e on a.id = e.id and a.slug = e.slug where e.must_be_active is true and a.active = true),
    (select count(*) = 4 from public.authors a join expected_authors e on a.id = e.id and a.slug = e.slug where e.must_be_active is true and a.active = true)
  union all
  select
    'no_extra_rows_with_fictional_slugs',
    '0',
    (select count(*)::text from public.authors where slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor') and id not in ('1dd777a2-583b-4d44-994c-360a22c37e90'::uuid, '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid, '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid, 'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid)),
    (select count(*) = 0 from public.authors where slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor') and id not in ('1dd777a2-583b-4d44-994c-360a22c37e90'::uuid, '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid, '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid, 'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid))
  union all
  select
    'articles_linked_to_4_fictional_authors',
    '35',
    (select count(*)::text from public.articles where author_id in ('1dd777a2-583b-4d44-994c-360a22c37e90'::uuid, '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid, '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid, 'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid)),
    (select count(*) = 35 from public.articles where author_id in ('1dd777a2-583b-4d44-994c-360a22c37e90'::uuid, '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid, '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid, 'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid))
  union all
  select
    'published_articles_missing_seo_title',
    '2',
    (select count(*)::text from public.articles where status = 'published' and (seo_title is null or btrim(seo_title) = '')),
    (select count(*) = 2 from public.articles where status = 'published' and (seo_title is null or btrim(seo_title) = ''))
  union all
  select
    'target_seo_title_rows_both_missing',
    '2',
    (select count(*)::text from public.articles where id in ('a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid, '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid) and (seo_title is null or btrim(seo_title) = '')),
    (select count(*) = 2 from public.articles where id in ('a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid, '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid) and (seo_title is null or btrim(seo_title) = ''))
  union all
  select
    'published_articles_with_null_language',
    '36',
    (select count(*)::text from public.articles where status = 'published' and language is null),
    (select count(*) = 36 from public.articles where status = 'published' and language is null)
  union all
  select
    'somali_article_published_and_null_lang',
    '1',
    (select count(*)::text from public.articles where id = '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid and status = 'published' and language is null),
    (select count(*) = 1 from public.articles where id = '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid and status = 'published' and language is null)
  union all
  select
    'exact_4_target_global_markets_rows',
    '4',
    (select count(*)::text from public.global_markets where (id, country_slug, slug, data_source_url) in (
      ('c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid, 'united-kingdom', 'uk-housing-market-house-prices-rental-growth-and-investment-outlook-2026', 'https://www.amaanestate.com/global-markets'),
      ('c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid, 'china', 'china-housing-market-prices-sales-and-investment-outlook-for-2027', 'https://www.reuters.com/markets/asia/china-home-prices-seen-falling-again-2027-reuters-poll-shows-2026-11-20/'),
      ('291ec437-5904-4bc8-bce8-18b323447f34'::uuid, 'japan', 'tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026', 'https://www.ubs.com/global/en/media/display-page-ndp/en-20260922-grebi26.html'),
      ('c665ad2f-706e-4860-b858-b2ca13c90441'::uuid, 'ethiopia', 'addis-ababa-ethiopia-housing-market-property-prices-rental-trends-and-investment-outlook-2026-2027', 'https://ethiopiapropertycentre.com/market-reports/q4-2026')
    )),
    (select count(*) = 4 from public.global_markets where (id, country_slug, slug, data_source_url) in (
      ('c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid, 'united-kingdom', 'uk-housing-market-house-prices-rental-growth-and-investment-outlook-2026', 'https://www.amaanestate.com/global-markets'),
      ('c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid, 'china', 'china-housing-market-prices-sales-and-investment-outlook-for-2027', 'https://www.reuters.com/markets/asia/china-home-prices-seen-falling-again-2027-reuters-poll-shows-2026-11-20/'),
      ('291ec437-5904-4bc8-bce8-18b323447f34'::uuid, 'japan', 'tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026', 'https://www.ubs.com/global/en/media/display-page-ndp/en-20260922-grebi26.html'),
      ('c665ad2f-706e-4860-b858-b2ca13c90441'::uuid, 'ethiopia', 'addis-ababa-ethiopia-housing-market-property-prices-rental-trends-and-investment-outlook-2026-2027', 'https://ethiopiapropertycentre.com/market-reports/q4-2026')
    ))
  union all
  select
    'tokyo_target_slug_collision_count',
    '0',
    (select count(*)::text from public.global_markets where slug = 'tokyo-housing-market-rising-prices-and-bubble-risk-in-2026' and id <> '291ec437-5904-4bc8-bce8-18b323447f34'::uuid),
    (select count(*) = 0 from public.global_markets where slug = 'tokyo-housing-market-rising-prices-and-bubble-risk-in-2026' and id <> '291ec437-5904-4bc8-bce8-18b323447f34'::uuid)
)
select
  check_name,
  expected,
  actual,
  case when passed then 'PASS' else 'FAIL — STOP' end as result
from checks;


-- ----------------------------------------------------------------------------
-- SECTION B: TARGETED READ-ONLY BACKUP EXPORT (SINGLE CONSISTENT MVCC SNAPSHOT)
-- SAVE THIS COMPLETE JSON OUTPUT LOCALLY BEFORE RUNNING SECTION C!
-- Captures ONLY the records and fields modified by Patch 011 (unrelated
-- article content is excluded so rollback cannot revert unrelated article bodies).
-- ----------------------------------------------------------------------------
with b_authors as (
  select
    a.id,
    a.slug,
    a.name,
    a.title,
    a.bio,
    a.active,
    a.updated_at
  from public.authors a
  where a.id in (
    '6ae0b976-8e8e-4ac4-bed7-6b4836bbedb6'::uuid,
    '1dd777a2-583b-4d44-994c-360a22c37e90'::uuid,
    '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid,
    '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid,
    'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid
  )
),
b_articles_metadata as (
  select
    art.id,
    art.slug,
    art.author_id,
    art.seo_title,
    art.language,
    art.updated_at
  from public.articles art
  where art.author_id in (
    '1dd777a2-583b-4d44-994c-360a22c37e90'::uuid,
    '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid,
    '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid,
    'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid
  )
     or art.id in (
       'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid,
       '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
       '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid
     )
     or (art.status = 'published' and art.language is null)
),
b_articles_content_only as (
  select
    art.id,
    art.slug,
    art.content,
    art.updated_at
  from public.articles art
  where art.id in (
    '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid,
    '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
    'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid
  )
),
b_global_markets as (
  select
    gm.id,
    gm.country_slug,
    gm.slug,
    gm.data_source_url,
    gm.market_overview,
    gm.market_analysis,
    gm.investment_insights,
    gm.updated_at
  from public.global_markets gm
  where gm.id in (
    'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid,
    'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid,
    '291ec437-5904-4bc8-bce8-18b323447f34'::uuid,
    'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid
  )
)
select jsonb_build_object(
  'exported_at', now(),
  'patch', '011-final-corrected',
  'counts', jsonb_build_object(
    'authors', (select count(*) from b_authors),
    'articles_metadata', (select count(*) from b_articles_metadata),
    'articles_content_only', (select count(*) from b_articles_content_only),
    'global_markets', (select count(*) from b_global_markets)
  ),
  'authors', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id,
      'slug', a.slug,
      'name', a.name,
      'title', a.title,
      'bio', a.bio,
      'active', a.active,
      'updated_at', a.updated_at
    ) order by a.slug)
    from b_authors a
  ), '[]'::jsonb),
  'articles_metadata', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', art.id,
      'slug', art.slug,
      'author_id', art.author_id,
      'seo_title', art.seo_title,
      'language', art.language,
      'updated_at', art.updated_at
    ) order by art.slug)
    from b_articles_metadata art
  ), '[]'::jsonb),
  'articles_content_only', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', art.id,
      'slug', art.slug,
      'content', art.content,
      'updated_at', art.updated_at
    ) order by art.slug)
    from b_articles_content_only art
  ), '[]'::jsonb),
  'global_markets', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', gm.id,
      'country_slug', gm.country_slug,
      'slug', gm.slug,
      'data_source_url', gm.data_source_url,
      'market_overview', gm.market_overview,
      'market_analysis', gm.market_analysis,
      'investment_insights', gm.investment_insights,
      'updated_at', gm.updated_at
    ) order by gm.country_slug, gm.slug)
    from b_global_markets gm
  ), '[]'::jsonb)
) as patch011_backup_json;


-- ----------------------------------------------------------------------------
-- SECTION C: ATOMIC REMEDIATION TRANSACTION
-- (Single BEGIN ... COMMIT; any failed assertion automatically rolls back ALL writes.)
-- ----------------------------------------------------------------------------
begin;

-- ============================================================================
-- C1. AUTHOR ATTRIBUTION -> 'AMAAN ESTATE Editorial Desk'
--     * Verifies all 5 exact (id, slug) author records & zero slug duplicates.
--     * Verifies all 4 fictional rows are currently active.
--     * Verifies EXACTLY 35 articles are linked to the 4 fictional authors.
--     * Does NOT modify email, avatar_url, profile_id, twitter_url, linkedin_url, or slug.
--     * Deactivates (active = false) the 4 fictional rows — ZERO deletions.
--     * Harmonizes Somali article in-body byline with exact single-hit check.
-- ============================================================================
do $$
declare
  v_desk_id constant uuid := '6ae0b976-8e8e-4ac4-bed7-6b4836bbedb6'::uuid;
  v_fictional_ids constant uuid[] := array[
    '1dd777a2-583b-4d44-994c-360a22c37e90'::uuid, -- kenji-takahashi
    '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid, -- marcus-thorne
    '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid, -- eleanor-vance
    'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid  -- nadia-al-mansoor
  ];
  v_expected_authors integer;
  v_extra_slug_rows integer;
  v_active_fictional_before integer;
  v_fictional_article_count integer;
  v_reassigned integer;
  v_remaining integer;
  v_deactivated integer;
  v_rc integer;
  v_somali_content text;
  v_somali_hits integer;
begin
  -- Verify ALL 5 expected author records match exact UUID + slug pairs
  select count(*) into v_expected_authors
  from public.authors a
  join (
    values
      ('6ae0b976-8e8e-4ac4-bed7-6b4836bbedb6'::uuid, 'amaan-estate-editorial-desk'),
      ('1dd777a2-583b-4d44-994c-360a22c37e90'::uuid, 'kenji-takahashi'),
      ('7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid, 'marcus-thorne'),
      ('958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid, 'eleanor-vance'),
      ('abd83000-153c-485f-b48f-1cd22e6854fa'::uuid, 'nadia-al-mansoor')
  ) as exp(id, slug)
    on a.id = exp.id and a.slug = exp.slug;

  if v_expected_authors <> 5 then
    raise exception 'Patch 011 [C1] aborted: expected all 5 exact (id, slug) author records, matched %. Verify Section A1/A5.',
      v_expected_authors;
  end if;

  -- Verify no duplicate/unexpected rows reuse any of the 4 fictional slugs
  select count(*) into v_extra_slug_rows
  from public.authors
  where slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
    and id <> all(v_fictional_ids);

  if v_extra_slug_rows <> 0 then
    raise exception 'Patch 011 [C1] aborted: found % unexpected author row(s) sharing fictional author slugs.',
      v_extra_slug_rows;
  end if;

  -- Lock the 5 target author rows
  perform 1 from public.authors
  where id = v_desk_id or id = any(v_fictional_ids)
  for update;

  -- Confirm all 4 fictional rows are currently active before deactivation
  select count(*) into v_active_fictional_before
  from public.authors
  where id = any(v_fictional_ids) and active = true;

  if v_active_fictional_before <> 4 then
    raise exception 'Patch 011 [C1] aborted: expected 4 active fictional author rows before deactivation, found %.',
      v_active_fictional_before;
  end if;

  -- Verify exact expected count of 35 articles linked to the 4 fictional authors
  select count(*) into v_fictional_article_count
  from public.articles
  where author_id = any(v_fictional_ids);

  if v_fictional_article_count <> 35 then
    raise exception 'Patch 011 [C1] aborted: expected exactly 35 article(s) linked to the 4 fictional author UUIDs, found %. Inspect Section A1/A5.',
      v_fictional_article_count;
  end if;

  -- Update ONLY name, title, bio, active, updated_at on Editorial Desk.
  -- Explicitly preserves email, avatar_url, profile_id, twitter_url, linkedin_url, and slug.
  update public.authors
  set
    name       = 'AMAAN ESTATE Editorial Desk',
    title      = 'Editorial Research & Reporting Desk',
    bio        = 'The AMAAN ESTATE Editorial Desk is an organizational publishing team that compiles, reviews, and edits real estate news, housing-market summaries, and building-industry coverage using publicly available institutional data and named primary sources. Articles published under this desk byline reflect collective editorial review rather than an individual named columnist.',
    active     = true,
    updated_at = now()
  where id = v_desk_id
    and slug = 'amaan-estate-editorial-desk';

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C1] aborted: expected 1 Editorial Desk author row updated, got %.', v_rc;
  end if;

  -- Reassign exactly 35 articles to Editorial Desk
  update public.articles
  set
    author_id  = v_desk_id,
    updated_at = now()
  where author_id = any(v_fictional_ids);

  get diagnostics v_reassigned = row_count;
  if v_reassigned <> 35 then
    raise exception 'Patch 011 [C1] aborted: expected 35 reassigned articles, got %.', v_reassigned;
  end if;

  -- Confirm zero articles remain linked to any of the 4 fictional authors (by UUID or slug)
  select count(*) into v_remaining
  from public.articles art
  join public.authors a on a.id = art.author_id
  where a.id = any(v_fictional_ids)
     or a.slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor');

  if v_remaining <> 0 then
    raise exception 'Patch 011 [C1] aborted: % article(s) still reference fictional author records after reassignment.',
      v_remaining;
  end if;

  -- Deactivate (NO DELETE) the 4 fictional author records
  update public.authors
  set
    active     = false,
    updated_at = now()
  where id = any(v_fictional_ids)
    and active = true;

  get diagnostics v_deactivated = row_count;
  if v_deactivated <> 4 then
    raise exception 'Patch 011 [C1] aborted: expected 4 active fictional author records deactivated, got %.',
      v_deactivated;
  end if;

  -- Harmonize Somali article in-body byline (guarded for EXACTLY 1 occurrence)
  select content into v_somali_content
  from public.articles
  where id = '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid
  for update;

  if not found then
    raise exception 'Patch 011 [C1] aborted: Somali article row 9da08072-87bd-4466-9b44-e3307ca4d818 not found.';
  end if;

  v_somali_hits :=
    (length(coalesce(v_somali_content, '')) - length(replace(coalesce(v_somali_content, ''), 'Qore: AmaanEstate Editorial Team', '')))
    / length('Qore: AmaanEstate Editorial Team');

  if v_somali_hits <> 1 then
    raise exception 'Patch 011 [C1] aborted: expected exactly 1 occurrence of "Qore: AmaanEstate Editorial Team" in Somali article, found %.',
      v_somali_hits;
  end if;

  update public.articles
  set
    content    = replace(content, 'Qore: AmaanEstate Editorial Team', 'Qore: AMAAN ESTATE Editorial Desk'),
    updated_at = now()
  where id = '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid
    and content like '%Qore: AmaanEstate Editorial Team%';

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C1] aborted: expected 1 Somali article byline update, got %.', v_rc;
  end if;

  raise notice 'Patch 011 [C1]: reassigned 35 articles, deactivated 4 fictional authors, updated Editorial Desk & Somali byline.';
end $$;


-- ============================================================================
-- C2. FILL 2 MISSING seo_title VALUES & EXPLICITLY BACKFILL articles.language
--     * Pre-write guards verify EXACTLY 2 published missing seo_title rows and
--       EXACTLY 36 published NULL language rows (1 Somali + 35 English).
-- ============================================================================
do $$
declare
  v_rc integer;
  v_missing_seo_before integer;
  v_null_lang_before integer;
  v_en_count integer;
begin
  select count(*) into v_missing_seo_before
  from public.articles
  where status = 'published'
    and (seo_title is null or btrim(seo_title) = '');

  if v_missing_seo_before <> 2 then
    raise exception 'Patch 011 [C2] aborted: expected exactly 2 published articles missing seo_title before update, found %. Inspect Section A2/A5.',
      v_missing_seo_before;
  end if;

  select count(*) into v_null_lang_before
  from public.articles
  where status = 'published'
    and language is null;

  if v_null_lang_before <> 36 then
    raise exception 'Patch 011 [C2] aborted: expected exactly 36 published articles with NULL language before update, found %. Inspect Section A2/A5.',
      v_null_lang_before;
  end if;

  -- Ethiopia rental cities article missing seo_title
  update public.articles
  set
    seo_title  = '7 Most Affordable Cities to Rent in Ethiopia (2026)',
    updated_at = now()
  where id = 'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid
    and (seo_title is null or btrim(seo_title) = '');
  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C2] aborted: expected Ethiopia article a866a75b-... missing seo_title (1 row), updated %.', v_rc;
  end if;

  -- What Is AmaanEstate article missing seo_title
  update public.articles
  set
    seo_title  = 'What Is AmaanEstate? Global Real Estate Media & Research',
    updated_at = now()
  where id = '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid
    and (seo_title is null or btrim(seo_title) = '');
  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C2] aborted: expected overview article 91b71e17-... missing seo_title (1 row), updated %.', v_rc;
  end if;

  -- Explicit Somali language tag (must be published & NULL language)
  update public.articles
  set
    language   = 'so',
    updated_at = now()
  where id = '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid
    and status = 'published'
    and language is null;
  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C2] aborted: expected published Somali article 9da08072-... with NULL language (1 row), updated %.', v_rc;
  end if;

  -- Explicit English language tag on remaining published NULL rows (expect 35)
  update public.articles
  set
    language   = 'en',
    updated_at = now()
  where id <> '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid
    and status = 'published'
    and language is null;
  get diagnostics v_en_count = row_count;
  if v_en_count <> 35 then
    raise exception 'Patch 011 [C2] aborted: expected 35 published English articles with NULL language, updated %.', v_en_count;
  end if;

  raise notice 'Patch 011 [C2]: populated 2 seo_title values, set language=so on 1 row and language=en on 35 rows.';
end $$;


-- ============================================================================
-- C3. GLOBAL MARKETS REPORTS — MARKET-SPECIFIC ANALYSIS, STRICT GUARDS &
--     TRANSPARENT SOURCE LIMITATIONS (NO FABRICATED FIGURES OR VERIFICATION)
-- ============================================================================

-- C3.1 United Kingdom (c3e456ae-4f75-4a7d-8a68-e16579a0e081)
--      Replaces self-referential URL with directly verified HTTP 200 ONS Nov 2026
--      bulletin and appends UK-specific structural analysis grounded strictly in
--      those verified figures plus Bank of England policy-rate sensitivity.
do $$
declare
  v_id constant uuid := 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid;
  v_country text;
  v_slug text;
  v_src_url text;
  v_analysis text;
  v_rc integer;
  v_ons_url constant text := 'https://www.ons.gov.uk/economy/inflationandpriceindices/bulletins/privaterentandhousepricesuk/november2026';
  v_analysis_append constant text := E'\n\n**Market mechanics, divergence & data status (United Kingdom)**\n\n- **Verified price-vs-rent divergence:** According to the [ONS Private rent and house prices, UK bulletin (November 2026)](https://www.ons.gov.uk/economy/inflationandpriceindices/bulletins/privaterentandhousepricesuk/november2026), average UK house prices reached **£273,000 (+1.2% YoY, September 2026 provisional)** while average UK monthly private rents reached **£1,411 (+3.8% YoY, October 2026)**. Rent growth outpacing house-price growth shifts returns slightly toward income yield rather than rapid capital appreciation, while keeping tenant affordability tight.\n- **Transmission through UK financing & tenure:** Unlike long-term fixed-rate markets such as the United States, UK borrowers typically refinance onto 2- or 5-year fixed deals, making household affordability and leveraged buy-to-let coverage directly sensitive to resets in the [Bank of England Bank Rate](https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp). On the ownership side, flat buyers must evaluate UK-specific leasehold obligations—service charges, remaining lease length, and building-safety or cladding remediation—which national headline averages do not capture.\n- **Fiscal & regional segmentation:** Transaction costs differ across UK jurisdictions (Stamp Duty Land Tax in England/Northern Ireland, LBTT in Scotland, LTT in Wales), and national averages conceal wide dispersion between higher-priced, lower-yielding London/South East stock and higher-yielding regional cities.\n- **Revision caveat & data still needed:** Recent UK House Price Index (HPI) figures are **provisional** and subject to revision as HM Land Registry processes additional completed sales. To evaluate individual submarkets rigorously, readers still need finalized (non-provisional) regional HPI breakdowns, net-of-operating-cost landlord yields, mortgage-product rate curves by loan-to-value band, and void/arrears data.';
  v_insights_append constant text := E'\n\n**UK-specific underwriting focus**\n\n- **Refinancing stress test:** Model buy-to-let debt-service coverage at realistic 2- and 5-year remortgage rates, not teaser rates, tracking [Bank of England Bank Rate](https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp) policy shifts.\n- **Leasehold & compliance audit:** Verify remaining lease term, service-charge reserve history, ground-rent escalation clauses, and building-safety remediation status before valuing flats.\n- **Net vs. gross yield:** Deduct jurisdiction-specific purchase taxes, letting/management fees, maintenance, voids, and non-recoverable landlord taxes from headline rent figures derived from the [ONS November 2026 bulletin](https://www.ons.gov.uk/economy/inflationandpriceindices/bulletins/privaterentandhousepricesuk/november2026).';
begin
  select country_slug, slug, data_source_url, market_analysis
    into v_country, v_slug, v_src_url, v_analysis
  from public.global_markets
  where id = v_id
  for update;

  if not found then
    raise exception 'Patch 011 [C3.1] aborted: UK market row % not found.', v_id;
  end if;

  if v_country is distinct from 'united-kingdom'
     or v_slug is distinct from 'uk-housing-market-house-prices-rental-growth-and-investment-outlook-2026' then
    raise exception 'Patch 011 [C3.1] aborted: unexpected UK row identity (country=%, slug=%).',
      coalesce(v_country, '<NULL>'), coalesce(v_slug, '<NULL>');
  end if;

  if v_src_url is distinct from 'https://www.amaanestate.com/global-markets' then
    raise exception 'Patch 011 [C3.1] aborted: UK data_source_url changed from expected audited value; got %.',
      coalesce(v_src_url, '<NULL>');
  end if;

  if coalesce(v_analysis, '') like '%**Market mechanics, divergence & data status (United Kingdom)**%' then
    raise exception 'Patch 011 [C3.1] aborted: UK analysis note already appears present in market_analysis.';
  end if;

  update public.global_markets
  set
    data_source_url     = v_ons_url,
    market_analysis     = coalesce(market_analysis, '') || v_analysis_append,
    investment_insights = coalesce(investment_insights, '') || v_insights_append,
    updated_at          = now()
  where id = v_id
    and data_source_url = 'https://www.amaanestate.com/global-markets';

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C3.1] aborted: expected 1 UK row updated, got %.', v_rc;
  end if;
end $$;


-- C3.2 China (c42ab170-0d36-4f24-87d4-ec0d462d9aaa)
--      Preserves existing narrative; clearly qualifies the November 2026 Reuters
--      poll figures as analyst forecasts behind an HTTP 401 paywall/restriction
--      (NOT independently verified), adds China-specific structural mechanics,
--      and specifies exact NBS data still needed.
do $$
declare
  v_id constant uuid := 'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid;
  v_country text;
  v_slug text;
  v_src_url text;
  v_analysis text;
  v_rc integer;
  v_exp_reuters constant text := 'https://www.reuters.com/markets/asia/china-home-prices-seen-falling-again-2027-reuters-poll-shows-2026-11-20/';
begin
  select country_slug, slug, data_source_url, market_analysis
    into v_country, v_slug, v_src_url, v_analysis
  from public.global_markets
  where id = v_id
  for update;

  if not found then
    raise exception 'Patch 011 [C3.2] aborted: China market row % not found.', v_id;
  end if;

  if v_country is distinct from 'china'
     or v_slug is distinct from 'china-housing-market-prices-sales-and-investment-outlook-for-2027' then
    raise exception 'Patch 011 [C3.2] aborted: unexpected China row identity (country=%, slug=%).',
      coalesce(v_country, '<NULL>'), coalesce(v_slug, '<NULL>');
  end if;

  if v_src_url is distinct from v_exp_reuters then
    raise exception 'Patch 011 [C3.2] aborted: China data_source_url changed unexpectedly; got %.',
      coalesce(v_src_url, '<NULL>');
  end if;

  if coalesce(v_analysis, '') not like '%2.8%'
     or coalesce(v_analysis, '') like '%**China structural adjustment, forecast limits & data needed**%' then
    raise exception 'Patch 011 [C3.2] aborted: China market_analysis does not match expected pre-patch state.';
  end if;

  update public.global_markets
  set
    market_overview = coalesce(market_overview, '') || E'\n\nChina''s housing cycle is driven by **balance-sheet adjustment and unsold inventory**, making it structurally distinct from supply-constrained cities in the UK or Japan. Finalized historical statistics should be tracked separately from media survey forecasts via the [National Bureau of Statistics of China (NBS)](https://www.stats.gov.cn/english/).',
    market_analysis = coalesce(market_analysis, '') || E'\n\n**China structural adjustment, forecast limits & data needed**\n\n- **Source status & forecast qualification:** The November 2026 poll figures cited in this report (-2.8% in 2026, -0.5% in 2027, -22% property investment, -14% sales) are attributed to the [Reuters poll published 20 November 2026](https://www.reuters.com/markets/asia/china-home-prices-seen-falling-again-2027-reuters-poll-shows-2026-11-20/). *Verification limitation:* Automated access returned **HTTP 401** (not independently verified); readers should inspect the original report directly. These numbers represent **analyst survey forecasts**, not finalized full-year results.\n- **Presale model & developer deleveraging:** Historically, Chinese developers relied heavily on presale deposits to fund construction and land acquisition. When sales volume slowed, liquidity stress concentrated in incomplete presale projects—creating delivery risk that drives buyers toward completed, already-titled existing homes.\n- **Tier-city divergence & hukou/purchase controls:** National aggregates blend core Tier-1 cities (where land scarcity, incomes, and household-registration/purchase policies shape demand) with lower-tier cities carrying substantial excess inventory and weaker population inflows.\n- **Land-use tenure:** Urban residential ownership in China operates on fixed-term land-use rights rather than perpetual freehold, making statutory renewal guidance part of long-horizon valuation.\n- **Data still needed:** To replace national survey averages with city-level evidence, this report still requires direct official [NBS](https://www.stats.gov.cn/english/) monthly 70-city primary- and secondary-home price tables, finalized full-year floor-space sales and development-investment releases, municipal inventory-clearance timelines, and direct verification of the underlying Reuters poll panel and methodology.',
    investment_insights = coalesce(investment_insights, '') || E'\n\n**China-specific risk factors**\n\n- **Completion & escrow status:** Separate completed, delivered, titled apartments from unfinished presale inventory where developer liquidity and escrow protections remain decisive.\n- **Local policy & tier segmentation:** Track city-specific purchase eligibility, mortgage down-payment thresholds, and household-registration (*hukou*) rules alongside local inventory overhang rather than relying on national averages.\n- **Capital controls & foreign-ownership limits:** Confirm statutory eligibility for foreign individuals or entities, tax obligations, currency convertibility, and repatriation rules with qualified PRC counsel.\n- **Primary-source verification:** Reconcile media forecasts against official releases from the [National Bureau of Statistics of China](https://www.stats.gov.cn/english/).',
    updated_at = now()
  where id = v_id
    and data_source_url = v_exp_reuters;

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C3.2] aborted: expected 1 China row updated, got %.', v_rc;
  end if;
end $$;


-- C3.3 Tokyo / Japan (291ec437-5904-4bc8-bce8-18b323447f34)
--      * Enforces v_tokyo_redirect_verified_prod := false safety gate.
--      * Checks target slug collision across other global_markets rows.
--      * Explicitly flags ¥112.74M / -0.2% MoM as UNVERIFIED secondary claims
--        (NOT independently confirmed against Tokyo Kantei or a verified direct
--        Japan Times URL) and flags UBS HTTP 403 as NOT source verification.
--      * Appends Tokyo-specific housing mechanics and exact data still needed.
do $$
declare
  -- KEEP FALSE until updated server.ts (lines 2537–2553) is deployed to Vercel
  -- AND the live HTTP 301 redirect is verified on https://www.amaanestate.com.
  v_tokyo_redirect_verified_prod constant boolean := false;

  v_id constant uuid := '291ec437-5904-4bc8-bce8-18b323447f34'::uuid;
  v_old_slug constant text := 'tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026';
  v_new_slug constant text := 'tokyo-housing-market-rising-prices-and-bubble-risk-in-2026';
  v_exp_ubs constant text := 'https://www.ubs.com/global/en/media/display-page-ndp/en-20260922-grebi26.html';
  v_country text;
  v_slug text;
  v_src_url text;
  v_analysis text;
  v_collision_exists boolean;
  v_rc integer;
begin
  if not v_tokyo_redirect_verified_prod then
    raise exception 'Patch 011 [C3.3] safely halted: Tokyo 301 redirect production deployment is NOT verified (v_tokyo_redirect_verified_prod = false). Deploy server.ts, test the live 301 redirect on https://www.amaanestate.com, and only then set this flag to true.';
  end if;

  -- Verify no OTHER row already uses the target renamed Tokyo slug
  select exists (
    select 1 from public.global_markets
    where slug = v_new_slug and id <> v_id
  ) into v_collision_exists;

  if v_collision_exists then
    raise exception 'Patch 011 [C3.3] aborted: target Tokyo slug "%" already exists on another global_markets row.', v_new_slug;
  end if;

  select country_slug, slug, data_source_url, market_analysis
    into v_country, v_slug, v_src_url, v_analysis
  from public.global_markets
  where id = v_id
  for update;

  if not found then
    raise exception 'Patch 011 [C3.3] aborted: Tokyo market row % not found.', v_id;
  end if;

  if v_country is distinct from 'japan' or v_slug is distinct from v_old_slug then
    raise exception 'Patch 011 [C3.3] aborted: unexpected Tokyo row identity (country=%, slug=%).',
      coalesce(v_country, '<NULL>'), coalesce(v_slug, '<NULL>');
  end if;

  if v_src_url is distinct from v_exp_ubs then
    raise exception 'Patch 011 [C3.3] aborted: Tokyo data_source_url changed unexpectedly; got %.',
      coalesce(v_src_url, '<NULL>');
  end if;

  if coalesce(v_analysis, '') like '%**Tokyo market mechanics, unverified claims & data needed**%' then
    raise exception 'Patch 011 [C3.3] aborted: Tokyo benchmark & verification notes already appear present.';
  end if;

  update public.global_markets
  set
    slug = v_new_slug,
    market_overview = coalesce(market_overview, '') || E'\n\nTokyo''s residential market is shaped by the interaction between **domestic monetary normalization**, **yen-denominated affordability**, and sharp segmentation between prime central-ward condominiums and outer suburban stock. Valuation-risk indices must be distinguished from unverified monthly resale snapshots and official Japanese public land assessments.',
    market_analysis = coalesce(market_analysis, '') || E'\n\n**Tokyo market mechanics, unverified claims & data needed**\n\n- **UNVERIFIED SECONDARY NUMERICAL CLAIM (¥112.74 million / -0.2% MoM):** The ¥112.74 million and -0.2% month-on-month used-condominium figures cited earlier in this article are **NOT independently verified**. Direct inspection of Tokyo Kantei''s primary Japanese-language release and a verified direct *Japan Times* article URL could not be completed during this audit; no replacement figure and no unverified URL have been inserted. Readers must confirm any monthly Tokyo resale-price figure directly against Tokyo Kantei''s primary release before relying on it.\n- **UBS Global Real Estate Bubble Index 2026 (unverified access):** Referenced via [UBS media release (September 2026)](https://www.ubs.com/global/en/media/display-page-ndp/en-20260922-grebi26.html). *Verification limitation:* Automated access returned **HTTP 403** (bot protection is **not** source verification); readers should open the UBS release directly to verify score thresholds and methodology.\n- **Monetary-policy & mortgage-rate channel:** Because variable-rate residential loans have historically accounted for a large share of Japanese home financing, policy adjustments communicated by the [Bank of Japan (BOJ)](https://www.boj.or.jp/en/mopo/index.htm) directly affect domestic buyer borrowing capacity and central-vs-suburban demand.\n- **Currency vs. domestic income divergence:** Central-ward condominium pricing can respond to foreign-currency capital flows during periods of yen weakness, creating a gap relative to local wage-backed affordability in surrounding wards and prefectures.\n- **Official land benchmarks & building depreciation:** Annual *Koji Chika* public land-price surveys from Japan''s [Ministry of Land, Infrastructure, Transport and Tourism (MLIT)](https://www.mlit.go.jp/totikensangyo/totikensangyo_fr4_000043.html) and household baselines from the [Statistics Bureau of Japan](https://www.stat.go.jp/english/) provide authoritative non-portal references. Unlike land, Japanese residential structures depreciate significantly with age, and buildings constructed under pre-1981 seismic standards (*kyu-taishin*) typically trade at steeper discounts and tighter financing than post-1981 (*shin-taishin*) stock.\n- **Data still needed:** Verified direct primary Tokyo Kantei monthly release (with ward scope, sample count, and floor-area standardization), direct verified UBS report methodology, ward-level net rental yield and vacancy data, and BOJ variable-vs-fixed mortgage-rate transmission statistics.',
    investment_insights = coalesce(investment_insights, '') || E'\n\n**Tokyo-specific valuation variables**\n\n- **Recurring condo costs:** Subtract monthly management fees (*kanrihi*) and long-term repair reserve contributions (*shuzen tsumitatekin*)—which often rise as buildings age—along with property taxes and vacancy before assessing yield.\n- **Seismic code & structural age:** Confirm whether a building meets post-1981 (*shin-taishin*) seismic standards, as this affects resale liquidity, insurance, and lender appetite.\n- **Rate & FX separation:** Stress-test JPY cash flows under higher domestic mortgage rates independently from foreign-currency exchange movements, referencing [BOJ policy publications](https://www.boj.or.jp/en/mopo/index.htm) and official [MLIT land surveys](https://www.mlit.go.jp/totikensangyo/totikensangyo_fr4_000043.html).',
    updated_at = now()
  where id = v_id
    and slug = v_old_slug
    and data_source_url = v_exp_ubs;

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C3.3] aborted: expected 1 Tokyo row updated, got %.', v_rc;
  end if;
end $$;


-- C3.4 Addis Ababa / Ethiopia (c665ad2f-706e-4860-b858-b2ca13c90441)
--      * Explicitly notes HTTP 403 is NOT source verification.
--      * Preserves ETB 11.7M and ETB 390,778 ONLY with clear attribution and
--        explicit unverified/advertised-listings qualification (no invented data).
--      * Appends Addis Ababa-specific market mechanics and exact data still needed.
do $$
declare
  v_id constant uuid := 'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid;
  v_country text;
  v_slug text;
  v_src_url text;
  v_analysis text;
  v_exp_epc constant text := 'https://ethiopiapropertycentre.com/market-reports/q4-2026';
  v_rc integer;
begin
  select country_slug, slug, data_source_url, market_analysis
    into v_country, v_slug, v_src_url, v_analysis
  from public.global_markets
  where id = v_id
  for update;

  if not found then
    raise exception 'Patch 011 [C3.4] aborted: Ethiopia market row % not found.', v_id;
  end if;

  if v_country is distinct from 'ethiopia'
     or v_slug is distinct from 'addis-ababa-ethiopia-housing-market-property-prices-rental-trends-and-investment-outlook-2026-2027' then
    raise exception 'Patch 011 [C3.4] aborted: unexpected Ethiopia row identity (country=%, slug=%).',
      coalesce(v_country, '<NULL>'), coalesce(v_slug, '<NULL>');
  end if;

  if v_src_url is distinct from v_exp_epc then
    raise exception 'Patch 011 [C3.4] aborted: Ethiopia data_source_url changed unexpectedly; got %.',
      coalesce(v_src_url, '<NULL>');
  end if;

  if coalesce(v_analysis, '') like '%**Addis Ababa market structure, unverified listing figures & data needed**%' then
    raise exception 'Patch 011 [C3.4] aborted: Ethiopia source verification notes already appear present.';
  end if;

  update public.global_markets
  set
    market_overview = coalesce(market_overview, '') || E'\n\nAddis Ababa lacks a centralized, publicly searchable closed-transaction property price registry. Consequently, online property portals primarily capture **advertised asking listings** skewed toward higher-income, diaspora, and expatriate-oriented segments—not the broader domestic housing market. Macroeconomic conditions including inflation, credit availability, and foreign-exchange policy should be monitored through the [National Bank of Ethiopia (NBE)](https://nbe.gov.et/).',
    market_analysis = coalesce(market_analysis, '') || E'\n\n**Addis Ababa market structure, unverified listing figures & data needed**\n\n- **UNVERIFIED ADVERTISED-LISTING FIGURES (ETB 11.7 million / ETB 390,778):** The October 2026 figures cited above (ETB 11.7 million median asking price; ETB 390,778 median advertised monthly rent) are attributed to [Ethiopia Property Centre (Q4 2026 Market Report)](https://ethiopiapropertycentre.com/market-reports/q4-2026). *Verification limitation:* Automated requests returned **HTTP 403**, and **HTTP 403 is not source verification**. Full-page contents, listing sample sizes, currency conversions, and property-type composition could not be independently verified. Even where published on the portal, these figures represent **advertised asking prices from online listings**, not completed sales, executed lease contracts, or a representative city-wide rent index.\n- **Replacement-cost & FX pass-through:** Because residential construction in Addis Ababa relies substantially on imported finishing materials and price-sensitive inputs alongside constrained domestic credit, inflation and foreign-exchange reforms tracked by the [National Bank of Ethiopia (NBE)](https://nbe.gov.et/) strongly influence asking prices, build timelines, and developer liquidity.\n- **Cash-heavy financing & land-lease tenure:** Mortgage penetration in Ethiopia remains limited compared with mature housing markets, so buyers frequently rely on cash, staged developer payment schedules, or diaspora remittances. Under Ethiopian land law, urban land is state-owned and allocated on leasehold terms rather than perpetual private freehold; property transactions transfer building ownership and associated lease-use rights subject to municipal documentation.\n- **Urban corridor redevelopment:** Major infrastructure and corridor-redevelopment initiatives inside Addis Ababa alter localized supply, demolition/relocation dynamics, and commercial-vs-residential land allocation—creating wide neighborhood dispersion that single city-wide medians conceal.\n- **Data still needed:** Independently accessible copy of the Ethiopia Property Centre Q4 2026 report showing listing counts, bedroom/property-type breakdown, and outlier trimming; verified closed-transaction or notarized-lease samples by sub-city; construction-cost indices; and up-to-date NBE inflation, credit, and FX-policy disclosures.',
    investment_insights = coalesce(investment_insights, '') || E'\n\n**Addis Ababa-specific verification factors**\n\n- **Asking vs. closed gap:** Treat portal figures strictly as upper-bound starting signals; validate negotiated ETB prices through local brokers, executed leases, and on-site inspections.\n- **Macro, inflation & currency risk:** Model local-currency rental cash flows against inflation, construction-material cost volatility, and FX-convertibility rules published by the [National Bank of Ethiopia](https://nbe.gov.et/).\n- **Leasehold title, permits & foreign-buyer rules:** Confirm building permits, tax-clearance certificates, municipal lease-right documentation, and statutory eligibility rules for foreign nationals or diaspora buyers through licensed Ethiopian legal counsel before committing capital.',
    updated_at = now()
  where id = v_id
    and data_source_url = v_exp_epc;

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C3.4] aborted: expected 1 Ethiopia row updated, got %.', v_rc;
  end if;
end $$;


-- ============================================================================
-- C4. TARGETED ARTICLE CLEANUP (WITH EXACT SINGLE-HIT & IDEMPOTENCY GUARDS)
-- ============================================================================
do $$
declare
  v_rc integer;
  v_eth_content text;
  v_promo_content text;
  v_asterisk_hits integer;
  v_append_html constant text := E'<h2>Data Sources &amp; Limitations</h2><ul><li><a href="https://nbe.gov.et/" target="_blank" rel="noopener noreferrer">National Bank of Ethiopia (NBE)</a> — official macroeconomic, inflation, and monetary-policy reference.</li><li><a href="/global-markets/ethiopia/addis-ababa-ethiopia-housing-market-property-prices-rental-trends-and-investment-outlook-2026-2027">AMAAN ESTATE — Addis Ababa &amp; Ethiopia Housing Market Overview</a> — companion analysis distinguishing unverified advertised asking-listing figures from completed transactions.</li></ul><p><em>Methodology note: Ethiopia does not publish a standardized city-by-city completed rental transaction index covering all regional towns. All rental ranges discussed in this guide are indicative examples drawn from advertised listings and local market observations, not guaranteed offers.</em></p>';
begin
  -- C4.1 Promotional overview article: remove stray trailing markdown asterisk ('Marketplace.*')
  select content into v_promo_content
  from public.articles
  where id = '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid
  for update;

  if not found then
    raise exception 'Patch 011 [C4.1] aborted: overview article 91b71e17-211b-4b49-aafb-6389faa6fc1b not found.';
  end if;

  v_asterisk_hits :=
    (length(coalesce(v_promo_content, '')) - length(replace(coalesce(v_promo_content, ''), 'Marketplace.*', '')))
    / length('Marketplace.*');

  if v_asterisk_hits <> 1 then
    raise exception 'Patch 011 [C4.1] aborted: expected exactly 1 occurrence of "Marketplace.*" in overview article, found %.',
      v_asterisk_hits;
  end if;

  update public.articles
  set
    content    = replace(content, 'Marketplace.*', 'Marketplace'),
    updated_at = now()
  where id = '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid
    and content like '%Marketplace.*%';

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C4.1] aborted: expected 1 overview article updated, got %.', v_rc;
  end if;

  -- C4.2 Ethiopia rental cities article: preserve existing content intact, append note ONCE
  select content into v_eth_content
  from public.articles
  where id = 'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid
  for update;

  if not found then
    raise exception 'Patch 011 [C4.2] aborted: Ethiopia rent article a866a75b-ce64-4720-a937-9dfacdda65eb not found.';
  end if;

  if coalesce(v_eth_content, '') like '%<h2>Data Sources &amp; Limitations</h2>%'
     or coalesce(v_eth_content, '') like '%https://nbe.gov.et/%' then
    raise exception 'Patch 011 [C4.2] aborted: Data Sources & Limitations note or NBE link already present in Ethiopia article.';
  end if;

  update public.articles
  set
    content    = coalesce(content, '') || v_append_html,
    updated_at = now()
  where id = 'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid
    and coalesce(content, '') not like '%<h2>Data Sources &amp; Limitations</h2>%'
    and coalesce(content, '') not like '%https://nbe.gov.et/%';

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 011 [C4.2] aborted: expected 1 Ethiopia rent article updated, got %.', v_rc;
  end if;
end $$;


-- ============================================================================
-- C5. POSTFLIGHT ASSERTIONS INSIDE THE SAME TRANSACTION (AUTO-ROLLBACK ON FAIL)
-- ============================================================================
do $$
declare
  v_fictional_ids constant uuid[] := array[
    '1dd777a2-583b-4d44-994c-360a22c37e90'::uuid,
    '7f2ba1c1-b14b-43e6-bcdb-d166d0c5b522'::uuid,
    '958e499f-ecc5-4484-9a8a-fa05cd957581'::uuid,
    'abd83000-153c-485f-b48f-1cd22e6854fa'::uuid
  ];
  v_fictional_articles integer;
  v_active_fictional integer;
  v_desk_title text;
  v_desk_bio_len integer;
  v_missing_seo_title integer;
  v_null_lang integer;
  v_somali_lang text;
  v_somali_content text;
  v_promo_content text;
  v_eth_content text;
  v_eth_heading_occurrences integer;
  v_uk_url text;
  v_uk_analysis text;
  v_china_analysis text;
  v_tokyo_slug text;
  v_tokyo_analysis text;
  v_eth_market_analysis text;
  v_old_tokyo_count integer;
  v_valid_markets_count integer;
begin
  -- Author assertions
  select count(*) into v_fictional_articles
  from public.articles art
  join public.authors a on a.id = art.author_id
  where a.id = any(v_fictional_ids)
     or a.slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor');
  if v_fictional_articles <> 0 then
    raise exception 'Patch 011 postflight failed: % article(s) still linked to fictional authors.', v_fictional_articles;
  end if;

  select count(*) into v_active_fictional
  from public.authors
  where id = any(v_fictional_ids) and active = true;
  if v_active_fictional <> 0 then
    raise exception 'Patch 011 postflight failed: % fictional author(s) still active.', v_active_fictional;
  end if;

  select title, length(btrim(coalesce(bio, '')))
    into v_desk_title, v_desk_bio_len
  from public.authors
  where id = '6ae0b976-8e8e-4ac4-bed7-6b4836bbedb6'::uuid;
  if v_desk_title is distinct from 'Editorial Research & Reporting Desk' or coalesce(v_desk_bio_len, 0) < 100 then
    raise exception 'Patch 011 postflight failed: Editorial Desk title/bio invalid (title=%, bio_len=%).',
      coalesce(v_desk_title, '<NULL>'), coalesce(v_desk_bio_len, 0);
  end if;

  -- SEO & language assertions
  select count(*) into v_missing_seo_title
  from public.articles
  where status = 'published' and (seo_title is null or btrim(seo_title) = '');
  if v_missing_seo_title <> 0 then
    raise exception 'Patch 011 postflight failed: % published article(s) still missing seo_title.', v_missing_seo_title;
  end if;

  select count(*) into v_null_lang
  from public.articles
  where status = 'published' and language is null;
  if v_null_lang <> 0 then
    raise exception 'Patch 011 postflight failed: % published article(s) still have NULL language.', v_null_lang;
  end if;

  select language, content into v_somali_lang, v_somali_content
  from public.articles where id = '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid;
  if v_somali_lang is distinct from 'so' then
    raise exception 'Patch 011 postflight failed: Somali article language expected ''so'', got %.',
      coalesce(v_somali_lang, '<NULL>');
  end if;
  if coalesce(v_somali_content, '') not like '%Qore: AMAAN ESTATE Editorial Desk%'
     or coalesce(v_somali_content, '') like '%Qore: AmaanEstate Editorial Team%' then
    raise exception 'Patch 011 postflight failed: Somali byline replacement check failed.';
  end if;

  -- Article cleanup assertions
  select content into v_promo_content
  from public.articles where id = '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid;
  if coalesce(v_promo_content, '') like '%Marketplace.*%' then
    raise exception 'Patch 011 postflight failed: stray "Marketplace.*" still present in promotional article.';
  end if;

  select content into v_eth_content
  from public.articles where id = 'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid;
  if coalesce(v_eth_content, '') not like '%<h2>Data Sources &amp; Limitations</h2>%'
     or coalesce(v_eth_content, '') not like '%https://nbe.gov.et/%' then
    raise exception 'Patch 011 postflight failed: Ethiopia article missing Data Sources & Limitations section or NBE link.';
  end if;
  v_eth_heading_occurrences :=
    (length(v_eth_content) - length(replace(v_eth_content, '<h2>Data Sources &amp; Limitations</h2>', '')))
    / length('<h2>Data Sources &amp; Limitations</h2>');
  if v_eth_heading_occurrences <> 1 then
    raise exception 'Patch 011 postflight failed: expected Data Sources & Limitations heading exactly once, found %.',
      v_eth_heading_occurrences;
  end if;

  -- Global Markets assertions (all 4 rows exist & required fields non-empty)
  select count(*) into v_valid_markets_count
  from public.global_markets
  where id in (
    'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid,
    'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid,
    '291ec437-5904-4bc8-bce8-18b323447f34'::uuid,
    'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid
  )
    and btrim(coalesce(market_overview, '')) <> ''
    and btrim(coalesce(market_analysis, '')) <> ''
    and btrim(coalesce(investment_insights, '')) <> ''
    and btrim(coalesce(data_source_url, '')) <> '';
  if v_valid_markets_count <> 4 then
    raise exception 'Patch 011 postflight failed: expected all 4 target global_markets rows with non-empty fields, found %.',
      v_valid_markets_count;
  end if;

  -- UK ONS URL & appended market-mechanics assertion
  select data_source_url, market_analysis into v_uk_url, v_uk_analysis
  from public.global_markets where id = 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid;
  if v_uk_url is distinct from 'https://www.ons.gov.uk/economy/inflationandpriceindices/bulletins/privaterentandhousepricesuk/november2026' then
    raise exception 'Patch 011 postflight failed: UK data_source_url mismatch: %', coalesce(v_uk_url, '<NULL>');
  end if;
  if coalesce(v_uk_analysis, '') not like '%**Market mechanics, divergence & data status (United Kingdom)**%' then
    raise exception 'Patch 011 postflight failed: UK analysis notes missing from market_analysis.';
  end if;

  -- China qualification note assertion
  select market_analysis into v_china_analysis
  from public.global_markets where id = 'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid;
  if coalesce(v_china_analysis, '') not like '%**China structural adjustment, forecast limits & data needed**%' then
    raise exception 'Patch 011 postflight failed: China qualification notes missing from market_analysis.';
  end if;

  -- Tokyo renamed slug, absence of duplicated slug & unverified-claim disclosure
  select slug, market_analysis into v_tokyo_slug, v_tokyo_analysis
  from public.global_markets where id = '291ec437-5904-4bc8-bce8-18b323447f34'::uuid;
  if v_tokyo_slug is distinct from 'tokyo-housing-market-rising-prices-and-bubble-risk-in-2026' then
    raise exception 'Patch 011 postflight failed: Tokyo slug mismatch: %', coalesce(v_tokyo_slug, '<NULL>');
  end if;
  if coalesce(v_tokyo_analysis, '') not like '%UNVERIFIED SECONDARY NUMERICAL CLAIM%' then
    raise exception 'Patch 011 postflight failed: Tokyo unverified-claim disclosure missing from market_analysis.';
  end if;

  select count(*) into v_old_tokyo_count
  from public.global_markets
  where slug = 'tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026';
  if v_old_tokyo_count <> 0 then
    raise exception 'Patch 011 postflight failed: % row(s) still carry duplicated tokyo-tokyo slug.', v_old_tokyo_count;
  end if;

  -- Ethiopia unverified-listings qualification note assertion
  select market_analysis into v_eth_market_analysis
  from public.global_markets where id = 'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid;
  if coalesce(v_eth_market_analysis, '') not like '%HTTP 403 is not source verification%' then
    raise exception 'Patch 011 postflight failed: Ethiopia HTTP 403 non-verification disclosure missing from market_analysis.';
  end if;
end $$;

commit;


-- ----------------------------------------------------------------------------
-- SECTION D: POST-COMMIT READ-ONLY VERIFICATION
-- ----------------------------------------------------------------------------
select a.id, a.slug, a.name, a.title, a.active, a.email, length(coalesce(a.bio, '')) as bio_len, count(art.id) as articles
from public.authors a
left join public.articles art on art.author_id = a.id
group by a.id, a.slug, a.name, a.title, a.active, a.email, a.bio
order by articles desc, a.slug;

select language, count(*) as published_count,
       count(*) filter (where seo_title is null or btrim(seo_title) = '') as missing_seo_title
from public.articles
where status = 'published'
group by language
order by language;

select id, slug,
       (content like '%Qore: AMAAN ESTATE Editorial Desk%') as somali_byline_updated,
       (content like '%Marketplace.*%') as stray_asterisk_remaining,
       (content like '%<h2>Data Sources &amp; Limitations</h2>%') as ethiopia_sources_present,
       (content like '%https://nbe.gov.et/%') as nbe_link_present
from public.articles
where id in (
  '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid,
  '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
  'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid
)
order by slug;

select country_slug, slug, data_source_url,
       array_length(regexp_split_to_array(btrim(coalesce(market_overview,'') || ' ' || coalesce(market_analysis,'') || ' ' || coalesce(investment_insights,'')), '\s+'), 1) as approx_words
from public.global_markets
where id in (
  'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid,
  'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid,
  '291ec437-5904-4bc8-bce8-18b323447f34'::uuid,
  'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid
)
order by country_slug;


-- ----------------------------------------------------------------------------
-- SECTION E: COMMENTED ATOMIC ROLLBACK TEMPLATE (RESTORES SECTION B BACKUP)
-- * Validates backup JSON presence, syntax, patch tag, counts, keys & unique IDs.
-- * Uses explicit jsonb_array_elements(...) AS x(r) column aliases (valid PG).
-- * Preserves genuine SQL NULL values (and rejects omitted/missing keys).
-- * Checks exact row counts on all 4 updates + post-rollback field equality.
-- * Uses $backup_json$...$backup_json$ dollar quoting so apostrophes inside
--   JSON values never break SQL string escaping.
-- * CAUTION: Overwrites backed-up columns back to Section B snapshot values;
--   review any post-commit manual edits to those columns before executing.
-- ----------------------------------------------------------------------------
/*
begin;

do $rollback$
declare
  v_backup_text constant text := $backup_json$<PASTE_SECTION_B_PATCH011_BACKUP_JSON_HERE>$backup_json$;
  v_doc jsonb;
  v_exp_authors integer;
  v_exp_meta integer;
  v_exp_content integer;
  v_exp_markets integer;
  v_rc integer;
  v_bad_count integer;
  v_mismatch integer;
begin
  -- 1. Validate backup text presence & JSON syntax
  if v_backup_text is null
     or btrim(v_backup_text) = ''
     or v_backup_text = '<PASTE_SECTION_B_PATCH011_BACKUP_JSON_HERE>' then
    raise exception 'Patch 011 rollback aborted: paste the saved Section B JSON output between $backup_json$ tags first.';
  end if;

  begin
    v_doc := v_backup_text::jsonb;
  exception when others then
    raise exception 'Patch 011 rollback aborted: backup text is not valid JSON (%).', sqlerrm;
  end;

  if jsonb_typeof(v_doc) <> 'object' then
    raise exception 'Patch 011 rollback aborted: backup JSON root must be an object, got %.',
      coalesce(jsonb_typeof(v_doc), '<NULL>');
  end if;

  if v_doc->>'patch' is distinct from '011-final-corrected' then
    raise exception 'Patch 011 rollback aborted: unexpected backup patch tag "%". Expected "011-final-corrected".',
      coalesce(v_doc->>'patch', '<NULL>');
  end if;

  -- 2. Validate required backup sections and recorded counts
  if jsonb_typeof(v_doc->'counts') <> 'object'
     or jsonb_typeof(v_doc->'authors') <> 'array'
     or jsonb_typeof(v_doc->'articles_metadata') <> 'array'
     or jsonb_typeof(v_doc->'articles_content_only') <> 'array'
     or jsonb_typeof(v_doc->'global_markets') <> 'array' then
    raise exception 'Patch 011 rollback aborted: missing or invalid backup section(s).';
  end if;

  v_exp_authors := jsonb_array_length(v_doc->'authors');
  v_exp_meta    := jsonb_array_length(v_doc->'articles_metadata');
  v_exp_content := jsonb_array_length(v_doc->'articles_content_only');
  v_exp_markets := jsonb_array_length(v_doc->'global_markets');

  if v_exp_authors <> 5 or v_exp_content <> 3 or v_exp_markets <> 4 or v_exp_meta < 35 then
    raise exception 'Patch 011 rollback aborted: unexpected array lengths (authors=%, articles_metadata=%, articles_content_only=%, global_markets=%).',
      v_exp_authors, v_exp_meta, v_exp_content, v_exp_markets;
  end if;

  if v_exp_authors is distinct from (v_doc->'counts'->>'authors')::integer
     or v_exp_meta is distinct from (v_doc->'counts'->>'articles_metadata')::integer
     or v_exp_content is distinct from (v_doc->'counts'->>'articles_content_only')::integer
     or v_exp_markets is distinct from (v_doc->'counts'->>'global_markets')::integer then
    raise exception 'Patch 011 rollback aborted: backup array lengths do not match recorded counts metadata.';
  end if;

  -- 3. Verify every element is a JSON object with all required keys (so omitted
  --    keys cannot silently overwrite real values with NULL)
  select count(*) into v_bad_count
  from jsonb_array_elements(v_doc->'authors') as x(r)
  where jsonb_typeof(x.r) <> 'object'
     or not jsonb_exists_all(x.r, array['id', 'name', 'title', 'bio', 'active', 'updated_at'])
     or nullif(btrim(x.r->>'id'), '') is null;
  if v_bad_count <> 0 then
    raise exception 'Patch 011 rollback aborted: % invalid author entry/entries in backup JSON.', v_bad_count;
  end if;

  select count(*) into v_bad_count
  from jsonb_array_elements(v_doc->'articles_metadata') as x(r)
  where jsonb_typeof(x.r) <> 'object'
     or not jsonb_exists_all(x.r, array['id', 'author_id', 'seo_title', 'language', 'updated_at'])
     or nullif(btrim(x.r->>'id'), '') is null;
  if v_bad_count <> 0 then
    raise exception 'Patch 011 rollback aborted: % invalid articles_metadata entry/entries in backup JSON.', v_bad_count;
  end if;

  select count(*) into v_bad_count
  from jsonb_array_elements(v_doc->'articles_content_only') as x(r)
  where jsonb_typeof(x.r) <> 'object'
     or not jsonb_exists_all(x.r, array['id', 'content', 'updated_at'])
     or nullif(btrim(x.r->>'id'), '') is null;
  if v_bad_count <> 0 then
    raise exception 'Patch 011 rollback aborted: % invalid articles_content_only entry/entries in backup JSON.', v_bad_count;
  end if;

  select count(*) into v_bad_count
  from jsonb_array_elements(v_doc->'global_markets') as x(r)
  where jsonb_typeof(x.r) <> 'object'
     or not jsonb_exists_all(x.r, array['id', 'slug', 'data_source_url', 'market_overview', 'market_analysis', 'investment_insights', 'updated_at'])
     or nullif(btrim(x.r->>'id'), '') is null;
  if v_bad_count <> 0 then
    raise exception 'Patch 011 rollback aborted: % invalid global_markets entry/entries in backup JSON.', v_bad_count;
  end if;

  -- 4. Verify zero duplicate IDs within each section
  select count(*) into v_bad_count
  from (
    select grp, id
    from (
      select 'authors' as grp, (x.r->>'id')::uuid as id
      from jsonb_array_elements(v_doc->'authors') as x(r)
      union all
      select 'articles_metadata', (x.r->>'id')::uuid
      from jsonb_array_elements(v_doc->'articles_metadata') as x(r)
      union all
      select 'articles_content_only', (x.r->>'id')::uuid
      from jsonb_array_elements(v_doc->'articles_content_only') as x(r)
      union all
      select 'global_markets', (x.r->>'id')::uuid
      from jsonb_array_elements(v_doc->'global_markets') as x(r)
    ) all_ids
    group by grp, id
    having count(*) > 1
  ) dups;
  if v_bad_count <> 0 then
    raise exception 'Patch 011 rollback aborted: found % duplicate id group(s) in backup JSON.', v_bad_count;
  end if;

  -- 5. Restore authors (preserves SQL NULLs via ->>; never touches email/avatar_url/slug)
  update public.authors as a
  set
    name       = x.r->>'name',
    title      = x.r->>'title',
    bio        = x.r->>'bio',
    active     = (x.r->>'active')::boolean,
    updated_at = (x.r->>'updated_at')::timestamptz
  from jsonb_array_elements(v_doc->'authors') as x(r)
  where a.id = (x.r->>'id')::uuid;

  get diagnostics v_rc = row_count;
  if v_rc <> v_exp_authors then
    raise exception 'Patch 011 rollback aborted: expected % author row(s) restored, got %.', v_exp_authors, v_rc;
  end if;

  -- 6. Restore articles metadata (preserves SQL NULLs on seo_title/language/author_id)
  update public.articles as art
  set
    author_id  = (x.r->>'author_id')::uuid,
    seo_title  = x.r->>'seo_title',
    language   = x.r->>'language',
    updated_at = (x.r->>'updated_at')::timestamptz
  from jsonb_array_elements(v_doc->'articles_metadata') as x(r)
  where art.id = (x.r->>'id')::uuid;

  get diagnostics v_rc = row_count;
  if v_rc <> v_exp_meta then
    raise exception 'Patch 011 rollback aborted: expected % articles_metadata row(s) restored, got %.', v_exp_meta, v_rc;
  end if;

  -- 7. Restore content ONLY on the 3 articles modified by C1/C4
  update public.articles as art
  set
    content    = x.r->>'content',
    updated_at = (x.r->>'updated_at')::timestamptz
  from jsonb_array_elements(v_doc->'articles_content_only') as x(r)
  where art.id = (x.r->>'id')::uuid;

  get diagnostics v_rc = row_count;
  if v_rc <> v_exp_content then
    raise exception 'Patch 011 rollback aborted: expected % articles_content_only row(s) restored, got %.', v_exp_content, v_rc;
  end if;

  -- 8. Restore the 4 global_markets rows (preserves SQL NULLs)
  update public.global_markets as gm
  set
    slug                = x.r->>'slug',
    data_source_url     = x.r->>'data_source_url',
    market_overview     = x.r->>'market_overview',
    market_analysis     = x.r->>'market_analysis',
    investment_insights = x.r->>'investment_insights',
    updated_at          = (x.r->>'updated_at')::timestamptz
  from jsonb_array_elements(v_doc->'global_markets') as x(r)
  where gm.id = (x.r->>'id')::uuid;

  get diagnostics v_rc = row_count;
  if v_rc <> v_exp_markets then
    raise exception 'Patch 011 rollback aborted: expected % global_markets row(s) restored, got %.', v_exp_markets, v_rc;
  end if;

  -- 9. Post-rollback exact equality checks (including SQL NULLs via IS DISTINCT FROM).
  --    updated_at is intentionally excluded here in case a BEFORE UPDATE trigger bumps it.
  select count(*) into v_mismatch
  from jsonb_array_elements(v_doc->'authors') as x(r)
  left join public.authors as a on a.id = (x.r->>'id')::uuid
  where a.id is null
     or a.name is distinct from (x.r->>'name')
     or a.title is distinct from (x.r->>'title')
     or a.bio is distinct from (x.r->>'bio')
     or a.active is distinct from (x.r->>'active')::boolean;
  if v_mismatch <> 0 then
    raise exception 'Patch 011 rollback aborted: % author row(s) failed post-rollback equality check.', v_mismatch;
  end if;

  select count(*) into v_mismatch
  from jsonb_array_elements(v_doc->'articles_metadata') as x(r)
  left join public.articles as art on art.id = (x.r->>'id')::uuid
  where art.id is null
     or art.author_id is distinct from (x.r->>'author_id')::uuid
     or art.seo_title is distinct from (x.r->>'seo_title')
     or art.language is distinct from (x.r->>'language');
  if v_mismatch <> 0 then
    raise exception 'Patch 011 rollback aborted: % articles_metadata row(s) failed post-rollback equality check.', v_mismatch;
  end if;

  select count(*) into v_mismatch
  from jsonb_array_elements(v_doc->'articles_content_only') as x(r)
  left join public.articles as art on art.id = (x.r->>'id')::uuid
  where art.id is null
     or art.content is distinct from (x.r->>'content');
  if v_mismatch <> 0 then
    raise exception 'Patch 011 rollback aborted: % articles_content_only row(s) failed post-rollback equality check.', v_mismatch;
  end if;

  select count(*) into v_mismatch
  from jsonb_array_elements(v_doc->'global_markets') as x(r)
  left join public.global_markets as gm on gm.id = (x.r->>'id')::uuid
  where gm.id is null
     or gm.slug is distinct from (x.r->>'slug')
     or gm.data_source_url is distinct from (x.r->>'data_source_url')
     or gm.market_overview is distinct from (x.r->>'market_overview')
     or gm.market_analysis is distinct from (x.r->>'market_analysis')
     or gm.investment_insights is distinct from (x.r->>'investment_insights');
  if v_mismatch <> 0 then
    raise exception 'Patch 011 rollback aborted: % global_markets row(s) failed post-rollback equality check.', v_mismatch;
  end if;

  raise notice 'Patch 011 rollback complete: restored % authors, % articles_metadata, % articles_content_only, % global_markets rows.',
    v_exp_authors, v_exp_meta, v_exp_content, v_exp_markets;
end $rollback$;

commit;
*/
