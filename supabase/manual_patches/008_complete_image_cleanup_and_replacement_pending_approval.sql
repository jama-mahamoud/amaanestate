-- ============================================================================
-- AMAAN ESTATE — PATCH 008 (REVISED — PENDING APPROVAL — DO NOT EXECUTE)
-- COMPLETE IMAGE CLEANUP & REPLACEMENT (ONLY IMAGE COLUMNS — NO CONTENT/AUTHOR/
-- MARKET DATA/STATISTICS CHANGES)
-- ============================================================================
-- Scope (verified read-only against live production on 2026-12-22):
--   * 27 OpenAI image references (19 unique images.openai.com URLs):
--       - 6 articles (featured_image, og_image, and gallery_images on 2 rows)
--       - 1 global_market_comparisons row (social_image)
--       - 10 global_market_comparison_cities rows (image_url)
--   * 3 paid Unsplash+ references (2 unique plus.unsplash.com URLs):
--       - 1 article: 1d3e137a-982a-4fbe-8bcf-f01609defad0
--         (featured_image, og_image, gallery_images[1])
--         Preserves free Unsplash gallery_images[0] verbatim at index 0.
--   * Watermarked San Francisco asset (san-francisco-residential-hills.{jpg,webp}):
--       - Replaced in place inside public/images/markets/ and public/images/opt/markets/
--         with verified Wikimedia Commons CC0 Alamo Square Historic District (Simon Cobb).
--
-- PREREQUISITE BEFORE RUNNING SECTION C:
--   Deploy the updated public/images/ directory (including the overwritten
--   watermark-free san-francisco-residential-hills.{jpg,webp} + opt variants,
--   dubai-downtown-burj-khalifa-night.{jpg,webp} + opt variants, and
--   dubai-al-barari-villa.{jpg,webp} + opt variants), verify HTTP 200 on
--   production for all three URLs, then flip v_new_assets_verified_http_200 := true.
--
-- STRICT SAFETY:
--   * Does NOT modify article text, titles, excerpts, authors, market statistics,
--     or comparison calculations.
--   * Does NOT drop valid gallery items; replaces ALL offending URL fields in
--     string AND object gallery elements while preserving every other property
--     and original array ordering.
--   * Preserves SQL NULL vs JSON 'null'::jsonb distinctly and rejects unexpected
--     non-array gallery values.
--   * Strict expected-old-value checks abort the entire transaction before
--     overwriting any column whose current value differs from the audited URL.
--   * Evaluates jsonb_array_length() ONLY after verifying jsonb_typeof() = 'array'.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY PREFLIGHT DIAGNOSTICS
-- ----------------------------------------------------------------------------

