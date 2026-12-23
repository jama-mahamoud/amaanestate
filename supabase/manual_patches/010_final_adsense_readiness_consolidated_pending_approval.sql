-- ============================================================================
-- AMAAN ESTATE — PATCH 010 (FINAL HARDENED REVISION — PENDING APPROVAL)
-- ONE-PASS FINAL ADSENSE READINESS REMEDIATION:
--   1. Author attribution: Ensure 'AMAAN ESTATE Editorial Desk' exists
--      (WITHOUT overwriting an existing curated profile), reassign all
--      articles referencing the 4 fictional personas, and DEACTIVATE
--      (active = false) those 4 author records instead of deleting them.
--   2. OpenAI image hotlinks: Replace ONLY offending images.openai.com /
--      oaidalleapi URLs per individual column and per individual gallery
--      element (supports BOTH JSON string elements AND JSON object elements
--      with url/src/image_url/image/href keys, preserving all valid elements,
--      valid object properties, captions, alt text, and exact ordering).
--      NEVER silently drops or strips offending gallery elements: if any
--      offending gallery image lacks a verified replacement URL, the helper
--      raises an exception and aborts the entire atomic transaction.
--   3. San Francisco comparison city card (f5eb6322-...): Unconditionally
--      replaces the flagged watermarked ("© Schally") or OpenAI URL on this
--      exact row with the canonical HTTPS URL:
--      https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.jpg
--      (satisfies CHECK image_url ~* '^https://' on global_market_comparison_cities).
--   4. Dubai football stars article: Replace paid Unsplash+
--      (plus.unsplash.com/premium_photo-*) featured/OG image with
--      /images/articles/dubai-football-stars-luxury-homes.jpg
--      (only on offending columns). In a separate Part 3B UPDATE touching
--      only gallery_images, remove ONLY the approved paid Unsplash+ item at
--      gallery_images[1], preserving gallery_images[0] verbatim (Option 3).
-- ============================================================================
-- IMPORTANT: DO NOT EXECUTE AUTOMATICALLY.
-- DEPLOY FIRST (verify HTTP 200 BEFORE flipping v_new_assets_verified_http_200):
--   1. https://www.amaanestate.com/images/articles/dubai-football-stars-luxury-homes.jpg
--   2. https://www.amaanestate.com/images/articles/dubai-football-stars-luxury-homes.webp
--   3. https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.jpg
--   4. https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.webp
-- All 23 other replacement images under public/images/ returned HTTP 200 on
-- https://www.amaanestate.com in the 2026-12-20 live audit.
--
-- EXECUTION ORDER:
--   1. Run SECTION A (read-only schema, FK, trigger, constraint, gallery & row preflight).
--   2. Run SECTION B (read-only lossless JSON backup export) and SAVE the JSON
--      output locally BEFORE running Section C. PostgreSQL CANNOT roll back a
--      committed transaction without this saved backup.
--   3. After deploying the two new image pairs and confirming HTTP 200 on both,
--      set v_new_assets_verified_http_200 := true inside Section C Part 0.
--   4. Run SECTION C (single atomic BEGIN ... COMMIT transaction).
--   5. Run SECTION D (read-only post-flight verification).
--   6. Keep SECTION E (exact lossless post-commit rollback SQL) for emergency
--      restore using the saved JSON backup from Section B.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY PRE-FLIGHT DIAGNOSTICS
-- ----------------------------------------------------------------------------

-- A1. Verify required tables & columns exist before writing
select
  table_name,
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'authors' and column_name in ('id','profile_id','name','slug','title','bio','avatar_url','email','twitter_url','linkedin_url','active','created_at','updated_at'))
    or (table_name = 'articles' and column_name in ('id','slug','status','author_id','featured_image','featured_image_alt','featured_image_caption','gallery_images','og_image','updated_at'))
    or (table_name = 'global_markets' and column_name in ('id','country_slug','slug','status','cover_image','cover_image_alt','social_image','social_image_alt','updated_at'))
    or (table_name = 'global_market_comparisons' and column_name in ('id','slug','status','social_image','social_image_alt','updated_at'))
    or (table_name = 'global_market_comparison_cities' and column_name in ('id','comparison_id','city_slot','city_name','image_url','image_alt','updated_at'))
  )
order by table_name, column_name;

-- A2. Inspect ALL foreign keys across the database referencing public.authors
select
  con.conname as constraint_name,
  src_ns.nspname || '.' || src.relname as referencing_table,
  array_agg(att.attname order by u.ord) as referencing_columns,
  pg_get_constraintdef(con.oid) as fk_definition
from pg_constraint con
join pg_class src on src.oid = con.conrelid
join pg_namespace src_ns on src_ns.oid = src.relnamespace
join unnest(con.conkey) with ordinality as u(attnum, ord) on true
join pg_attribute att on att.attrelid = con.conrelid and att.attnum = u.attnum
where con.contype = 'f'
  and con.confrelid = 'public.authors'::regclass
group by con.conname, src_ns.nspname, src.relname, con.oid
order by referencing_table, constraint_name;

-- A3. Inspect CHECK constraints & triggers on all target tables
select
  cls.relname as table_name,
  con.conname as constraint_name,
  con.contype as type,
  pg_get_constraintdef(con.oid) as definition
from pg_constraint con
join pg_class cls on cls.oid = con.conrelid
join pg_namespace ns on ns.oid = cls.relnamespace
where ns.nspname = 'public'
  and cls.relname in ('authors','articles','global_markets','global_market_comparisons','global_market_comparison_cities')
  and con.contype in ('c','f','u')
order by cls.relname, con.contype, con.conname;

select
  cls.relname as table_name,
  trg.tgname as trigger_name,
  pg_get_triggerdef(trg.oid) as trigger_definition
from pg_trigger trg
join pg_class cls on cls.oid = trg.tgrelid
join pg_namespace ns on ns.oid = cls.relnamespace
where ns.nspname = 'public'
  and not trg.tgisinternal
  and cls.relname in ('authors','articles','global_markets','global_market_comparisons','global_market_comparison_cities')
order by cls.relname, trg.tgname;

-- A4. Inspect ALL author records and article counts across ALL statuses
select
  a.id,
  a.slug,
  a.name,
  a.active,
  a.profile_id,
  count(art.id) as total_articles,
  count(art.id) filter (where art.status = 'published') as published_articles,
  count(art.id) filter (where art.status = 'scheduled') as scheduled_articles,
  count(art.id) filter (where art.status = 'draft') as draft_articles
from public.authors a
left join public.articles art on art.author_id = a.id
group by a.id, a.slug, a.name, a.active, a.profile_id
order by total_articles desc, a.slug asc;

-- A5. List EVERY article of ANY status currently referencing the 4 fictional personas
select
  art.id,
  art.slug,
  art.status,
  art.author_id,
  a.slug as author_slug,
  a.name as author_name
