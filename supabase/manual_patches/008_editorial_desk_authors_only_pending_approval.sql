-- ============================================================================
-- AMAAN ESTATE — PATCH 008 (PENDING EXPLICIT APPROVAL)
-- PRIORITY 2 ONLY: REPLACE 4 FICTIONAL AUTHOR PERSONAS WITH
--                  'AMAAN ESTATE Editorial Desk'
-- ============================================================================
-- DO NOT EXECUTE AUTOMATICALLY.
-- Review and run manually in Supabase SQL Editor ONLY after approval.
--
-- WHY THIS FILE EXISTS (vs Patch 007):
--   Patch 007 bundles organizational author remediation together with ~3,060
--   lines of full-body rewrites for 21 evergreen articles. This standalone
--   Patch 008 isolates ONLY the author attribution fix so you can resolve
--   the fictional-author AdSense trust blocker immediately without altering
--   any article content, titles, slugs, excerpts, dates, categories, or
--   unrelated authors.
--
-- SAFETY GUARANTEES:
--   * Zero changes to articles.content, title, slug, excerpt, featured_image,
--     gallery_images, category_id, status, or published_at.
--   * Does NOT overwrite unrelated authors or unrelated NULL author_id rows.
--   * Deletes ONLY the 4 fictional author records AFTER confirming zero
--     remaining articles reference them inside the same transaction.
--   * Wrapped in a single BEGIN ... COMMIT transaction (atomic rollback on
--     any assertion failure).
--   * No invented individuals, qualifications, addresses, or credentials.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY PRE-FLIGHT DIAGNOSTICS
-- Run this first to confirm the exact author/article mapping in production.
-- ----------------------------------------------------------------------------
select
  a.id,
  a.slug,
  a.name,
  a.title,
  a.active,
  count(art.id) as article_count
from public.authors a
left join public.articles art on art.author_id = a.id
group by a.id, a.slug, a.name, a.title, a.active
order by article_count desc, a.slug asc;

select
  art.id,
  art.slug,
  art.status,
  a.slug as author_slug,
  a.name as author_name
from public.articles art
left join public.authors a on a.id = art.author_id
where a.slug in (
  'kenji-takahashi',
  'eleanor-vance',
  'marcus-thorne',
  'nadia-al-mansoor'
)
   or lower(coalesce(a.name, '')) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
order by a.slug asc, art.slug asc;

-- ----------------------------------------------------------------------------
-- SECTION B: TRANSACTIONAL AUTHOR-ONLY REMEDIATION
-- ----------------------------------------------------------------------------
begin;

-- 1. Upsert canonical organizational author 'AMAAN ESTATE Editorial Desk'
insert into public.authors (
  name,
  slug,
  title,
  bio,
  avatar_url,
  email,
  twitter_url,
  linkedin_url,
  active,
  created_at,
  updated_at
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
  true,
  now(),
  now()
)
on conflict (slug) do update set
  name = excluded.name,
  title = excluded.title,
  bio = excluded.bio,
  avatar_url = excluded.avatar_url,
  email = excluded.email,
  twitter_url = excluded.twitter_url,
  linkedin_url = excluded.linkedin_url,
  active = true,
  updated_at = now();

-- 2. Reassign ONLY articles referencing the 4 fictional author records,
--    verify zero remaining references, then remove ONLY those 4 author rows.
do $$
declare
  v_editorial_desk_id uuid;
  v_reassigned_count integer;
  v_remaining_fictional integer;
  v_deleted_authors integer;
  v_published_count integer;
begin
  select id
  into v_editorial_desk_id
  from public.authors
  where slug = 'amaan-estate-editorial-desk'
  limit 1;

  if v_editorial_desk_id is null then
    raise exception 'Patch 008 aborted: AMAAN ESTATE Editorial Desk author record missing after upsert.';
  end if;

  update public.articles
  set
    author_id = v_editorial_desk_id,
    updated_at = now()
  where author_id in (
    select id
    from public.authors
    where slug in (
      'kenji-takahashi',
      'eleanor-vance',
      'marcus-thorne',
      'nadia-al-mansoor'
    )
       or lower(name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
  );
  get diagnostics v_reassigned_count = row_count;
  raise notice 'Patch 008: reassigned % article(s) to AMAAN ESTATE Editorial Desk.', v_reassigned_count;

  -- Safety check: zero articles may still reference any of the 4 fictional authors
  select count(*)
  into v_remaining_fictional
  from public.articles art
  join public.authors a on a.id = art.author_id
  where a.slug in (
    'kenji-takahashi',
    'eleanor-vance',
    'marcus-thorne',
    'nadia-al-mansoor'
  )
     or lower(a.name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)';

  if v_remaining_fictional > 0 then
    raise exception 'Patch 008 aborted: % article(s) still reference fictional author records.', v_remaining_fictional;
  end if;

  -- Delete ONLY the 4 fictional author records
  delete from public.authors
  where slug in (
    'kenji-takahashi',
    'eleanor-vance',
    'marcus-thorne',
    'nadia-al-mansoor'
  )
     or lower(name) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)';
  get diagnostics v_deleted_authors = row_count;
  raise notice 'Patch 008: deleted % fictional author record(s).', v_deleted_authors;

  -- Sanity check: published article count must remain intact
  select count(*)
  into v_published_count
  from public.articles
  where status = 'published';

  if v_published_count < 35 then
    raise exception 'Patch 008 aborted: expected at least 35 published articles, found %.', v_published_count;
  end if;
end $$;

commit;

-- ----------------------------------------------------------------------------
-- SECTION C: READ-ONLY POST-FLIGHT VERIFICATION
-- Expected: 0 fictional authors remain; all 35 published articles point to
--           'amaan-estate-editorial-desk'.
-- ----------------------------------------------------------------------------
select
  a.slug,
  a.name,
  count(art.id) as article_count
from public.authors a
left join public.articles art on art.author_id = a.id
group by a.slug, a.name
order by article_count desc, a.slug asc;

select
  count(*) filter (where art.status = 'published') as published_articles,
  count(*) filter (where art.status = 'published' and a.slug = 'amaan-estate-editorial-desk') as published_on_editorial_desk,
  count(*) filter (
    where a.slug in (
      'kenji-takahashi',
      'eleanor-vance',
      'marcus-thorne',
      'nadia-al-mansoor'
    )
       or lower(coalesce(a.name, '')) ~ '(kenji takahashi|eleanor vance|marcus thorne|nadia al-mansoor)'
  ) as remaining_fictional_articles,
  count(*) filter (where art.status = 'published' and art.author_id is null) as published_unattributed
from public.articles art
left join public.authors a on a.id = art.author_id;