-- A1. Find EVERY OpenAI / Unsplash+ reference across all statuses and tables
select 'articles' as tbl, a.id, a.slug as label, a.status, 'featured_image' as col, a.featured_image as url
from public.articles a
where coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'articles', a.id, a.slug, a.status, 'og_image', a.og_image
from public.articles a
where coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'articles', a.id, a.slug, a.status, 'gallery_images', a.gallery_images::text
from public.articles a
where coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_markets', gm.id, gm.country_slug || '/' || gm.slug, gm.status, 'cover_image', gm.cover_image
from public.global_markets gm
where coalesce(gm.cover_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_markets', gm.id, gm.country_slug || '/' || gm.slug, gm.status, 'social_image', gm.social_image
from public.global_markets gm
where coalesce(gm.social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_market_comparisons', c.id, c.slug, c.status, 'social_image', c.social_image
from public.global_market_comparisons c
where coalesce(c.social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_market_comparison_cities', ct.id, ct.city_slot || ':' || ct.city_name, cmp.status, 'image_url', ct.image_url
from public.global_market_comparison_cities ct
join public.global_market_comparisons cmp on cmp.id = ct.comparison_id
where coalesce(ct.image_url, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
order by tbl, label, col;

-- A2. Inspect gallery_images structure safely (CASE guards jsonb_array_length)
select
  a.id,
  a.slug,
  a.status,
  case when a.gallery_images is null then 'sql_null' else jsonb_typeof(a.gallery_images) end as gallery_type,
  case
    when a.gallery_images is not null and jsonb_typeof(a.gallery_images) = 'array'
      then jsonb_array_length(a.gallery_images)
    else null
  end as gallery_len,
  a.gallery_images
from public.articles a
where a.id in (
  '01da9bb3-9663-42ef-bc6c-17332800a7fc'::uuid,
  '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid,
  '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
  'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid,
  '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid,
  'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid,
  '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
)
order by a.slug;

-- A3. Confirm all 18 target UUIDs exist
with targets(tbl, id, label) as (
  values
    ('articles', '01da9bb3-9663-42ef-bc6c-17332800a7fc'::uuid, 'pestana-cr7-paris'),
    ('articles', '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid, 'somali-region-cluster'),
    ('articles', '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid, 'what-is-amaanestate'),
    ('articles', 'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid, 'ethiopia-affordable-cities'),
    ('articles', '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid, 'london-luxury-flat-glut'),
    ('articles', 'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid, 'toronto-vs-washington-dc'),
    ('articles', '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid, 'dubai-football-stars'),
    ('global_market_comparisons', 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid, 'san-francisco-vs-manhattan'),
    ('global_market_comparison_cities', 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid, 'San Francisco (A)'),
    ('global_market_comparison_cities', '308557a3-3832-4474-a31c-3600dde4c83b'::uuid, 'Manhattan (B)'),
    ('global_market_comparison_cities', 'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'::uuid, 'Toledo (A)'),
    ('global_market_comparison_cities', 'b070da5a-afe3-46ee-98ad-9feca0d5884a'::uuid, 'Cleveland (B)'),
    ('global_market_comparison_cities', '94f7152e-162b-4185-9875-d4cd0c461749'::uuid, 'London (A)'),
    ('global_market_comparison_cities', '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid, 'Berlin (B)'),
    ('global_market_comparison_cities', '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid, 'Islamabad (A)'),
    ('global_market_comparison_cities', '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid, 'New Delhi (B)'),
    ('global_market_comparison_cities', 'e23a22d4-729c-432b-b156-fbd59abefd76'::uuid, 'Toronto (A)'),
    ('global_market_comparison_cities', 'a3a06575-45f9-4bd7-aea4-9090bf91d423'::uuid, 'Vancouver (B)')
)
select
  t.tbl,
  t.id,
  t.label,
  case
    when t.tbl = 'articles' then exists (select 1 from public.articles where id = t.id)
    when t.tbl = 'global_market_comparisons' then exists (select 1 from public.global_market_comparisons where id = t.id)
    when t.tbl = 'global_market_comparison_cities' then exists (select 1 from public.global_market_comparison_cities where id = t.id)
    else false
  end as row_exists
from targets t
order by row_exists asc, t.tbl, t.label;


-- ----------------------------------------------------------------------------
-- SECTION B: LOSSLESS READ-ONLY BACKUP EXPORT (SAVE THIS JSON BEFORE SECTION C!)
-- Preserves SQL NULL vs JSON 'null'::jsonb via gallery_images_is_sql_null.
-- ----------------------------------------------------------------------------
select jsonb_build_object(
  'exported_at', now(),
  'patch', '008',
  'articles', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id,
      'slug', a.slug,
      'featured_image', a.featured_image,
      'og_image', a.og_image,
      'gallery_images_is_sql_null', (a.gallery_images is null),
      'gallery_images', a.gallery_images,
      'updated_at', a.updated_at
    ) order by a.slug)
    from public.articles a
    where a.id in (
      '01da9bb3-9663-42ef-bc6c-17332800a7fc'::uuid,
      '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid,
      '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
      'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid,
      '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid,
      'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid,
      '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid
    )
  ), '[]'::jsonb),
  'global_market_comparisons', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'slug', c.slug,
      'social_image', c.social_image,
      'updated_at', c.updated_at
    ) order by c.slug)
    from public.global_market_comparisons c
    where c.id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid
  ), '[]'::jsonb),
  'global_market_comparison_cities', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', ct.id,
      'comparison_id', ct.comparison_id,
      'city_slot', ct.city_slot,
      'city_name', ct.city_name,
      'image_url', ct.image_url,
      'updated_at', ct.updated_at
    ) order by ct.comparison_id, ct.city_slot)
    from public.global_market_comparison_cities ct
    where ct.id in (
      'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid,
      '308557a3-3832-4474-a31c-3600dde4c83b'::uuid,
      'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'::uuid,
      'b070da5a-afe3-46ee-98ad-9feca0d5884a'::uuid,
      '94f7152e-162b-4185-9875-d4cd0c461749'::uuid,
      '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid,
      '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid,
      '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid,
      'e23a22d4-729c-432b-b156-fbd59abefd76'::uuid,
      'a3a06575-45f9-4bd7-aea4-9090bf91d423'::uuid
    )
  ), '[]'::jsonb)
) as patch008_backup_json;


-- ----------------------------------------------------------------------------
-- SECTION C: ATOMIC IMAGE CLEANUP & REPLACEMENT TRANSACTION
-- ----------------------------------------------------------------------------
begin;

-- Safety interlock — verified true on 2026-12-29 after live HTTP 200 + valid
-- image/* Content-Type + exact SHA-256 checks across all 176 deployed files
-- (22 JPG + 22 WebP + 132 opt AVIF/WebP variants) and visual inspection
-- confirming the watermark-free Alamo Square San Francisco replacement is live:
--   1. /images/markets/san-francisco-residential-hills.{jpg,webp} (overwritten, watermark-free CC0)
--   2. /images/articles/dubai-downtown-burj-khalifa-night.{jpg,webp} (new CC0)
--   3. /images/articles/dubai-al-barari-villa.{jpg,webp} (new CC BY-SA 4.0)
do $$
declare
  v_new_assets_verified_http_200 boolean := true;
begin
  if not v_new_assets_verified_http_200 then
    raise exception
      'Patch 008 safety interlock active: deploy updated public/images/ assets, verify HTTP 200 on production (and visually confirm the watermark-free San Francisco file is live), then set v_new_assets_verified_http_200 := true.';
  end if;
end $$;

-- Strict in-place gallery rewriter:
--   * Preserves SQL NULL (returns NULL) and JSON 'null'::jsonb (returns 'null'::jsonb).
--   * Raises an exception on any non-array / non-null gallery JSON value.
--   * Supports both JSON string elements AND JSON object elements.
--   * Replaces ALL offending URL fields (url, src, image_url, image, href) within
--     the SAME object element — does NOT exit after the first match.
--   * Validates every supplied replacement URL is non-null and non-blank.
--   * NEVER silently drops an element; raises an exception if actual offending
--     entry/field count does not match supplied replacement URL count.
--   * Preserves all non-offending elements, properties, and original array order.
create or replace function pg_temp.patch008_replace_gallery(
  p_gallery jsonb,
  p_replacements text[],
  p_row_label text
)
returns jsonb
language plpgsql
as $$
declare
  v_result jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_elem_pos bigint;
  v_elem_type text;
  v_key text;
  v_val text;
  v_replaced_count integer := 0;
  v_next_idx integer;
  v_rep_len integer := coalesce(array_length(p_replacements, 1), 0);
  v_url_keys text[] := array['url', 'src', 'image_url', 'image', 'href'];
  v_offending_pattern text := '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)';
  v_new_elem jsonb;
  v_rep_url text;
begin
  if p_gallery is null then
    if v_rep_len > 0 then
      raise exception 'Patch 008 [%]: gallery_images is SQL NULL, but % replacement URL(s) were supplied',
        p_row_label, v_rep_len;
    end if;
    return null;
  end if;

  if jsonb_typeof(p_gallery) = 'null' then
    if v_rep_len > 0 then
      raise exception 'Patch 008 [%]: gallery_images is JSON null, but % replacement URL(s) were supplied',
        p_row_label, v_rep_len;
    end if;
    return 'null'::jsonb;
  end if;

  if jsonb_typeof(p_gallery) <> 'array' then
    raise exception 'Patch 008 [%]: expected gallery_images JSON array, got %',
      p_row_label, jsonb_typeof(p_gallery);
  end if;

  for v_next_idx in 1..v_rep_len
  loop
    if p_replacements[v_next_idx] is null or btrim(p_replacements[v_next_idx]) = '' then
      raise exception 'Patch 008 [%]: replacement URL at position % is NULL or blank',
        p_row_label, v_next_idx;
    end if;
  end loop;

  for v_elem, v_elem_pos in
    select value, ordinality
    from jsonb_array_elements(p_gallery) with ordinality
  loop
    v_elem_type := jsonb_typeof(v_elem);

    if v_elem_type = 'string' then
      v_val := v_elem #>> '{}';
      if v_val ~* v_offending_pattern then
        v_next_idx := v_replaced_count + 1;
        if v_next_idx > v_rep_len then
          raise exception 'Patch 008 [%]: insufficient replacement URLs for offending string gallery element at position %',
            p_row_label, v_elem_pos;
        end if;
        v_rep_url := p_replacements[v_next_idx];
        v_new_elem := to_jsonb(v_rep_url);
        v_replaced_count := v_next_idx;
      else
        v_new_elem := v_elem;
      end if;

    elsif v_elem_type = 'object' then
      v_new_elem := v_elem;
      -- Check EVERY known URL key in this object (do NOT exit after first match)
      foreach v_key in array v_url_keys
      loop
        if v_elem ? v_key and jsonb_typeof(v_elem -> v_key) = 'string' then
          v_val := v_elem ->> v_key;
          if v_val ~* v_offending_pattern then
            v_next_idx := v_replaced_count + 1;
            if v_next_idx > v_rep_len then
              raise exception 'Patch 008 [%]: insufficient replacement URLs for offending object gallery field [pos=%].%',
                p_row_label, v_elem_pos, v_key;
            end if;
            v_rep_url := p_replacements[v_next_idx];
            v_new_elem := jsonb_set(v_new_elem, array[v_key], to_jsonb(v_rep_url), false);
            v_replaced_count := v_next_idx;
          end if;
        end if;
      end loop;

    else
      v_new_elem := v_elem;
    end if;

    v_result := v_result || jsonb_build_array(v_new_elem);
  end loop;

  if v_replaced_count <> v_rep_len then
    raise exception 'Patch 008 [%]: replaced % offending gallery field(s), but % replacement URL(s) were supplied',
      p_row_label, v_replaced_count, v_rep_len;
  end if;

  return v_result;
end $$;

-- C1 & C2. Seven articles (6 OpenAI + 1 Dubai Unsplash+) — strict expected-old-value
--          validation before and inside every UPDATE (image columns + updated_at only).
do $$
declare
  v_row record;
  v_cur_fi text;
  v_cur_og text;
  v_cur_gal jsonb;
  v_new_gal jsonb;
  v_rc integer;
begin
  -- C1: 6 OpenAI articles (16 OpenAI refs: 6 fi + 6 og + 4 gallery_images)
  -- C2: 1 Dubai article (3 Unsplash+ refs: fi, og, gallery_images[1]; preserves free gallery_images[0])
  for v_row in
    select *
    from (values
      (
        '01da9bb3-9663-42ef-bc6c-17332800a7fc'::uuid,
        'pestana-cr7-paris',
        'https://images.openai.com/static-rsc-4/fvzfBu2IZSrmKlCNjNDw5wZ-tr6GDW9BCPoWxPXsbwE9TiAJ84gnXWJUf6zNCXi1_jfjXGKw5pPyKRB7a37QdzshA4JRFma9pZ8bkQu8-G8xzjJPucFtuxyS7S5r7ZbdlTLCzam_IDQMH1GRIxU759IFR-Dy4vvYMTsV8D-ZjHqceIiv1-bD6pCdq1sOAP0M?purpose=fullsize',
        'https://images.openai.com/static-rsc-4/fvzfBu2IZSrmKlCNjNDw5wZ-tr6GDW9BCPoWxPXsbwE9TiAJ84gnXWJUf6zNCXi1_jfjXGKw5pPyKRB7a37QdzshA4JRFma9pZ8bkQu8-G8xzjJPucFtuxyS7S5r7ZbdlTLCzam_IDQMH1GRIxU759IFR-Dy4vvYMTsV8D-ZjHqceIiv1-bD6pCdq1sOAP0M?purpose=fullsize',
        false,
        null::jsonb,
        'https://www.amaanestate.com/images/articles/pestana-cr7-paris-hotel-2027.jpg',
        'https://www.amaanestate.com/images/articles/pestana-cr7-paris-hotel-2027.jpg',
        '{}'::text[]
      ),
      (
        '9da08072-87bd-4466-9b44-e3307ca4d818'::uuid,
        'somali-region-cluster',
        'https://images.openai.com/static-rsc-4/3QwnP0JL0VXzv7dzNr0twHjx_xC95Y-PQpmkLgShDJWOuBIUgtun7ohWR0kF9kA6hcsprSCqi0bdOrNyEeMuSSr2K3eUbzURTTqOSqy4NBbrtyIvJyqW9TUKsrYsXNF9G1bc_jG-vXbM2jR70auLaZK6R0wAzLt2Bbw8Z-JluH8?purpose=inline',
        'https://images.openai.com/static-rsc-4/3QwnP0JL0VXzv7dzNr0twHjx_xC95Y-PQpmkLgShDJWOuBIUgtun7ohWR0kF9kA6hcsprSCqi0bdOrNyEeMuSSr2K3eUbzURTTqOSqy4NBbrtyIvJyqW9TUKsrYsXNF9G1bc_jG-vXbM2jR70auLaZK6R0wAzLt2Bbw8Z-JluH8?purpose=inline',
        false,
        null::jsonb,
        'https://www.amaanestate.com/images/articles/somali-region-cluster-development.jpg',
        'https://www.amaanestate.com/images/articles/somali-region-cluster-development.jpg',
        '{}'::text[]
      ),
      (
        '91b71e17-211b-4b49-aafb-6389faa6fc1b'::uuid,
        'what-is-amaanestate',
        'https://images.openai.com/static-rsc-4/bf5Y82-IKY7niIi9ImRkncmYmbODLqnkcURlHtarvDBqeCiOyNWRJ0sqmmfLvk38TNwSXUfCcIxd8IIDXP5QqlKHixlNk9G1-MIH_j8FtPnsYNoJvf6RCFJj2OBwOESZM0rlWzevbhmlXbxlVdnHQL2A8AiTFsnH3kSs6rjyxh4-D_PuThw30zDjV3bnRNxo?purpose=fullsize',
        'https://images.openai.com/static-rsc-4/bf5Y82-IKY7niIi9ImRkncmYmbODLqnkcURlHtarvDBqeCiOyNWRJ0sqmmfLvk38TNwSXUfCcIxd8IIDXP5QqlKHixlNk9G1-MIH_j8FtPnsYNoJvf6RCFJj2OBwOESZM0rlWzevbhmlXbxlVdnHQL2A8AiTFsnH3kSs6rjyxh4-D_PuThw30zDjV3bnRNxo?purpose=fullsize',
        false,
        null::jsonb,
        'https://www.amaanestate.com/images/articles/amaanestate-global-research-platform.jpg',
        'https://www.amaanestate.com/images/articles/amaanestate-global-research-platform.jpg',
        '{}'::text[]
      ),
      (
        'a866a75b-ce64-4720-a937-9dfacdda65eb'::uuid,
        'ethiopia-affordable-cities',
        'https://images.openai.com/static-rsc-4/-kTE0ykwSG8HKf_-rUIEDXZOg-h_fX1f5U8rXNkEH1GTmqeVniSbvFRH2UYA7nbZ2AzyHdEeFNeSthb1iptbgvmF9E09KFOyaFXUR5MwFCuleFGIzGE6RnsXSSqN4mItJWS3pmvumdmIs7ha-MnrYrevVmzABTmENxLslh4FtxqAUKv9GM__H0zJ6AG5DAU4?purpose=fullsize',
        'https://images.openai.com/static-rsc-4/2dYDX55NSKofnQDkSNrayusc7qvtjEEsq_8lxRyOZsmmqrt22bV8MxBTQRbn7BQRXgy5AvkKPwM_TbleiWsOIo-GAw2_kOtm5hS6goz6QRZ35rf1bKGugYARHr_l3Vou4rrffMMMgYYaTm7yezFwsKHMviRBIC0sm--xm29f9v4C1-RZnraLAtHcz-B7EuNb?purpose=fullsize',
        false,
        null::jsonb,
        'https://www.amaanestate.com/images/articles/ethiopia-regional-rental-cities-2026.jpg',
        'https://www.amaanestate.com/images/articles/ethiopia-regional-rental-cities-2026.jpg',
        '{}'::text[]
      ),
      (
        '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid,
        'london-luxury-flat-glut',
        'https://images.openai.com/static-rsc-4/UDOW6uoVqehK6yMeCqwJhXPDTEpBswZ_ndC63YNLlispW1IwR9o3BDFrH2nZ_SQPrvi5_C7cQxpIsbvHD1ZHOMUIUcCJ5LZ-M9rqQkVDXfSWZKJ-Fpjn5dEgKnrCrkuStEIC3ma6BL0V6mC0xC0hjaWyCmrVCAauR-7sPVXPt5K8UG8XUIETbxDuv7Gw8sll?purpose=fullsize',
        'https://images.openai.com/static-rsc-4/UDOW6uoVqehK6yMeCqwJhXPDTEpBswZ_ndC63YNLlispW1IwR9o3BDFrH2nZ_SQPrvi5_C7cQxpIsbvHD1ZHOMUIUcCJ5LZ-M9rqQkVDXfSWZKJ-Fpjn5dEgKnrCrkuStEIC3ma6BL0V6mC0xC0hjaWyCmrVCAauR-7sPVXPt5K8UG8XUIETbxDuv7Gw8sll?purpose=fullsize',
        true,
        jsonb_build_array(
          'https://images.openai.com/static-rsc-4/UDOW6uoVqehK6yMeCqwJhXPDTEpBswZ_ndC63YNLlispW1IwR9o3BDFrH2nZ_SQPrvi5_C7cQxpIsbvHD1ZHOMUIUcCJ5LZ-M9rqQkVDXfSWZKJ-Fpjn5dEgKnrCrkuStEIC3ma6BL0V6mC0xC0hjaWyCmrVCAauR-7sPVXPt5K8UG8XUIETbxDuv7Gw8sll?purpose=fullsize',
          'https://images.openai.com/static-rsc-4/SjA-jNoAmr7iXkTxG7TaPuI2hl4Dq7ztcWugVm_9T0qnToZyg-MYfN8O2YzExuv1vl1MELX-nCxGIvDt7SbTnCdru7vaoXhm90sztytUJuEFSgLqO58gEx1Dgw3L1hacBIl9xlPYNyD9i77_mHkskft8_xKDD5vHlJW3NC9mqRQBPPcuEf2RIBHqnZxBCv54?purpose=fullsize'
        ),
        'https://www.amaanestate.com/images/articles/london-zone1-luxury-flat-oversupply-2026.jpg',
        'https://www.amaanestate.com/images/articles/london-zone1-luxury-flat-oversupply-2026.jpg',
        array[
          'https://www.amaanestate.com/images/articles/london-luxury-flats-gallery-vauxhall.jpg',
          'https://www.amaanestate.com/images/articles/london-luxury-flats-gallery-south-quay.jpg'
        ]
      ),
      (
        'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid,
        'toronto-vs-washington-dc',
        'https://images.openai.com/static-rsc-4/bf5Y82-IKY7niIi9ImRkncmYmbODLqnkcURlHtarvDBqeCiOyNWRJ0sqmmfLvk38TNwSXUfCcIxd8IIDXP5QqlKHixlNk9G1-MIH_j8FtPnsYNoJvf6RCFJj2OBwOESZM0rlWzevbhmlXbxlVdnHQL2A8AiTFsnH3kSs6rjyxh4-D_PuThw30zDjV3bnRNxo?purpose=fullsize',
        'https://images.openai.com/static-rsc-4/bf5Y82-IKY7niIi9ImRkncmYmbODLqnkcURlHtarvDBqeCiOyNWRJ0sqmmfLvk38TNwSXUfCcIxd8IIDXP5QqlKHixlNk9G1-MIH_j8FtPnsYNoJvf6RCFJj2OBwOESZM0rlWzevbhmlXbxlVdnHQL2A8AiTFsnH3kSs6rjyxh4-D_PuThw30zDjV3bnRNxo?purpose=fullsize',
        true,
        jsonb_build_array(
          'https://images.openai.com/static-rsc-4/YP87PcGjmDBuNAFcFLfbVrbJoP2hHjgE8v_75yCledCzRgEt9EVQKopzjVGoh_tX0FG9mr6fhW3q8MewpJa9-18A4dfhmh16V_y3HQ1Zs3CAMiJGsJzncAHwb0S9zcLZJC8AGvfgow3gLCEFssIbhin4xGSHSLHZurtEGJ6IH5F9DLfVYMX9MrrMfXpbYY0Z?purpose=fullsize',
          'https://images.openai.com/static-rsc-4/aUzz3P6Ut_Ww_ucxppAvMsJRQmEk8NpmfNMpV1mgkuOeNwquAPCp_nh5nlGDUAXPAZIFFXrHejjToVpq2Xp2LgtdOATGhBYJyXo60hcnFJMSJPjiIzXH-D65T1LUDN_Z_k39Sbq9t9ebGExdkhpga_RtmWaX_4Hz4slILxQZ6S0mQaQjesrES_mAxJeBi3fw?purpose=fullsize'
        ),
        'https://www.amaanestate.com/images/articles/toronto-vs-washington-dc-detached-homes-2026.jpg',
        'https://www.amaanestate.com/images/articles/toronto-vs-washington-dc-detached-homes-2026.jpg',
        array[
          'https://www.amaanestate.com/images/articles/toronto-dc-gallery-cabbagetown-toronto.jpg',
          'https://www.amaanestate.com/images/articles/toronto-dc-gallery-washington-dc.jpg'
        ]
      ),
      (
        '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid,
        'dubai-football-stars',
        'https://plus.unsplash.com/premium_photo-1697729914552-368899dc4757?q=80&w=812&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D',
        'https://plus.unsplash.com/premium_photo-1697729914552-368899dc4757?q=80&w=812&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D',
        true,
        jsonb_build_array(
          'https://images.unsplash.com/photo-1546412414-8035e1776c9a?q=80&w=870&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D',
          'https://plus.unsplash.com/premium_photo-1661919068698-40e7b78f196a?q=80&w=870&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D'
        ),
        'https://www.amaanestate.com/images/articles/dubai-downtown-burj-khalifa-night.jpg',
        'https://www.amaanestate.com/images/articles/dubai-downtown-burj-khalifa-night.jpg',
        array[
          'https://www.amaanestate.com/images/articles/dubai-al-barari-villa.jpg'
        ]
      )
    ) as t(id, label, exp_fi, exp_og, update_gal, exp_gal, new_fi, new_og, gal_reps)
  loop
    select featured_image, og_image, gallery_images
      into v_cur_fi, v_cur_og, v_cur_gal
    from public.articles
    where id = v_row.id
    for update;

    if not found then
      raise exception 'Patch 008 [articles:% (%)]: target row not found', v_row.label, v_row.id;
    end if;

    if v_cur_fi is distinct from v_row.exp_fi then
      raise exception 'Patch 008 [articles:% (%)]: featured_image mismatch — expected %, got %',
        v_row.label, v_row.id, v_row.exp_fi, coalesce(v_cur_fi, '<NULL>');
    end if;

    if v_cur_og is distinct from v_row.exp_og then
      raise exception 'Patch 008 [articles:% (%)]: og_image mismatch — expected %, got %',
        v_row.label, v_row.id, v_row.exp_og, coalesce(v_cur_og, '<NULL>');
    end if;

    if v_row.update_gal then
      if v_cur_gal is distinct from v_row.exp_gal then
        raise exception 'Patch 008 [articles:% (%)]: gallery_images mismatch — expected %, got %',
          v_row.label, v_row.id, v_row.exp_gal, coalesce(v_cur_gal::text, '<SQL NULL>');
      end if;

      v_new_gal := pg_temp.patch008_replace_gallery(v_cur_gal, v_row.gal_reps, v_row.label);

      update public.articles
      set
        featured_image = v_row.new_fi,
        og_image       = v_row.new_og,
        gallery_images = v_new_gal,
        updated_at     = now()
      where id = v_row.id
        and featured_image is not distinct from v_row.exp_fi
        and og_image is not distinct from v_row.exp_og
        and gallery_images is not distinct from v_row.exp_gal;
    else
      update public.articles
      set
        featured_image = v_row.new_fi,
        og_image       = v_row.new_og,
        updated_at     = now()
      where id = v_row.id
        and featured_image is not distinct from v_row.exp_fi
        and og_image is not distinct from v_row.exp_og;
    end if;

    get diagnostics v_rc = row_count;
    if v_rc <> 1 then
      raise exception 'Patch 008 [articles:% (%)]: expected exactly 1 updated row, got %',
        v_row.label, v_row.id, v_rc;
    end if;
  end loop;
end $$;

-- C3. Comparison social_image (1 OpenAI ref: San Francisco vs Manhattan) — strict old-value guard
do $$
declare
  v_id uuid := 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid;
  v_exp_old text := 'https://images.openai.com/static-rsc-4/0wzCiMzknelDegIR2od0OeAvZvHUgZB1bpm2LggsBfMFd7NhwXzzKQH4sKP4545hlbSVBC9EYU9O1-wEhEqUjibCLlMYEI--pQxdG-KsSqJa7-5sz5qbyG3eJroR8gaubuR4i_zHGU9umUXejHxYuPpY_BbbelJDV2Cj3CPijQMAm-PHXzdjl03zIZrvPvwn?purpose=fullsize';
  v_new_url text := 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg';
  v_cur_old text;
  v_rc integer;
begin
  select social_image into v_cur_old
  from public.global_market_comparisons
  where id = v_id
  for update;

  if not found then
    raise exception 'Patch 008 [comparisons:san-francisco-vs-manhattan (%)]: target row not found', v_id;
  end if;

  if v_cur_old is distinct from v_exp_old then
    raise exception 'Patch 008 [comparisons:san-francisco-vs-manhattan (%)]: social_image mismatch — expected %, got %',
      v_id, v_exp_old, coalesce(v_cur_old, '<NULL>');
  end if;

  update public.global_market_comparisons
  set
    social_image = v_new_url,
    updated_at   = now()
  where id = v_id
    and social_image is not distinct from v_exp_old;

  get diagnostics v_rc = row_count;
  if v_rc <> 1 then
    raise exception 'Patch 008 [comparisons:san-francisco-vs-manhattan (%)]: expected exactly 1 updated row, got %',
      v_id, v_rc;
  end if;
end $$;

-- C4. All 10 global_market_comparison_cities rows (10 OpenAI refs) — strict old-value guard
--     (San Francisco uses the newly overwritten watermark-free CC0 Alamo Square Historic District file)
do $$
declare
  v_row record;
  v_cur_old text;
  v_rc integer;
begin
  for v_row in
    select *
    from (values
      (
        'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid,
        'San Francisco (A)',
        'https://images.openai.com/static-rsc-4/roCLzj2xTnAYRCocf2LYKtxmAhFQvXolOyi16I1Opy5keV9jqinviOrhvePtXDnHk4waS1Bkr5UeP510xpG_qQktNM8zdtL-vSvawGE8RAZSL52e1La20e72_61lzRGSuvvTcE02m2Qxm6M0yKZ-dv-9vrsl6e0IL5C41VooFli344I7ol73EmukZAiE-ASo?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/san-francisco-residential-hills.jpg'
      ),
      (
        '308557a3-3832-4474-a31c-3600dde4c83b'::uuid,
        'Manhattan (B)',
        'https://images.openai.com/static-rsc-4/0wzCiMzknelDegIR2od0OeAvZvHUgZB1bpm2LggsBfMFd7NhwXzzKQH4sKP4545hlbSVBC9EYU9O1-wEhEqUjibCLlMYEI--pQxdG-KsSqJa7-5sz5qbyG3eJroR8gaubuR4i_zHGU9umUXejHxYuPpY_BbbelJDV2Cj3CPijQMAm-PHXzdjl03zIZrvPvwn?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg'
      ),
      (
        'abe7206b-6c85-49a7-a3f1-cf664dbaaa4b'::uuid,
        'Toledo (A)',
        'https://images.openai.com/static-rsc-4/-jtdSbJURawpwImn7PpN2TeFSJ9AX5hy_TfTQCXBvaokv0yE1symhmDZ0Gnk41ONg2R_x3gN1YAjdPenCNwkihvbJs7s0kqfmlB7kTF3OfZnz7u7vfTQR-r09P7uLYUQEuyE6oETFe_kN4M88C7uFRlpmOuiiAhk7MB2wYcpcZbqS5a-Qf0JqBI37EUag274?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/toledo-ohio-residential.jpg'
      ),
      (
        'b070da5a-afe3-46ee-98ad-9feca0d5884a'::uuid,
        'Cleveland (B)',
        'https://images.openai.com/static-rsc-4/lVNfWSASor3ccsodIHGB9S4_RgJI4HyY7xRnqxr9Aqi8zKs-4ptASpuYbfvYY-XdBU1cfvpqHe3Qq2865V9ZoZulAoRQYd8i1KuUtg3yochQrZJl50wyIYDMOKkE5Bi4xlNbUY4MlVHSsuL_42-LtVxdU9wkS9x_AzreLJ-N0ss?purpose=inline',
        'https://www.amaanestate.com/images/markets/cleveland-ohio-residential.jpg'
      ),
      (
        '94f7152e-162b-4185-9875-d4cd0c461749'::uuid,
        'London (A)',
        'https://images.openai.com/static-rsc-4/2CaHA3OI-0XdAztr8WUGW0RBKlIRXDEoTb3FXSC784VbYI2s5jWvk7OkfPVuVc8rJ-gygkXpYI3wfvAcYppPULpLxNFPxDyq5LRjOR8UuVNBhO8V5cRdiAcHnSO6R8YFXlAPnttsK_jphZzdTFOWQoKI2bVvrzPyw1uWG4HseDoaEetbcoOIRdFI8KcyFS-_?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/london-residential-streets.jpg'
      ),
      (
        '0b2460f2-eca9-4edf-8bd4-dfa2458dcd61'::uuid,
        'Berlin (B)',
        'https://images.openai.com/static-rsc-4/kbMQ3IL5297PhcktBgJaZxH8tBmSDuTiKeWC0ayYFoh7f5BPfHiK88V4HZOOnwyiwYHSdLV_ApL_6gx_kQcbShHjFDZ-1ZywOx3cW-7eMZWBm76jVYK_ppHLY9Epfu2YPxFmLxUElka8PUDu2vUwBfgPIxikYfkke125q8uGnvFHO4Ys6Gpy6CH5H2qq427i?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/berlin-residential-quarter.jpg'
      ),
      (
        '0358f503-154e-4c97-8e5d-74d7f393be17'::uuid,
        'Islamabad (A)',
        'https://images.openai.com/static-rsc-4/b_Uqydzj3sdiCZSjmtXTgabgss_sYUoTWNttRQFB8TKRBGtJtPK-kF3mUj9C_n64_Trsib8Eu1fUAzLrsUpSMF7OzJrkVMajCcFqRH8uoRgT3Y4r7VXmy4dEYhsuo7Q2eyqjbf-h-UYOlfh3XWXuNNNdVTRP4cXp18qxXd7KcUVFWEyq6dL3DPjMZ9YTZdSm?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/islamabad-residential-sector.jpg'
      ),
      (
        '2aed158f-4232-412f-bf6b-595d3267eedc'::uuid,
        'New Delhi (B)',
        'https://images.openai.com/static-rsc-4/iNZGaAXWelFILc5Pwvu08moap8eqkRnLLTygg6L13OXYz9vHpP_T06mzM8t2FJt5cUpBaLdg51IEyMJC72GcysRtu6o3geQCUDra-p09bx26SAKmefj0NhZZQ_-PkHkdC1jvGnfpsfQxnpmZYnxSX41lKM4tR8Hw7pfkjnc5Esr6y7embUv-jwZG3SPc1L7X?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/new-delhi-residential-neighbourhood.jpg'
      ),
      (
        'e23a22d4-729c-432b-b156-fbd59abefd76'::uuid,
        'Toronto (A)',
        'https://images.openai.com/static-rsc-4/phBtjuXVdEE92eMQF6cqRgKBB6jzEX0NiUOSFB7A2bSNwhCc7pjsgnG6VxLBKzkFMYWgEfNYheVyjHGXr_SAGMKYNjcj7xopZgzxo37hEC7mL47oCcEDBlLOJzz19OVtX0RUNBumM8WQZOoFPRwA_GWD11PwesU_fYLb8HAYNYb9fsMNtV68xw55ijWVhhY4?purpose=fullsize',
        'https://www.amaanestate.com/images/markets/toronto-waterfront-skyline.jpg'
      ),
      (
        'a3a06575-45f9-4bd7-aea4-9090bf91d423'::uuid,
        'Vancouver (B)',
        'https://images.openai.com/static-rsc-4/gpWUworZ9S5fRXq6KYeb5VZYBL3U6Js4vhKqIck2eoghv98A3DCUA4GqX485OLAimGf7L-ckkWTVVNCnD2uo0Ig9yVYKmRIPkJ3D5hjj8Tra8kyB61yhQrv_rOMHOiQux7h2nKApGYijYc4sPDNOBiOVHkNT17l6foD7cWw6-RA?purpose=inline',
        'https://www.amaanestate.com/images/markets/vancouver-coal-harbour-skyline.jpg'
      )
    ) as t(id, label, exp_old, new_url)
  loop
    select image_url into v_cur_old
    from public.global_market_comparison_cities
    where id = v_row.id
    for update;

    if not found then
      raise exception 'Patch 008 [cities:% (%)]: target row not found', v_row.label, v_row.id;
    end if;

    if v_cur_old is distinct from v_row.exp_old then
      raise exception 'Patch 008 [cities:% (%)]: image_url mismatch — expected %, got %',
        v_row.label, v_row.id, v_row.exp_old, coalesce(v_cur_old, '<NULL>');
    end if;

    update public.global_market_comparison_cities
    set
      image_url  = v_row.new_url,
      updated_at = now()
    where id = v_row.id
      and image_url is not distinct from v_row.exp_old;

    get diagnostics v_rc = row_count;
    if v_rc <> 1 then
      raise exception 'Patch 008 [cities:% (%)]: expected exactly 1 updated row, got %',
        v_row.label, v_row.id, v_rc;
    end if;
  end loop;
end $$;

-- C5. Postflight assertions inside the same transaction (auto-rollback on any mismatch)
do $$
declare
  v_rem_articles integer;
  v_rem_markets integer;
  v_rem_comps integer;
  v_rem_cities integer;
  v_dubai_gal jsonb;
  v_london_gal jsonb;
  v_toronto_gal jsonb;
  v_sf_url text;
  v_sf_man_social text;
  v_expected_dubai_gal0 text := 'https://images.unsplash.com/photo-1546412414-8035e1776c9a?q=80&w=870&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D';
begin
  select count(*) into v_rem_articles
  from public.articles
  where coalesce(featured_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
     or coalesce(og_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
     or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)';

  select count(*) into v_rem_markets
  from public.global_markets
  where coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
     or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)';

  select count(*) into v_rem_comps
  from public.global_market_comparisons
  where coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)';

  select count(*) into v_rem_cities
  from public.global_market_comparison_cities
  where coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)';

  if (v_rem_articles + v_rem_markets + v_rem_comps + v_rem_cities) > 0 then
    raise exception 'Patch 008 postflight failed: remaining offending refs (articles=%, markets=%, comps=%, cities=%)',
      v_rem_articles, v_rem_markets, v_rem_comps, v_rem_cities;
  end if;

  -- Safe nested gallery assertions (jsonb_array_length called ONLY after array check)
  select gallery_images into v_dubai_gal from public.articles where id = '1d3e137a-982a-4fbe-8bcf-f01609defad0'::uuid;
  if v_dubai_gal is null or jsonb_typeof(v_dubai_gal) <> 'array' then
    raise exception 'Patch 008 postflight failed: Dubai gallery_images is not a JSON array';
  else
    if jsonb_array_length(v_dubai_gal) <> 2 then
      raise exception 'Patch 008 postflight failed: Dubai gallery_images length expected 2, got %', jsonb_array_length(v_dubai_gal);
    end if;
    if (v_dubai_gal ->> 0) is distinct from v_expected_dubai_gal0 then
      raise exception 'Patch 008 postflight failed: Dubai gallery_images[0] was unexpectedly altered';
    end if;
    if (v_dubai_gal ->> 1) is distinct from 'https://www.amaanestate.com/images/articles/dubai-al-barari-villa.jpg' then
      raise exception 'Patch 008 postflight failed: Dubai gallery_images[1] mismatch';
    end if;
  end if;

  select gallery_images into v_london_gal from public.articles where id = '04e24f67-cb7f-43ad-8d24-f1da9e69d57b'::uuid;
  if v_london_gal is null or jsonb_typeof(v_london_gal) <> 'array' then
    raise exception 'Patch 008 postflight failed: London gallery_images is not a JSON array';
  else
    if jsonb_array_length(v_london_gal) <> 2 then
      raise exception 'Patch 008 postflight failed: London gallery_images length expected 2, got %', jsonb_array_length(v_london_gal);
    end if;
    if (v_london_gal ->> 0) is distinct from 'https://www.amaanestate.com/images/articles/london-luxury-flats-gallery-vauxhall.jpg'
       or (v_london_gal ->> 1) is distinct from 'https://www.amaanestate.com/images/articles/london-luxury-flats-gallery-south-quay.jpg' then
      raise exception 'Patch 008 postflight failed: London gallery_images values/order mismatch';
    end if;
  end if;

  select gallery_images into v_toronto_gal from public.articles where id = 'c880ed66-f505-4185-880f-c90dc0d1f93a'::uuid;
  if v_toronto_gal is null or jsonb_typeof(v_toronto_gal) <> 'array' then
    raise exception 'Patch 008 postflight failed: Toronto/DC gallery_images is not a JSON array';
  else
    if jsonb_array_length(v_toronto_gal) <> 2 then
      raise exception 'Patch 008 postflight failed: Toronto/DC gallery_images length expected 2, got %', jsonb_array_length(v_toronto_gal);
    end if;
    if (v_toronto_gal ->> 0) is distinct from 'https://www.amaanestate.com/images/articles/toronto-dc-gallery-cabbagetown-toronto.jpg'
       or (v_toronto_gal ->> 1) is distinct from 'https://www.amaanestate.com/images/articles/toronto-dc-gallery-washington-dc.jpg' then
      raise exception 'Patch 008 postflight failed: Toronto/DC gallery_images values/order mismatch';
    end if;
  end if;

  select social_image into v_sf_man_social from public.global_market_comparisons where id = 'f6ecaf3e-3caa-4eff-bd5d-971f41770d9f'::uuid;
  if v_sf_man_social is distinct from 'https://www.amaanestate.com/images/markets/manhattan-residential-skyline.jpg' then
    raise exception 'Patch 008 postflight failed: SF vs Manhattan social_image mismatch: %', coalesce(v_sf_man_social, '<NULL>');
  end if;

  select image_url into v_sf_url from public.global_market_comparison_cities where id = 'f5eb6322-d33b-457a-b60d-d7f2c2c2dd3d'::uuid;
  if v_sf_url is distinct from 'https://www.amaanestate.com/images/markets/san-francisco-residential-hills.jpg' then
    raise exception 'Patch 008 postflight failed: San Francisco city A URL mismatch: %', coalesce(v_sf_url, '<NULL>');
  end if;
end $$;

commit;


-- ----------------------------------------------------------------------------
-- SECTION D: POST-COMMIT READ-ONLY VERIFICATION
-- ----------------------------------------------------------------------------

-- D1. Summary counts (all must equal 0)
select 'remaining_bad_articles' as check_name, count(*) as remaining
from public.articles
where coalesce(featured_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
   or coalesce(og_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
   or coalesce(gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'remaining_bad_markets', count(*)
from public.global_markets
where coalesce(cover_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
   or coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'remaining_bad_comparisons', count(*)
from public.global_market_comparisons
where coalesce(social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'remaining_bad_cities', count(*)
from public.global_market_comparison_cities
where coalesce(image_url, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)';

-- D2. Detailed row/column listing of ANY remaining offending reference (must return 0 rows)
select 'articles' as tbl, a.id, a.slug as label, a.status, 'featured_image' as col, a.featured_image as url
from public.articles a
where coalesce(a.featured_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'articles', a.id, a.slug, a.status, 'og_image', a.og_image
from public.articles a
where coalesce(a.og_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'articles', a.id, a.slug, a.status, 'gallery_images', a.gallery_images::text
from public.articles a
where coalesce(a.gallery_images::text, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_markets', gm.id, gm.country_slug || '/' || gm.slug, gm.status, 'cover_image', gm.cover_image
from public.global_markets gm
where coalesce(gm.cover_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_markets', gm.id, gm.country_slug || '/' || gm.slug, gm.status, 'social_image', gm.social_image
from public.global_markets gm
where coalesce(gm.social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_market_comparisons', c.id, c.slug, c.status, 'social_image', c.social_image
from public.global_market_comparisons c
where coalesce(c.social_image, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
union all
select 'global_market_comparison_cities', ct.id, ct.city_slot || ':' || ct.city_name, cmp.status, 'image_url', ct.image_url
from public.global_market_comparison_cities ct
join public.global_market_comparisons cmp on cmp.id = ct.comparison_id
where coalesce(ct.image_url, '') ~* '(images\.openai\.com|oaidalleapi|plus\.unsplash\.com|premium_photo)'
order by tbl, label, col;


-- ----------------------------------------------------------------------------
-- SECTION E: COMMENTED ROLLBACK TEMPLATE (RESTORES EXACT SECTION B BACKUP JSON)
-- Preserves exact original URLs, gallery order, timestamps, and SQL NULL vs JSON null.
-- ----------------------------------------------------------------------------
/*
begin;

with backup as (
  select '<PASTE_SECTION_B_PATCH008_BACKUP_JSON_HERE>'::jsonb as doc
),
art_rows as (
  select
    (r ->> 'id')::uuid as id,
    r ->> 'featured_image' as featured_image,
    r ->> 'og_image' as og_image,
    case
      when coalesce((r ->> 'gallery_images_is_sql_null')::boolean, false) then null
      else r -> 'gallery_images'
    end as gallery_images,
    (r ->> 'updated_at')::timestamptz as updated_at
  from backup, jsonb_array_elements(doc -> 'articles') as r
)
update public.articles a
set
  featured_image = b.featured_image,
  og_image       = b.og_image,
  gallery_images = b.gallery_images,
  updated_at     = b.updated_at
from art_rows b
where a.id = b.id;

with backup as (
  select '<PASTE_SECTION_B_PATCH008_BACKUP_JSON_HERE>'::jsonb as doc
),
comp_rows as (
  select
    (r ->> 'id')::uuid as id,
    r ->> 'social_image' as social_image,
    (r ->> 'updated_at')::timestamptz as updated_at
  from backup, jsonb_array_elements(doc -> 'global_market_comparisons') as r
)
update public.global_market_comparisons c
set
  social_image = b.social_image,
  updated_at   = b.updated_at
from comp_rows b
where c.id = b.id;

with backup as (
  select '<PASTE_SECTION_B_PATCH008_BACKUP_JSON_HERE>'::jsonb as doc
),
city_rows as (
  select
    (r ->> 'id')::uuid as id,
    r ->> 'image_url' as image_url,
    (r ->> 'updated_at')::timestamptz as updated_at
  from backup, jsonb_array_elements(doc -> 'global_market_comparison_cities') as r
)
update public.global_market_comparison_cities ct
set
  image_url  = b.image_url,
  updated_at = b.updated_at
from city_rows b
where ct.id = b.id;

commit;
*/