from public.articles art
join public.authors a on a.id = art.author_id
where a.slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
   or lower(a.name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
order by art.status, art.slug;

-- A6. Inspect ALL OpenAI image URLs across ALL statuses and ALL image columns
--     (surfaces draft / archived / scheduled rows, including the global_markets row that stopped Patch 009)
select
  'articles' as tbl,
  id,
  slug,
  status,
  (coalesce(featured_image, '') ~* '(images\.openai\.com|oaidalleapi)') as bad_col_1,
  (coalesce(og_image, '') ~* '(images\.openai\.com|oaidalleapi)') as bad_col_2,
  (coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)') as bad_gallery,
  featured_image as col_1,
  og_image as col_2,
  gallery_images::text as col_3
from public.articles
where coalesce(featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
   or coalesce(og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
   or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
union all
select
  'global_markets' as tbl,
  id,
  country_slug || '/' || slug as slug,
  status,
  (coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'),
  (coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'),
  false,
  cover_image,
  social_image,
  null
from public.global_markets
where coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
   or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
union all
select
  'global_market_comparisons' as tbl,
  id,
  slug,
  status,
  false,
  (coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'),
  false,
  null,
  social_image,
  null
from public.global_market_comparisons
where coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
union all
select
  'global_market_comparison_cities' as tbl,
  c.id,
  cmp.slug || ' [' || c.city_slot || ': ' || c.city_name || ']' as slug,
  cmp.status,
  (coalesce(c.image_url, '') ~* '(images\.openai\.com|oaidalleapi)'),
  false,
  false,
  c.image_url,
  null,
  null
from public.global_market_comparison_cities c
join public.global_market_comparisons cmp on cmp.id = c.comparison_id
where coalesce(c.image_url, '') ~* '(images\.openai\.com|oaidalleapi)'
order by tbl, status, slug;

-- A6b. Detailed gallery_images STRUCTURE report across ALL non-empty / non-array / offending rows
select
  art.id,
  art.slug,
  art.status,
  (art.gallery_images is null) as is_sql_null,
  jsonb_typeof(art.gallery_images) as column_json_type,
  case
    when art.gallery_images is not null and jsonb_typeof(art.gallery_images) = 'array'
      then jsonb_array_length(art.gallery_images)
    else null
  end as array_len,
  case
    when art.gallery_images is not null and jsonb_typeof(art.gallery_images) = 'array'
      then (
        select array_agg(distinct jsonb_typeof(e.elem) order by jsonb_typeof(e.elem))
        from jsonb_array_elements(art.gallery_images) as e(elem)
      )
    else null
  end as element_types,
  case
    when art.gallery_images is not null and jsonb_typeof(art.gallery_images) = 'array'
      then (
        select array_agg(distinct k order by k)
        from jsonb_array_elements(art.gallery_images) as e(elem)
        cross join lateral jsonb_object_keys(
          case when jsonb_typeof(e.elem) = 'object' then e.elem else '{}'::jsonb end
        ) as k
      )
    else null
  end as object_keys,
  case
    when art.gallery_images is not null and jsonb_typeof(art.gallery_images) = 'array'
      then (
        select count(*)
        from jsonb_array_elements(art.gallery_images) as e(elem)
        where e.elem::text ~* '(images\.openai\.com|oaidalleapi)'
      )
    else null
  end as offending_elements,
  case
    when coalesce(art.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      or art.gallery_images is null
      or jsonb_typeof(art.gallery_images) <> 'array'
      then art.gallery_images
    else null
  end as sample_structure
from public.articles art
where case
        when art.gallery_images is null then true
        when jsonb_typeof(art.gallery_images) = 'array'
          then jsonb_array_length(art.gallery_images) > 0
        else true
      end
order by
  (coalesce(art.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)') desc,
  art.slug;

-- A7a. Inspect paid Unsplash+ URLs across ALL articles (any status)
select
  id,
  slug,
  status,
  featured_image,
  featured_image_alt,
  og_image,
  gallery_images
from public.articles
where slug = 'football-stars-buying-property-in-dubai-inside-the-luxury-homes-trend'
   or id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
   or coalesce(featured_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
   or coalesce(og_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
   or coalesce(gallery_images::text, '') ~* 'plus\.unsplash\.com/premium_photo-'
order by slug;

-- A7b. Inspect CURRENT San Francisco City A URL AND any reference to the watermarked "© Schally" file
select
  'target_sf_city_a' as check_type,
  c.id,
  cmp.slug || ' [' || c.city_slot || ': ' || c.city_name || ']' as label,
  cmp.status,
  c.image_url,
  c.image_alt,
  c.updated_at
from public.global_market_comparison_cities c
join public.global_market_comparisons cmp on cmp.id = c.comparison_id
where c.id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid
union all
select
  'other_city_watermarked_ref',
  c.id,
  cmp.slug || ' [' || c.city_slot || ': ' || c.city_name || ']',
  cmp.status,
  c.image_url,
  c.image_alt,
  c.updated_at
from public.global_market_comparison_cities c
join public.global_market_comparisons cmp on cmp.id = c.comparison_id
where c.id <> 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid
  and coalesce(c.image_url, '') ~* 'san-francisco-residential-hills'
union all
select
  'comparison_watermarked_ref',
  cmp.id,
  cmp.slug,
  cmp.status,
  cmp.social_image,
  cmp.social_image_alt,
  cmp.updated_at
from public.global_market_comparisons cmp
where coalesce(cmp.social_image, '') ~* 'san-francisco-residential-hills'
union all
select
  'global_market_watermarked_ref',
  gm.id,
  gm.country_slug || '/' || gm.slug,
  gm.status,
  coalesce(gm.cover_image, gm.social_image),
  coalesce(gm.cover_image_alt, gm.social_image_alt),
  gm.updated_at
from public.global_markets gm
where coalesce(gm.cover_image, '') ~* 'san-francisco-residential-hills'
   or coalesce(gm.social_image, '') ~* 'san-francisco-residential-hills'
union all
select
  'article_watermarked_ref',
  art.id,
  art.slug,
  art.status,
  art.featured_image,
  art.featured_image_alt,
  art.updated_at
from public.articles art
where coalesce(art.featured_image, '') ~* 'san-francisco-residential-hills'
   or coalesce(art.og_image, '') ~* 'san-francisco-residential-hills'
   or coalesce(art.gallery_images::text, '') ~* 'san-francisco-residential-hills';

-- A8. Verify every target UUID in Patch 010 Part 2 actually exists
with expected_targets(tbl, id, label) as (
  values
    ('articles', '01da9bb3-9663-42ef-bc6c-17332800a7fc'::uuid, 'pestana-cr7-paris'),
    ('articles', '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid, 'dubai-football-stars'),
    ('articles', '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid, 'nidaamka-cluster-ka'),
    ('articles', '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid, 'what-is-amaanestate'),
    ('articles', 'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid, 'ethiopia-regional-rental-cities'),
    ('articles', '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid, 'london-luxury-flat-glut'),
    ('articles', 'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid, 'toronto-vs-washington-dc'),
    ('global_markets', 'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid, 'china'),
    ('global_markets', 'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid, 'ethiopia'),
    ('global_markets', '291ec437-5904-4bc8-bce8-18b323447f34'::uuid, 'japan'),
    ('global_markets', 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid, 'united-kingdom'),
    ('global_market_comparisons', '6dddd48b-8c22-4173-8445-0fd3375a9544'::uuid, 'toronto-vs-vancouver'),
    ('global_market_comparisons', '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'::uuid, 'islamabad-vs-new-delhi'),
    ('global_market_comparisons', 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'::uuid, 'london-vs-berlin'),
    ('global_market_comparisons', '041619c1-b9a5-4fd7-b9ce-58ca45c61862'::uuid, 'toledo-vs-cleveland'),
    ('global_market_comparisons', 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid, 'san-francisco-vs-manhattan'),
    ('global_market_comparison_cities', 'e23a22d4-729c-432b-b156-fbd59abefd76'::uuid, 'toronto'),
    ('global_market_comparison_cities', 'a3a06575-45f9-4bd7-aea4-9090bf91d423'::uuid, 'vancouver'),
    ('global_market_comparison_cities', '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid, 'islamabad'),
    ('global_market_comparison_cities', '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid, 'new-delhi'),
    ('global_market_comparison_cities', '94f7152e-162b-4185-9875-d4cd0c461749'::uuid, 'london'),
    ('global_market_comparison_cities', '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid, 'berlin'),
    ('global_market_comparison_cities', 'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'::uuid, 'toledo'),
    ('global_market_comparison_cities', 'b070da5a-afe3-46ee-98ad-9feca0d5884a'::uuid, 'cleveland'),
    ('global_market_comparison_cities', 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid, 'san-francisco'),
    ('global_market_comparison_cities', '308557a3-3832-4474-a31c-3600dde4c83b'::uuid, 'manhattan')
)
select
  e.tbl,
  e.id,
  e.label,
  case e.tbl
    when 'articles' then exists (select 1 from public.articles t where t.id = e.id)
    when 'global_markets' then exists (select 1 from public.global_markets t where t.id = e.id)
    when 'global_market_comparisons' then exists (select 1 from public.global_market_comparisons t where t.id = e.id)
    when 'global_market_comparison_cities' then exists (select 1 from public.global_market_comparison_cities t where t.id = e.id)
  end as row_exists
from expected_targets e
order by row_exists asc, e.tbl, e.label;

-- ----------------------------------------------------------------------------
-- SECTION B: LOSSLESS READ-ONLY BACKUP EXPORT (SAVE THIS JSON BEFORE SECTION C!)
-- Distinguishes SQL NULL from JSON 'null'::jsonb via `gallery_images_is_sql_null`,
-- preserves empty strings ('') vs SQL NULL on all text columns, and records
-- `editorial_desk_existed_at_backup` for exact rollback compatibility.
-- ----------------------------------------------------------------------------
select jsonb_build_object(
  'exported_at', now(),
  'patch', '010',
  'backup_schema_version', 2,
  'editorial_desk_existed_at_backup', exists (
    select 1 from public.authors where slug = 'amaan-estate-editorial-desk'
  ),
  'authors', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id,
      'profile_id', a.profile_id,
      'name', a.name,
      'slug', a.slug,
      'title', a.title,
      'bio', a.bio,
      'avatar_url', a.avatar_url,
      'email', a.email,
      'twitter_url', a.twitter_url,
      'linkedin_url', a.linkedin_url,
      'active', a.active,
      'created_at', a.created_at,
      'updated_at', a.updated_at
    ) order by a.slug)
    from public.authors a
    where a.slug in (
      'amaan-estate-editorial-desk',
      'kenji-takahashi',
      'eleanor-vance',
      'marcus-thorne',
      'nadia-al-mansoor'
    )
       or lower(a.name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
  ), '[]'::jsonb),
  'articles', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', art.id,
      'slug', art.slug,
      'status', art.status,
      'author_id', art.author_id,
      'featured_image', art.featured_image,
      'featured_image_alt', art.featured_image_alt,
      'featured_image_caption', art.featured_image_caption,
      'gallery_images_is_sql_null', (art.gallery_images is null),
      'gallery_images', art.gallery_images,
      'og_image', art.og_image,
      'updated_at', art.updated_at
    ) order by art.slug)
    from public.articles art
    where art.id in (
        '01da9bb3-9663-42ef-bc6c-17332800a7fc'::uuid,
        '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid,
        '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
        'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid,
        '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid,
        'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid
      )
       or art.slug = 'football-stars-buying-property-in-dubai-inside-the-luxury-homes-trend'
       or art.id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
       or art.author_id in (
         select id from public.authors
         where slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
            or lower(name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
       )
       or coalesce(art.featured_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com/premium_photo-|san-francisco-residential-hills)'
       or coalesce(art.og_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com/premium_photo-|san-francisco-residential-hills)'
       or coalesce(art.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com/premium_photo-|san-francisco-residential-hills)'
  ), '[]'::jsonb),
  'global_markets', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', gm.id,
      'country_slug', gm.country_slug,
      'slug', gm.slug,
      'status', gm.status,
      'cover_image', gm.cover_image,
      'cover_image_alt', gm.cover_image_alt,
      'social_image', gm.social_image,
      'social_image_alt', gm.social_image_alt,
      'updated_at', gm.updated_at
    ) order by gm.country_slug, gm.slug)
    from public.global_markets gm
    where gm.id in (
        'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid,
        'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid,
        '291ec437-5904-4bc8-bce8-18b323447f34'::uuid,
        'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid
      )
       or coalesce(gm.cover_image, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)'
       or coalesce(gm.social_image, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)'
  ), '[]'::jsonb),
  'global_market_comparisons', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', cmp.id,
      'slug', cmp.slug,
      'status', cmp.status,
      'social_image', cmp.social_image,
      'social_image_alt', cmp.social_image_alt,
      'updated_at', cmp.updated_at
    ) order by cmp.slug)
    from public.global_market_comparisons cmp
    where cmp.id in (
        '6dddd48b-8c22-4173-8445-0fd3375a9544'::uuid,
        '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'::uuid,
        'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'::uuid,
        '041619c1-b9a5-4fd7-b9ce-58ca45c61862'::uuid,
        'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
      )
       or coalesce(cmp.social_image, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)'
  ), '[]'::jsonb),
  'global_market_comparison_cities', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'comparison_id', c.comparison_id,
      'city_slot', c.city_slot,
      'city_name', c.city_name,
      'image_url', c.image_url,
      'image_alt', c.image_alt,
      'updated_at', c.updated_at
    ) order by c.comparison_id, c.city_slot)
    from public.global_market_comparison_cities c
    where c.id in (
        'e23a22d4-729c-432b-b156-fbd59abefd76'::uuid,
        'a3a06575-45f9-4bd7-aea4-9090bf91d423'::uuid,
        '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid,
        '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid,
        '94f7152e-162b-4185-9875-d4cd0c461749'::uuid,
        '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid,
        'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'::uuid,
        'b070da5a-afe3-46ee-98ad-9feca0d5884a'::uuid,
        'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid,
        '308557a3-3832-4474-a31c-3600dde4c83b'::uuid
      )
       or coalesce(c.image_url, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)'
  ), '[]'::jsonb)
) as patch_010_backup_json;

-- ----------------------------------------------------------------------------
-- SECTION C: FINAL HARDENED ATOMIC REMEDIATION TRANSACTION
-- If ANY assertion fails, PostgreSQL rolls back the entire transaction
-- automatically BEFORE COMMIT. Once COMMIT succeeds, rollback requires the
-- saved Section B JSON backup (see Section E).
-- ----------------------------------------------------------------------------
begin;

-- ============================================================================
-- PART 0: PRE-WRITE SAFETY INTERLOCK, SCHEMA GUARD & TEMP GALLERY REWRITER
-- ============================================================================
do $$
declare
  -- Flip to TRUE ONLY after deploying and verifying HTTP 200 on:
  --   https://www.amaanestate.com/images/articles/dubai-football-stars-luxury-homes.jpg
  --   https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.jpg
  v_new_assets_verified_http_200 boolean := false;
  v_missing_cols integer;
  v_bad_gallery_types integer;
  v_unexpected_author_fks integer;
begin
  if not v_new_assets_verified_http_200 then
    raise exception 'Patch 010 safety interlock: deploy the two new local image pairs and verify HTTP 200 first, then set v_new_assets_verified_http_200 := true.';
  end if;

  select count(*) into v_missing_cols
  from (
    values
      ('authors','active'),
      ('authors','slug'),
      ('articles','author_id'),
      ('articles','featured_image'),
      ('articles','featured_image_alt'),
      ('articles','gallery_images'),
      ('articles','og_image'),
      ('global_markets','cover_image'),
      ('global_markets','cover_image_alt'),
      ('global_markets','social_image'),
      ('global_markets','social_image_alt'),
      ('global_market_comparisons','social_image'),
      ('global_market_comparisons','social_image_alt'),
      ('global_market_comparison_cities','image_url'),
      ('global_market_comparison_cities','image_alt')
  ) as req(tbl, col)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = req.tbl and c.column_name = req.col
  );

  if v_missing_cols > 0 then
    raise exception 'Patch 010 aborted: % required column(s) missing from public schema. Check Section A1.', v_missing_cols;
  end if;

  select count(*) into v_bad_gallery_types
  from public.articles
  where gallery_images is not null
    and jsonb_typeof(gallery_images) <> 'array'
    and coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com/premium_photo-)';

  if v_bad_gallery_types > 0 then
    raise exception 'Patch 010 aborted: % article(s) have non-array gallery_images containing OpenAI or Unsplash+ URLs. Inspect Section A6b.', v_bad_gallery_types;
  end if;

  select count(*) into v_unexpected_author_fks
  from pg_constraint con
  where con.contype = 'f'
    and con.confrelid = 'public.authors'::regclass
    and con.conrelid <> 'public.articles'::regclass;

  if v_unexpected_author_fks > 0 then
    raise notice 'Patch 010 NOTICE: % additional FK(s) reference public.authors beyond public.articles — fictional author records are deactivated (not deleted), so referential integrity is preserved.', v_unexpected_author_fks;
  end if;
end $$;

-- Session-scoped helper (lives only in pg_temp; zero permanent DDL in public).
-- Handles BOTH string elements AND object elements (url/src/image_url/image/href),
-- preserving all valid entries, valid object properties, and original order.
-- Raises an exception and ABORTS the transaction whenever:
--   * an offending OpenAI URL has no corresponding verified replacement asset
--   * a supplied replacement URL is NULL, empty, or itself an OpenAI URL
--   * an offending OpenAI URL appears inside an unknown/nested key
--   * an unsupported gallery element type contains an OpenAI URL
--   * output array length differs from input array length (zero silent drops)
create or replace function pg_temp.patch010_rewrite_gallery(
  p_gallery jsonb,
  p_replacements text[],
  p_context text default null
)
returns jsonb
language plpgsql
as $$
declare
  v_oai_re constant text := '(images\.openai\.com|oaidalleapi)';
  v_url_keys constant text[] := array['url', 'src', 'image_url', 'image', 'href'];
  v_ctx text := coalesce(nullif(btrim(p_context), ''), 'unspecified gallery');
  v_repl_count integer := coalesce(array_length(p_replacements, 1), 0);
  v_offending_idx integer := 0;
  v_repl_url text;
  v_result jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_new_elem jsonb;
  v_matched_keys text[];
  v_key text;
begin
  if p_gallery is null then
    return null;
  end if;

  if jsonb_typeof(p_gallery) <> 'array' then
    raise exception 'Patch 010 aborted (%): expected gallery_images JSON array, got %.',
      v_ctx, jsonb_typeof(p_gallery);
  end if;

  for v_elem in
    select e.elem
    from jsonb_array_elements(p_gallery) with ordinality as e(elem, ord)
    order by e.ord
  loop
    if jsonb_typeof(v_elem) = 'string' then
      if (v_elem #>> '{}') ~* v_oai_re then
        v_offending_idx := v_offending_idx + 1;
        if v_offending_idx > v_repl_count then
          raise exception 'Patch 010 aborted (%): offending gallery image #% has no verified replacement asset (% replacement(s) supplied). Refusing to silently remove gallery image: %',
            v_ctx, v_offending_idx, v_repl_count, v_elem::text;
        end if;

        v_repl_url := p_replacements[v_offending_idx];
        if v_repl_url is null or btrim(v_repl_url) = '' then
          raise exception 'Patch 010 aborted (%): replacement asset #% is NULL or empty for offending gallery image. Refusing to drop or corrupt gallery element.',
            v_ctx, v_offending_idx;
        end if;

        if v_repl_url ~* v_oai_re then
          raise exception 'Patch 010 aborted (%): replacement asset #% itself matches an OpenAI URL (%).',
            v_ctx, v_offending_idx, v_repl_url;
        end if;

        v_result := v_result || jsonb_build_array(to_jsonb(v_repl_url));
      else
        v_result := v_result || jsonb_build_array(v_elem);
      end if;

    elsif jsonb_typeof(v_elem) = 'object' then
      if v_elem::text ~* v_oai_re then
        v_matched_keys := array(
          select k
          from unnest(v_url_keys) as k
          where v_elem ? k
            and jsonb_typeof(v_elem->k) = 'string'
            and (v_elem->>k) ~* v_oai_re
        );

        if coalesce(array_length(v_matched_keys, 1), 0) = 0 then
          raise exception 'Patch 010 aborted (%): gallery object contains OpenAI URL outside recognized keys (%): %',
            v_ctx, array_to_string(v_url_keys, ', '), v_elem::text;
        end if;

        v_offending_idx := v_offending_idx + 1;
        if v_offending_idx > v_repl_count then
          raise exception 'Patch 010 aborted (%): offending gallery object #% has no verified replacement asset (% replacement(s) supplied). Refusing to strip keys or drop gallery element: %',
            v_ctx, v_offending_idx, v_repl_count, v_elem::text;
        end if;

        v_repl_url := p_replacements[v_offending_idx];
        if v_repl_url is null or btrim(v_repl_url) = '' then
          raise exception 'Patch 010 aborted (%): replacement asset #% is NULL or empty for offending gallery object. Refusing to strip keys or drop gallery element.',
            v_ctx, v_offending_idx;
        end if;

        if v_repl_url ~* v_oai_re then
          raise exception 'Patch 010 aborted (%): replacement asset #% itself matches an OpenAI URL (%).',
            v_ctx, v_offending_idx, v_repl_url;
        end if;

        v_new_elem := v_elem;
        foreach v_key in array v_matched_keys loop
          v_new_elem := jsonb_set(v_new_elem, array[v_key], to_jsonb(v_repl_url), false);
        end loop;

        if v_new_elem::text ~* v_oai_re then
          raise exception 'Patch 010 aborted (%): gallery object still contains OpenAI URL after key replacement: %',
            v_ctx, v_new_elem::text;
        end if;

        v_result := v_result || jsonb_build_array(v_new_elem);
      else
        v_result := v_result || jsonb_build_array(v_elem);
      end if;

    else
      if v_elem::text ~* v_oai_re then
        raise exception 'Patch 010 aborted (%): unsupported gallery element type (%) contains OpenAI URL: %',
          v_ctx, jsonb_typeof(v_elem), v_elem::text;
      end if;
      v_result := v_result || jsonb_build_array(v_elem);
    end if;
  end loop;

  if jsonb_array_length(v_result) <> jsonb_array_length(p_gallery) then
    raise exception 'Patch 010 aborted (%): gallery element count changed (% -> %); refusing to drop any gallery element.',
      v_ctx, jsonb_array_length(p_gallery), jsonb_array_length(v_result);
  end if;

  if v_result::text ~* v_oai_re then
    raise exception 'Patch 010 aborted (%): rewritten gallery_images still contains an OpenAI URL.',
      v_ctx;
  end if;

  if v_offending_idx < v_repl_count then
    raise notice 'Patch 010 NOTICE (%): replaced % offending gallery image(s); % supplied replacement(s) unused.',
      v_ctx, v_offending_idx, v_repl_count - v_offending_idx;
  end if;

  return v_result;
end;
$$;

-- Single-purpose approved removal helper (Option 3 — Dubai article ONLY).
-- Leaves pg_temp.patch010_rewrite_gallery's strict zero-drop invariant untouched.
-- Removes ONLY gallery_images[1] (paid Unsplash+) on UUID 1d3e137a-... and
-- preserves gallery_images[0] verbatim. Uses separate sequential IF guards so
-- jsonb_array_length() and element indexing are NEVER evaluated via OR on an
-- unverified type or length. Aborts on ANY unexpected state.
create or replace function pg_temp.patch010_remove_dubai_unsplash_plus_gallery_item(
  p_article_id uuid,
  p_gallery jsonb
)
returns jsonb
language plpgsql
as $$
declare
  v_target_id constant uuid := '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid;
  v_keep_url constant text := 'https://images.unsplash.com/photo-1546412414-8035e1776c9a?q=80&w=870&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D';
  v_remove_url constant text := 'https://plus.unsplash.com/premium_photo-1661919068698-40e7b78f196a?q=80&w=870&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D';
  v_len integer;
  v_result jsonb;
begin
  if p_article_id is distinct from v_target_id then
    raise exception 'Patch 010 aborted: approved Unsplash+ gallery removal is locked to %, got %.',
      v_target_id, coalesce(p_article_id::text, '<NULL>');
  end if;

  if p_gallery is null then
    raise exception 'Patch 010 aborted (Dubai gallery): expected JSON array, got SQL NULL.';
  end if;

  if jsonb_typeof(p_gallery) <> 'array' then
    raise exception 'Patch 010 aborted (Dubai gallery): expected JSON array, got %.',
      jsonb_typeof(p_gallery);
  end if;

  v_len := jsonb_array_length(p_gallery);

  -- Idempotent guard if already remediated to the exact 1-item array
  if v_len = 1 then
    if jsonb_typeof(p_gallery->0) = 'string' then
      if (p_gallery->>0) = v_keep_url then
        raise notice 'Patch 010 [Part 3B]: Dubai gallery_images already holds the exact 1 preserved item; no removal needed.';
        return p_gallery;
      end if;
    end if;
  end if;

  if v_len <> 2 then
    raise exception 'Patch 010 aborted (Dubai gallery): expected 2 items before approved removal, got %.',
      v_len;
  end if;

  if jsonb_typeof(p_gallery->0) <> 'string' then
    raise exception 'Patch 010 aborted (Dubai gallery): gallery_images[0] has JSON type %, expected string.',
      jsonb_typeof(p_gallery->0);
  end if;

  if (p_gallery->>0) is distinct from v_keep_url then
    raise exception 'Patch 010 aborted (Dubai gallery): gallery_images[0] changed from expected preserved URL; refusing to alter: %',
      p_gallery->>0;
  end if;

  if jsonb_typeof(p_gallery->1) <> 'string' then
    raise exception 'Patch 010 aborted (Dubai gallery): gallery_images[1] has JSON type %, expected string.',
      jsonb_typeof(p_gallery->1);
  end if;

  if (p_gallery->>1) is distinct from v_remove_url then
    raise exception 'Patch 010 aborted (Dubai gallery): gallery_images[1] does not match approved paid Unsplash+ URL; refusing to remove: %',
      p_gallery->>1;
  end if;

  v_result := jsonb_build_array(p_gallery->0);

  if jsonb_array_length(v_result) <> 1 then
    raise exception 'Patch 010 aborted (Dubai gallery): expected 1 item after removal, got %.',
      jsonb_array_length(v_result);
  end if;

  if (v_result->0) is distinct from (p_gallery->0) then
    raise exception 'Patch 010 aborted (Dubai gallery): post-removal gallery_images[0] does not match original element.';
  end if;

  if v_result::text ~* 'plus\.unsplash\.com/premium_photo-' then
    raise exception 'Patch 010 aborted (Dubai gallery): paid Unsplash+ URL still present after removal.';
  end if;

  return v_result;
end;
$$;

-- ============================================================================
-- PART 1: AUTHOR ATTRIBUTION -> 'AMAAN ESTATE Editorial Desk'
--   * Preserves any existing Editorial Desk profile fields (NO overwrite).
--   * Reassigns articles referencing the 4 fictional personas.
--   * Deactivates (active = false) the 4 fictional author rows (NO DELETE).
-- ============================================================================
insert into public.authors (
  name,
  slug,
  title,
  bio,
  avatar_url,
  email,
  twitter_url,
  linkedin_url,
  active
)
values (
  'AMAAN ESTATE Editorial Desk',
  'amaan-estate-editorial-desk',
  'Institutional Research & Market Reporting',
  'Organizational research and editorial reporting desk covering global real estate capital markets, urban architecture, housing supply, and construction technology under AMAAN ESTATE editorial governance.',
  '/images/amaanestate-logo.png',
  'info@amaanestate.com',
  null,
  'https://linkedin.com/company/amaanestate',
  true
)
on conflict (slug) do nothing;

do $$
declare
  v_editorial_desk_id uuid;
  v_editorial_desk_active boolean;
  v_reassigned integer;
  v_remaining_fictional_all integer;
  v_deactivated_authors integer;
begin
  select id, active into v_editorial_desk_id, v_editorial_desk_active
  from public.authors
  where slug = 'amaan-estate-editorial-desk'
  limit 1;

  if v_editorial_desk_id is null then
    raise exception 'Patch 010 aborted: AMAAN ESTATE Editorial Desk author record missing.';
  end if;

  if not v_editorial_desk_active then
    update public.authors
    set active = true
    where id = v_editorial_desk_id;
    raise notice 'Patch 010 [Part 1]: reactivated existing AMAAN ESTATE Editorial Desk record (profile fields preserved).';
  else
    raise notice 'Patch 010 [Part 1]: existing active AMAAN ESTATE Editorial Desk record preserved untouched.';
  end if;

  update public.articles
  set author_id = v_editorial_desk_id
  where author_id in (
    select id
    from public.authors
    where id <> v_editorial_desk_id
      and (
        slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
        or lower(name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
      )
  );
  get diagnostics v_reassigned = row_count;
  raise notice 'Patch 010 [Part 1]: reassigned % article(s) to AMAAN ESTATE Editorial Desk.', v_reassigned;

  select count(*) into v_remaining_fictional_all
  from public.articles art
  join public.authors a on a.id = art.author_id
  where a.slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
     or lower(a.name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)';

  if v_remaining_fictional_all > 0 then
    raise exception 'Patch 010 aborted: % article(s) (any status) still reference fictional authors.', v_remaining_fictional_all;
  end if;

  -- Deactivate rather than DELETE so historical FK integrity & rollback stay intact
  update public.authors
  set active = false
  where id <> v_editorial_desk_id
    and active = true
    and (
      slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
      or lower(name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
    );
  get diagnostics v_deactivated_authors = row_count;
  raise notice 'Patch 010 [Part 1]: deactivated % fictional author record(s) (active = false; zero rows deleted).', v_deactivated_authors;
end $$;

-- ============================================================================
-- PART 2: SURGICAL PER-COLUMN & PER-ELEMENT IMAGE REMEDIATION
--   * Valid featured_image, og_image, cover_image, social_image, image_url,
--     alt text, and captions are NEVER overwritten.
--   * gallery_images uses pg_temp.patch010_rewrite_gallery to handle BOTH
--     string AND object elements without losing valid entries or ordering.
-- ============================================================================

-- 2A.1 pestana-cr7-paris-hotel
update public.articles a
set
  featured_image = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/pestana-cr7-paris-hotel-2027.jpg'
    else a.featured_image
  end,
  featured_image_alt = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Contemporary commercial and mixed-use buildings along the Paris Rive Gauche district near Gare d''Austerlitz, Paris'
    else a.featured_image_alt
  end,
  og_image = case
    when coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/pestana-cr7-paris-hotel-2027.jpg'
    else a.og_image
  end,
  -- gallery_images is [] in the 2026-12-15 backup; no gallery replacement asset is configured.
  -- If live DB unexpectedly contains an OpenAI URL in gallery_images, the helper ABORTS.
  gallery_images = case
    when coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      then pg_temp.patch010_rewrite_gallery(
        a.gallery_images,
        null::text[],
        'articles: pestana-cr7-paris-hotel (01da9bb3-9663-42ef-bc6c-17332800a7fc)'
      )
    else a.gallery_images
  end
where a.id = '01da9bb3-9663-42ef-bc6c-17332800a7fc'::uuid
  and (
    coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

-- 2A.2 nidaamka-cluster-ka-deegaanka-soomaalida
update public.articles a
set
  featured_image = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/somali-region-cluster-development.jpg'
    else a.featured_image
  end,
  featured_image_alt = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Dhismayaal ganacsi iyo waddooyin magaalo oo ku yaalla Jigjiga, Deegaanka Soomaalida ee Itoobiya'
    else a.featured_image_alt
  end,
  og_image = case
    when coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/somali-region-cluster-development.jpg'
    else a.og_image
  end,
  -- gallery_images is [] in the 2026-12-15 backup; no gallery replacement asset is configured.
  -- If live DB unexpectedly contains an OpenAI URL in gallery_images, the helper ABORTS.
  gallery_images = case
    when coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      then pg_temp.patch010_rewrite_gallery(
        a.gallery_images,
        null::text[],
        'articles: nidaamka-cluster-ka-deegaanka-soomaalida (9da08072-87bd-4466-9b44-e3307ca4d818)'
      )
    else a.gallery_images
  end
where a.id = '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid
  and (
    coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

-- 2A.3 what-is-amaanestate
update public.articles a
set
  featured_image = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/amaanestate-global-research-platform.jpg'
    else a.featured_image
  end,
  featured_image_alt = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Singapore Marina Bay waterfront and commercial skyline illuminated at dusk'
    else a.featured_image_alt
  end,
  og_image = case
    when coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/amaanestate-global-research-platform.jpg'
    else a.og_image
  end,
  -- gallery_images is [] in the 2026-12-15 backup; no gallery replacement asset is configured.
  -- If live DB unexpectedly contains an OpenAI URL in gallery_images, the helper ABORTS.
  gallery_images = case
    when coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      then pg_temp.patch010_rewrite_gallery(
        a.gallery_images,
        null::text[],
        'articles: what-is-amaanestate (91b71e17-211b-4b49-aafb-6389faa6fc1b)'
      )
    else a.gallery_images
  end
where a.id = '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid
  and (
    coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

-- 2A.4 7-most-affordable-cities-to-rent-a-home-in-ethiopia-in-2026
update public.articles a
set
  featured_image = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/ethiopia-regional-rental-cities-2026.jpg'
    else a.featured_image
  end,
  featured_image_alt = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Panoramic hillside view across low-rise residential neighborhoods in Mekelle, Ethiopia'
    else a.featured_image_alt
  end,
  og_image = case
    when coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/ethiopia-regional-rental-cities-2026.jpg'
    else a.og_image
  end,
  -- gallery_images is [] in the 2026-12-15 backup; no gallery replacement asset is configured.
  -- If live DB unexpectedly contains an OpenAI URL in gallery_images, the helper ABORTS.
  gallery_images = case
    when coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      then pg_temp.patch010_rewrite_gallery(
        a.gallery_images,
        null::text[],
        'articles: 7-most-affordable-cities-to-rent-a-home-in-ethiopia-in-2026 (a866a75b-ce64-4720-a937-9dfacdda65eb)'
      )
    else a.gallery_images
  end
where a.id = 'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid
  and (
    coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

-- 2A.5 london-s-luxury-flat-glut (replaces up to 2 offending gallery items in place; preserves all valid items/props/order)
update public.articles a
set
  featured_image = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/london-zone1-luxury-flat-oversupply-2026.jpg'
    else a.featured_image
  end,
  featured_image_alt = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'High-rise residential apartment towers and regenerated Battersea Power Station corridor in Nine Elms along the River Thames, London'
    else a.featured_image_alt
  end,
  og_image = case
    when coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/london-zone1-luxury-flat-oversupply-2026.jpg'
    else a.og_image
  end,
  gallery_images = case
    when coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      then pg_temp.patch010_rewrite_gallery(
        a.gallery_images,
        array[
          '/images/articles/london-luxury-flats-gallery-vauxhall.jpg',
          '/images/articles/london-luxury-flats-gallery-south-quay.jpg'
        ]::text[],
        'articles: london-s-luxury-flat-glut (04e24f67-cb7f-43ad-8d24-f1da9e69d57b)'
      )
    else a.gallery_images
  end
where a.id = '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid
  and (
    coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

-- 2A.6 toronto-vs-washington-d-c (replaces up to 2 offending gallery items in place; preserves all valid items/props/order)
update public.articles a
set
  featured_image = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/toronto-vs-washington-dc-detached-homes-2026.jpg'
    else a.featured_image
  end,
  featured_image_alt = case
    when coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Historic brick residential rowhouses along 22nd Street NW in Washington, D.C.'
    else a.featured_image_alt
  end,
  og_image = case
    when coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/articles/toronto-vs-washington-dc-detached-homes-2026.jpg'
    else a.og_image
  end,
  gallery_images = case
    when coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      then pg_temp.patch010_rewrite_gallery(
        a.gallery_images,
        array[
          '/images/articles/toronto-dc-gallery-cabbagetown-toronto.jpg',
          '/images/articles/toronto-dc-gallery-washington-dc.jpg'
        ]::text[],
        'articles: toronto-vs-washington-d-c (c880ed66-f505-4185-880f-c90dc0d1f93a)'
      )
    else a.gallery_images
  end
where a.id = 'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid
  and (
    coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

-- 2B. Four published global_markets reports (per-column OpenAI guards)
update public.global_markets
set
  cover_image = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/china-urban-residential-skyline.jpg'
    else cover_image
  end,
  cover_image_alt = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Shanghai Lujiazui high-rise urban skyline at sunset across the Huangpu River in China'
    else cover_image_alt
  end,
  social_image = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/china-urban-residential-skyline.jpg'
    else social_image
  end,
  social_image_alt = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Shanghai Lujiazui high-rise urban skyline at sunset across the Huangpu River in China'
    else social_image_alt
  end
where id = 'c42ab170-0d36-4f24-87d4-ec0d462d9aaa'::uuid
  and (
    coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

update public.global_markets
set
  cover_image = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/addis-ababa-urban-skyline.jpg'
    else cover_image
  end,
  cover_image_alt = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Addis Ababa urban skyline with mid-rise and high-rise residential and commercial buildings in Ethiopia'
    else cover_image_alt
  end,
  social_image = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/addis-ababa-urban-skyline.jpg'
    else social_image
  end,
  social_image_alt = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Addis Ababa urban skyline with mid-rise and high-rise residential and commercial buildings in Ethiopia'
    else social_image_alt
  end
where id = 'c665ad2f-706e-4860-b858-b2ca13c90441'::uuid
  and (
    coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

update public.global_markets
set
  cover_image = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/tokyo-residential-skyline.jpg'
    else cover_image
  end,
  cover_image_alt = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Central Tokyo urban and residential skyline viewed from the Tokyo Metropolitan Government Building in Shinjuku, Japan'
    else cover_image_alt
  end,
  social_image = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/tokyo-residential-skyline.jpg'
    else social_image
  end,
  social_image_alt = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Central Tokyo urban and residential skyline viewed from the Tokyo Metropolitan Government Building in Shinjuku, Japan'
    else social_image_alt
  end
where id = '291ec437-5904-4bc8-bce8-18b323447f34'::uuid
  and (
    coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

update public.global_markets
set
  cover_image = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/uk-residential-housing.jpg'
    else cover_image
  end,
  cover_image_alt = case
    when coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Traditional stone residential row houses along a street in Edinburgh, United Kingdom'
    else cover_image_alt
  end,
  social_image = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then '/images/markets/uk-residential-housing.jpg'
    else social_image
  end,
  social_image_alt = case
    when coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      then 'Traditional stone residential row houses along a street in Edinburgh, United Kingdom'
    else social_image_alt
  end
where id = 'c3e456ae-4f75-4a7d-8a68-e16579a0e081'::uuid
  and (
    coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
  );

-- 2C. Five global_market_comparisons & 10 city cards
-- Canonical https://www.amaanestate.com/images/... URLs satisfy CHECK (~* '^https://').

-- Comparison 1: toronto-vs-vancouver-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/toronto-waterfront-skyline.jpg',
  social_image_alt = 'High-rise residential condominium towers along York Quay on the Toronto Harbourfront waterfront, Ontario'
where id = '6dddd48b-8c22-4173-8445-0fd3375a9544'::uuid
  and coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/toronto-waterfront-skyline.jpg',
  image_alt = 'High-rise residential condominium towers along York Quay on the Toronto Harbourfront waterfront, Ontario'
where id = 'e23a22d4-729c-432b-b156-fbd59abefd76'::uuid
  and comparison_id = '6dddd48b-8c22-4173-8445-0fd3375a9544'::uuid
  and city_slot = 'A'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/vancouver-coal-harbour-skyline.jpg',
  image_alt = 'Vancouver downtown skyline, BC Place, and the North Shore mountains viewed from the south'
where id = 'a3a06575-45f9-4bd7-aea4-9090bf91d423'::uuid
  and comparison_id = '6dddd48b-8c22-4173-8445-0fd3375a9544'::uuid
  and city_slot = 'B'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

-- Comparison 2: islamabad-vs-new-delhi-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/islamabad-residential-sector.jpg',
  social_image_alt = 'Centaurus residential and mixed-use high-rise towers in Islamabad, Pakistan'
where id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'::uuid
  and coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/islamabad-residential-sector.jpg',
  image_alt = 'Centaurus residential and mixed-use high-rise towers in Islamabad, Pakistan'
where id = '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid
  and comparison_id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'::uuid
  and city_slot = 'A'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/new-delhi-residential-neighbourhood.jpg',
  image_alt = 'Aerial view of mid-rise residential apartment blocks and streets in Dwarka, New Delhi, India'
where id = '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid
  and comparison_id = '5d9c6a4b-883e-4fca-827a-3d3c954a48c2'::uuid
  and city_slot = 'B'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

-- Comparison 3: london-vs-berlin-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/london-residential-streets.jpg',
  social_image_alt = 'Residential townhouse and garden street along Kensington Palace Gardens in London, United Kingdom'
where id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'::uuid
  and coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/london-residential-streets.jpg',
  image_alt = 'Residential townhouse and garden street along Kensington Palace Gardens in London, United Kingdom'
where id = '94f7152e-162b-4185-9875-d4cd0c461749'::uuid
  and comparison_id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'::uuid
  and city_slot = 'A'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/berlin-residential-quarter.jpg',
  image_alt = 'Multi-family corner residential apartment building in Prenzlauer Berg, Berlin, Germany'
where id = '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid
  and comparison_id = 'a8d13e6e-642f-4a84-9c4d-5a0eb4aec08f'::uuid
  and city_slot = 'B'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

-- Comparison 4: toledo-vs-cleveland-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/toledo-ohio-residential.jpg',
  social_image_alt = 'Toledo, Ohio downtown waterfront skyline viewed across the Maumee River'
where id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'::uuid
  and coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/toledo-ohio-residential.jpg',
  image_alt = 'Toledo, Ohio downtown waterfront skyline viewed across the Maumee River'
where id = 'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'::uuid
  and comparison_id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'::uuid
  and city_slot = 'A'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/cleveland-ohio-residential.jpg',
  image_alt = 'Cleveland, Ohio downtown skyline photographed at sunrise'
where id = 'b070da5a-afe3-46ee-98ad-9feca0d5884a'::uuid
  and comparison_id = '041619c1-b9a5-4fd7-b9ce-58ca45c61862'::uuid
  and city_slot = 'B'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

-- Comparison 5: san-francisco-vs-manhattan-property-market
update public.global_market_comparisons
set
  social_image = 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg',
  social_image_alt = 'Lower Manhattan skyline viewed across the harbor from Liberty Island, New York City'
where id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
  and coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)';

-- FIXED: Unconditionally updates San Francisco City A if image_url is not ALREADY
-- the clean editorial URL (catches BOTH OpenAI URLs AND the watermarked © Schally URL).
-- Canonical https:// URL is required by CHECK (image_url is null or image_url ~* '^https://').
update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.jpg',
  image_alt = 'Pastel Victorian residential row houses along a sunlit hillside street facing a green park in San Francisco, California'
where id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid
  and comparison_id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
  and city_slot = 'A'
  and image_url is distinct from 'https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.jpg';

update public.global_market_comparison_cities
set
  image_url = 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg',
  image_alt = 'Lower Manhattan skyline viewed across the harbor from Liberty Island, New York City'
where id = '308557a3-3832-4474-a31c-3600dde4c83b'::uuid
  and comparison_id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
  and city_slot = 'B'
  and coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

-- ============================================================================
-- PART 3: REPLACE PAID UNSPLASH+ IMAGE ON DUBAI FOOTBALL STARS ARTICLE
-- Only updates individual columns that match plus.unsplash.com/premium_photo-*.
-- ============================================================================
update public.articles
set
  featured_image = case
    when coalesce(featured_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
      then '/images/articles/dubai-football-stars-luxury-homes.jpg'
    else featured_image
  end,
  featured_image_alt = case
    when coalesce(featured_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
      then 'Contemporary glass and travertine waterfront luxury residential towers in Dubai at golden hour'
    else featured_image_alt
  end,
  og_image = case
    when coalesce(og_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
      then '/images/articles/dubai-football-stars-luxury-homes.jpg'
    else og_image
  end
where slug = 'football-stars-buying-property-in-dubai-inside-the-luxury-homes-trend'
  and (
    coalesce(featured_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
    or coalesce(og_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
  );

-- PART 3B: APPROVED SINGLE-ITEM GALLERY REMOVAL ON DUBAI ARTICLE (OPTION 3)
-- Touches ONLY gallery_images on UUID 1d3e137a-982a-4fbe-8bcf-f01609defad0.
-- Removes ONLY gallery_images[1] (paid Unsplash+) and preserves gallery_images[0].
-- (trg_articles_updated_at sets updated_at = now() automatically.)
update public.articles a
set
  gallery_images = pg_temp.patch010_remove_dubai_unsplash_plus_gallery_item(a.id, a.gallery_images)
where a.id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
  and a.slug = 'football-stars-buying-property-in-dubai-inside-the-luxury-homes-trend'
  and coalesce(a.gallery_images::text, '') ~* 'plus\.unsplash\.com/premium_photo-';

-- ============================================================================
-- PART 4: STRICT ATOMIC POST-UPDATE ASSERTIONS
-- Covers every affected image column, gallery structure, author status,
-- San Francisco City A exact target URL, and watermarked filename elimination.
-- ============================================================================
do $$
declare
  v_published_articles integer;
  v_rem_fictional_all integer;
  v_active_fictional_authors integer;
  v_pub_null_author integer;
  v_rem_oai_articles_pub integer;
  v_rem_oai_articles_nonpub integer;
  v_rem_oai_gm_pub integer;
  v_rem_oai_gm_nonpub integer;
  v_rem_oai_cmp_pub integer;
  v_rem_oai_cities_pub integer;
  v_rem_unsplash_plus_pub integer;
  v_rem_unsplash_plus_nonpub integer;
  v_sf_city_url text;
  v_rem_sf_watermark_pub integer;
  v_rem_sf_watermark_nonpub integer;
  v_bad_gallery_pub integer;
  v_dubai_gallery jsonb;
begin
  select count(*) into v_published_articles
  from public.articles
  where status = 'published';

  select count(*) into v_rem_fictional_all
  from public.articles art
  join public.authors a on a.id = art.author_id
  where a.slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
     or lower(a.name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)';

  select count(*) into v_active_fictional_authors
  from public.authors
  where active = true
    and (
      slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
      or lower(name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
    );

  select count(*) into v_pub_null_author
  from public.articles
  where status = 'published' and author_id is null;

  select count(*) into v_rem_oai_articles_pub
  from public.articles
  where status = 'published'
    and (
      coalesce(featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      or coalesce(og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
    );

  select count(*) into v_rem_oai_articles_nonpub
  from public.articles
  where status <> 'published'
    and (
      coalesce(featured_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      or coalesce(og_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
    );

  select count(*) into v_bad_gallery_pub
  from public.articles
  where status = 'published'
    and (
      (gallery_images is not null and jsonb_typeof(gallery_images) <> 'array')
      or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi)'
      or coalesce(gallery_images::text, '') ~* 'plus\.unsplash\.com/premium_photo-'
    );

  select count(*) into v_rem_oai_gm_pub
  from public.global_markets
  where status = 'published'
    and (
      coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    );

  select count(*) into v_rem_oai_gm_nonpub
  from public.global_markets
  where status <> 'published'
    and (
      coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi)'
      or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)'
    );

  select count(*) into v_rem_oai_cmp_pub
  from public.global_market_comparisons
  where status = 'published'
    and coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi)';

  select count(*) into v_rem_oai_cities_pub
  from public.global_market_comparison_cities c
  join public.global_market_comparisons cmp on cmp.id = c.comparison_id
  where cmp.status = 'published'
    and coalesce(c.image_url, '') ~* '(images\.openai\.com|oaidalleapi)';

  select count(*) into v_rem_unsplash_plus_pub
  from public.articles
  where status = 'published'
    and (
      coalesce(featured_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
      or coalesce(og_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
      or coalesce(gallery_images::text, '') ~* 'plus\.unsplash\.com/premium_photo-'
    );

  select count(*) into v_rem_unsplash_plus_nonpub
  from public.articles
  where status <> 'published'
    and (
      coalesce(featured_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
      or coalesce(og_image, '') ~* 'plus\.unsplash\.com/premium_photo-'
      or coalesce(gallery_images::text, '') ~* 'plus\.unsplash\.com/premium_photo-'
    );

  -- Explicit Option 3 assertion for Dubai article gallery_images
  -- Separate sequential IF checks guarantee jsonb_array_length() and ->0
  -- are only evaluated after array type and length have been verified.
  select art.gallery_images into v_dubai_gallery
  from public.articles art
  where art.id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
    and art.slug = 'football-stars-buying-property-in-dubai-inside-the-luxury-homes-trend';

  if not found then
    raise exception 'Patch 010 aborted: Dubai article 1d3e137a-982a-4fbe-8bcf-f01609defad0 not found.';
  end if;

  if v_dubai_gallery is null then
    raise exception 'Patch 010 aborted: Dubai article gallery_images is SQL NULL, expected exact 1-item array preserving gallery_images[0].';
  end if;

  if jsonb_typeof(v_dubai_gallery) <> 'array' then
    raise exception 'Patch 010 aborted: Dubai article gallery_images has JSON type %, expected array.',
      jsonb_typeof(v_dubai_gallery);
  end if;

  if jsonb_array_length(v_dubai_gallery) <> 1 then
    raise exception 'Patch 010 aborted: Dubai article gallery_images has % item(s), expected exactly 1.',
      jsonb_array_length(v_dubai_gallery);
  end if;

  if jsonb_typeof(v_dubai_gallery->0) <> 'string' then
    raise exception 'Patch 010 aborted: Dubai article gallery_images[0] has JSON type %, expected string.',
      jsonb_typeof(v_dubai_gallery->0);
  end if;

  if (v_dubai_gallery->>0) is distinct from 'https://images.unsplash.com/photo-1546412414-8035e1776c9a?q=80&w=870&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D' then
    raise exception 'Patch 010 aborted: Dubai article gallery_images[0] is %, expected exact preserved standard Unsplash URL.',
      v_dubai_gallery->>0;
  end if;

  if (v_dubai_gallery::text) ~* 'plus\.unsplash\.com/premium_photo-' then
    raise exception 'Patch 010 aborted: Dubai article gallery_images still contains a paid Unsplash+ URL.';
  end if;

  select c.image_url into v_sf_city_url
  from public.global_market_comparison_cities c
  where c.id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid
    and c.comparison_id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
    and c.city_slot = 'A';

  if not found then
    raise exception 'Patch 010 aborted: San Francisco City A row f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d not found.';
  end if;

  if v_sf_city_url is distinct from 'https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.jpg' then
    raise exception 'Patch 010 aborted: San Francisco City A image_url is %, expected https://www.amaanestate.com/images/markets/san-francisco-victorian-hills-editorial.jpg.',
      coalesce(v_sf_city_url, '<NULL>');
  end if;

  select (
    (select count(*) from public.articles where status = 'published' and (
      coalesce(featured_image, '') ~* 'san-francisco-residential-hills'
      or coalesce(og_image, '') ~* 'san-francisco-residential-hills'
      or coalesce(gallery_images::text, '') ~* 'san-francisco-residential-hills'
    ))
    + (select count(*) from public.global_markets where status = 'published' and (
      coalesce(cover_image, '') ~* 'san-francisco-residential-hills'
      or coalesce(social_image, '') ~* 'san-francisco-residential-hills'
    ))
    + (select count(*) from public.global_market_comparisons where status = 'published' and coalesce(social_image, '') ~* 'san-francisco-residential-hills')
    + (select count(*) from public.global_market_comparison_cities c
       join public.global_market_comparisons cmp on cmp.id = c.comparison_id
       where cmp.status = 'published' and coalesce(c.image_url, '') ~* 'san-francisco-residential-hills')
  ) into v_rem_sf_watermark_pub;

  select (
    (select count(*) from public.articles where status <> 'published' and (
      coalesce(featured_image, '') ~* 'san-francisco-residential-hills'
      or coalesce(og_image, '') ~* 'san-francisco-residential-hills'
      or coalesce(gallery_images::text, '') ~* 'san-francisco-residential-hills'
    ))
    + (select count(*) from public.global_markets where status <> 'published' and (
      coalesce(cover_image, '') ~* 'san-francisco-residential-hills'
      or coalesce(social_image, '') ~* 'san-francisco-residential-hills'
    ))
    + (select count(*) from public.global_market_comparisons where status <> 'published' and coalesce(social_image, '') ~* 'san-francisco-residential-hills')
    + (select count(*) from public.global_market_comparison_cities c
       join public.global_market_comparisons cmp on cmp.id = c.comparison_id
       where cmp.status <> 'published' and coalesce(c.image_url, '') ~* 'san-francisco-residential-hills')
  ) into v_rem_sf_watermark_nonpub;

  if v_published_articles = 0 then
    raise exception 'Patch 010 aborted: 0 published articles found.';
  end if;

  if v_rem_fictional_all > 0 then
    raise exception 'Patch 010 aborted: % article(s) still reference fictional authors.', v_rem_fictional_all;
  end if;

  if v_active_fictional_authors > 0 then
    raise exception 'Patch 010 aborted: % fictional author record(s) remain active.', v_active_fictional_authors;
  end if;

  if v_bad_gallery_pub > 0 then
    raise exception 'Patch 010 aborted: % published article(s) have non-array or offending gallery_images.', v_bad_gallery_pub;
  end if;

  if (v_rem_oai_articles_pub + v_rem_oai_gm_pub + v_rem_oai_cmp_pub + v_rem_oai_cities_pub) > 0 then
    raise exception 'Patch 010 aborted: published OpenAI URLs remain (articles=%, global_markets=%, comparisons=%, cities=%). Inspect Section A6.',
      v_rem_oai_articles_pub, v_rem_oai_gm_pub, v_rem_oai_cmp_pub, v_rem_oai_cities_pub;
  end if;

  if v_rem_unsplash_plus_pub > 0 then
    raise exception 'Patch 010 aborted: % published article(s) still reference plus.unsplash.com/premium_photo-* (featured/OG/gallery).', v_rem_unsplash_plus_pub;
  end if;

  if v_rem_sf_watermark_pub > 0 then
    raise exception 'Patch 010 aborted: % published row(s) still reference watermarked san-francisco-residential-hills.', v_rem_sf_watermark_pub;
  end if;

  if v_pub_null_author > 0 then
    raise notice 'Patch 010 NOTICE: % published article(s) have author_id = NULL (left untouched; inspect Section D1).', v_pub_null_author;
  end if;

  if (v_rem_oai_articles_nonpub + v_rem_oai_gm_nonpub + v_rem_unsplash_plus_nonpub + v_rem_sf_watermark_nonpub) > 0 then
    raise notice 'Patch 010 NOTICE: non-published rows still hold flagged URLs (oai_articles=%, oai_global_markets=%, unsplash_plus_articles=%, sf_watermarked=%) — inspect Section D2.',
      v_rem_oai_articles_nonpub, v_rem_oai_gm_nonpub, v_rem_unsplash_plus_nonpub, v_rem_sf_watermark_nonpub;
  end if;

  raise notice 'Patch 010 SUCCESS: % published articles intact; 0 fictional attributions; 0 active fictional authors; 0 published OpenAI/Unsplash+/SF-watermarked URLs; SF City A verified.', v_published_articles;
end $$;

commit;

-- ----------------------------------------------------------------------------
-- SECTION D: READ-ONLY POST-FLIGHT VERIFICATION
-- ----------------------------------------------------------------------------

-- D1. Author attribution & deactivation summary
select
  count(*) filter (where art.status = 'published') as published_articles,
  count(*) filter (where art.status = 'published' and a.slug = 'amaan-estate-editorial-desk') as published_on_editorial_desk,
  count(*) filter (
    where a.slug in ('kenji-takahashi', 'eleanor-vance', 'marcus-thorne', 'nadia-al-mansoor')
       or lower(coalesce(a.name, '')) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
  ) as remaining_fictional_any_status,
  count(*) filter (where art.status = 'published' and art.author_id is null) as published_null_author
from public.articles art
left join public.authors a on a.id = art.author_id;

select id, slug, name, active
from public.authors
where slug in (
  'amaan-estate-editorial-desk',
  'kenji-takahashi',
  'eleanor-vance',
  'marcus-thorne',
  'nadia-al-mansoor'
)
order by active desc, slug;

-- D2. Remaining OpenAI, Unsplash+, or watermarked SF URLs across ALL statuses and ALL columns
select 'articles' as tbl, id, slug, status, featured_image, og_image, gallery_images::text as extra
from public.articles
where coalesce(featured_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com/premium_photo-|san-francisco-residential-hills)'
   or coalesce(og_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com/premium_photo-|san-francisco-residential-hills)'
   or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com/premium_photo-|san-francisco-residential-hills)'
union all
select 'global_markets' as tbl, id, country_slug || '/' || slug, status, cover_image, social_image, null
from public.global_markets
where coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)'
   or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)'
union all
select 'global_market_comparisons' as tbl, id, slug, status, null, social_image, null
from public.global_market_comparisons
where coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)'
union all
select 'global_market_comparison_cities' as tbl, c.id, cmp.slug || ' [' || c.city_slot || ']', cmp.status, c.image_url, null, null
from public.global_market_comparison_cities c
join public.global_market_comparisons cmp on cmp.id = c.comparison_id
where coalesce(c.image_url, '') ~* '(images\.openai\.com|oaidalleapi|san-francisco-residential-hills)';

-- D3. Confirm Dubai article, multi-gallery articles, and San Francisco City A exact URL
select id, slug, status, featured_image, og_image, featured_image_alt, gallery_images
from public.articles
where slug = 'football-stars-buying-property-in-dubai-inside-the-luxury-homes-trend'
   or id in ('04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid, 'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid)
order by slug;

select id, comparison_id, city_slot, city_name, image_url, image_alt
from public.global_market_comparison_cities
where id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid;

-- ----------------------------------------------------------------------------
-- SECTION E: LOSSLESS POST-COMMIT ROLLBACK SQL (TEMPLATE — DO NOT RUN NORMALLY)
-- IMPORTANT: PostgreSQL CANNOT roll back a committed transaction without a
-- saved backup. Paste the exact JSON exported from SECTION B into `v_backup`.
-- Losslessly restores:
--   * SQL NULL as SQL NULL
--   * JSON 'null'::jsonb as JSON 'null'::jsonb (via gallery_images_is_sql_null)
--   * Empty strings ('') as empty strings ('')
--   * Exact JSON arrays/objects verbatim
-- (Note: existing trg_*_updated_at triggers will set updated_at = now() on
-- restored rows; all data columns are restored verbatim.)
-- ----------------------------------------------------------------------------
/*
begin;

do $$
declare
  v_backup jsonb := $BACKUP$<PASTE_EXACT_SECTION_B_JSON_HERE>$BACKUP$::jsonb;
  v_ed_existed boolean;
begin
  if coalesce((v_backup->>'backup_schema_version')::integer, 0) <> 2 then
    raise exception 'Rollback aborted: expected backup_schema_version = 2 from Section B.';
  end if;

  if not (
    v_backup ? 'authors'
    and v_backup ? 'articles'
    and v_backup ? 'global_markets'
    and v_backup ? 'global_market_comparisons'
    and v_backup ? 'global_market_comparison_cities'
    and v_backup ? 'editorial_desk_existed_at_backup'
  ) then
    raise exception 'Rollback aborted: backup JSON is missing one or more required keys.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_backup->'articles') as r
    where not (r ? 'gallery_images_is_sql_null')
       or jsonb_typeof(r->'gallery_images_is_sql_null') <> 'boolean'
       or not (r ? 'gallery_images')
  ) then
    raise exception 'Rollback aborted: one or more article backup rows lack a valid gallery_images / gallery_images_is_sql_null pair.';
  end if;

  -- 1. Restore authors (exact SQL NULL vs empty string preservation)
  update public.authors a
  set
    active = case when jsonb_typeof(r->'active') = 'boolean' then (r->>'active')::boolean else null::boolean end,
    name = r->>'name',
    title = r->>'title',
    bio = r->>'bio',
    avatar_url = r->>'avatar_url',
    email = r->>'email',
    twitter_url = r->>'twitter_url',
    linkedin_url = r->>'linkedin_url'
  from jsonb_array_elements(v_backup->'authors') as r
  where a.id = (r->>'id')::uuid;

  -- 2. Restore articles (exact SQL NULL vs JSON 'null'::jsonb vs arrays/objects)
  update public.articles art
  set
    author_id = case
      when r ? 'author_id' and jsonb_typeof(r->'author_id') <> 'null'
        then (r->>'author_id')::uuid
      else null::uuid
    end,
    featured_image = r->>'featured_image',
    featured_image_alt = r->>'featured_image_alt',
    featured_image_caption = r->>'featured_image_caption',
    gallery_images = case
      when (r->>'gallery_images_is_sql_null')::boolean is true then null::jsonb
      when jsonb_typeof(r->'gallery_images') = 'null' then 'null'::jsonb
      else r->'gallery_images'
    end,
    og_image = r->>'og_image'
  from jsonb_array_elements(v_backup->'articles') as r
  where art.id = (r->>'id')::uuid;

  -- 3. Restore global_markets image & alt fields
  update public.global_markets gm
  set
    cover_image = r->>'cover_image',
    cover_image_alt = r->>'cover_image_alt',
    social_image = r->>'social_image',
    social_image_alt = r->>'social_image_alt'
  from jsonb_array_elements(v_backup->'global_markets') as r
  where gm.id = (r->>'id')::uuid;

  -- 4. Restore global_market_comparisons social image & alt fields
  update public.global_market_comparisons cmp
  set
    social_image = r->>'social_image',
    social_image_alt = r->>'social_image_alt'
  from jsonb_array_elements(v_backup->'global_market_comparisons') as r
  where cmp.id = (r->>'id')::uuid;

  -- 5. Restore global_market_comparison_cities image & alt fields
  update public.global_market_comparison_cities c
  set
    image_url = r->>'image_url',
    image_alt = r->>'image_alt'
  from jsonb_array_elements(v_backup->'global_market_comparison_cities') as r
  where c.id = (r->>'id')::uuid;

  if jsonb_typeof(v_backup->'editorial_desk_existed_at_backup') <> 'boolean' then
    raise exception 'Rollback aborted: editorial_desk_existed_at_backup must be a JSON boolean.';
  end if;
  v_ed_existed := (v_backup->>'editorial_desk_existed_at_backup')::boolean;
  if not v_ed_existed then
    delete from public.authors
    where slug = 'amaan-estate-editorial-desk'
      and not exists (select 1 from public.articles where author_id = public.authors.id);
  end if;
end $$;

commit;
*/
