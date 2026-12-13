-- ============================================================================
-- AMAAN ESTATE (https://www.amaanestate.com)
-- Migration: Social Media Studio (Admin-Controlled Publishing, OAuth & Analytics)
-- Safe and idempotent to run on existing Supabase databases (001-20261114+).
-- Does NOT modify or reset public.social_links or public.site_settings.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Platform Connections (Encrypted server-side tokens; Admin/Editor RLS only)
create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  platform text not null unique check (platform in ('facebook', 'linkedin', 'instagram', 'x')),
  status text not null default 'disconnected' check (
    status in ('disconnected', 'profile_only', 'connected', 'expired', 'error')
  ),
  account_name text,
  account_handle text,
  profile_url text,
  external_account_id text,
  page_id text,
  page_name text,
  granted_scopes text[] not null default '{}'::text[],
  can_publish boolean not null default false,
  access_token_encrypted text,
  refresh_token_encrypted text,
  token_expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  last_verified_at timestamptz,
  last_error text,
  connected_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_social_connections_updated_at on public.social_connections;
create trigger trg_social_connections_updated_at
  before update on public.social_connections
  for each row execute function public.set_updated_at();

alter table public.social_connections enable row level security;

drop policy if exists "Admins and editors manage social connections" on public.social_connections;
create policy "Admins and editors manage social connections"
  on public.social_connections for all
  to authenticated
  using (public.is_admin_or_editor())
  with check (public.is_admin_or_editor());

-- Non-destructive seed of known AMAAN ESTATE destination profiles (only if missing)
insert into public.social_connections (
  platform,
  status,
  account_name,
  account_handle,
  profile_url,
  can_publish,
  metadata
)
values
  (
    'facebook',
    'profile_only',
    'AMAAN ESTATE',
    'amaanestate',
    'https://facebook.com/amaanestate',
    false,
    '{"note":"Public profile URL configured in site social_links; Meta Graph API Page authorization required for direct publishing."}'::jsonb
  ),
  (
    'linkedin',
    'disconnected',
    'Jama Abdulahi',
    'jama-abdulahi-6bb0a7195',
    'https://www.linkedin.com/in/jama-abdulahi-6bb0a7195/',
    false,
    '{"destinationType":"personal_profile","note":"Connect LinkedIn via OAuth 2.0 (openid profile email w_member_social) to inspect permissions and enable direct publishing."}'::jsonb
  ),
  (
    'instagram',
    'disconnected',
    'AMAAN ESTATE',
    'amaanestate',
    'https://instagram.com/amaanestate',
    false,
    '{"planned":true}'::jsonb
  ),
  (
    'x',
    'disconnected',
    'AMAAN ESTATE',
    'amaanestate',
    null,
    false,
    '{"planned":true}'::jsonb
  )
on conflict (platform) do nothing;

-- 2. Social Posts (Campaign & Source Record Anchor)
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('article', 'market_report', 'comparison')),
  source_id text not null,
  source_slug text not null,
  source_title text not null,
  source_url text not null,
  source_updated_at text,
  source_content_hash text,
  utm_source text not null default 'social',
  utm_medium text not null default 'social',
  utm_campaign text not null default '',
  utm_content text not null default '',
  image_url text,
  image_alt text,
  status text not null default 'draft' check (
    status in (
      'draft',
      'ready_for_review',
      'approved',
      'scheduled_manually',
      'shared_manually',
      'published_manually',
      'scheduled',
      'publishing',
      'published',
      'partially_published',
      'failed',
      'cancelled'
    )
  ),
  scheduled_for timestamptz,
  manual_shared_at timestamptz,
  timezone text not null default 'UTC',
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.social_posts add column if not exists manual_shared_at timestamptz;

do $$
begin
  if exists (select 1 from pg_constraint where conname = 'social_posts_status_check') then
    alter table public.social_posts drop constraint social_posts_status_check;
  end if;
  alter table public.social_posts add constraint social_posts_status_check check (
    status in (
      'draft',
      'ready_for_review',
      'approved',
      'scheduled_manually',
      'shared_manually',
      'published_manually',
      'scheduled',
      'publishing',
      'published',
      'partially_published',
      'failed',
      'cancelled'
    )
  );
end $$;

create index if not exists idx_social_posts_status_schedule
  on public.social_posts (status, scheduled_for);

create index if not exists idx_social_posts_source
  on public.social_posts (source_type, source_id);

drop trigger if exists trg_social_posts_updated_at on public.social_posts;
create trigger trg_social_posts_updated_at
  before update on public.social_posts
  for each row execute function public.set_updated_at();

alter table public.social_posts enable row level security;

drop policy if exists "Admins and editors manage social posts" on public.social_posts;
create policy "Admins and editors manage social posts"
  on public.social_posts for all
  to authenticated
  using (public.is_admin_or_editor())
  with check (public.is_admin_or_editor());

-- 3. Per-Platform Social Post Variants (Distinct Facebook, LinkedIn, & Planned Slots)
create table if not exists public.social_post_variants (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  platform text not null check (platform in ('facebook', 'linkedin', 'instagram', 'x')),
  enabled boolean not null default true,
  headline text not null default '',
  body text not null default '',
  short_description text not null default '',
  verified_facts jsonb not null default '[]'::jsonb,
  hashtags text[] not null default '{}'::text[],
  cta text not null default '',
  target_url text not null default '',
  image_url text,
  image_alt text,
  platform_status text not null default 'draft' check (
    platform_status in (
      'draft',
      'ready_for_review',
      'approved',
      'scheduled_manually',
      'shared_manually',
      'published_manually',
      'scheduled',
      'publishing',
      'published',
      'failed',
      'manual_ready',
      'manual_shared',
      'cancelled'
    )
  ),
  external_post_id text,
  external_post_url text,
  idempotency_key text not null unique,
  published_at timestamptz,
  manual_shared_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, platform)
);

alter table public.social_post_variants add column if not exists manual_shared_at timestamptz;

do $$
begin
  if exists (select 1 from pg_constraint where conname = 'social_post_variants_platform_status_check') then
    alter table public.social_post_variants drop constraint social_post_variants_platform_status_check;
  end if;
  alter table public.social_post_variants add constraint social_post_variants_platform_status_check check (
    platform_status in (
      'draft',
      'ready_for_review',
      'approved',
      'scheduled_manually',
      'shared_manually',
      'published_manually',
      'scheduled',
      'publishing',
      'published',
      'failed',
      'manual_ready',
      'manual_shared',
      'cancelled'
    )
  );
end $$;

create index if not exists idx_social_post_variants_post
  on public.social_post_variants (post_id);

drop trigger if exists trg_social_post_variants_updated_at on public.social_post_variants;
create trigger trg_social_post_variants_updated_at
  before update on public.social_post_variants
  for each row execute function public.set_updated_at();

alter table public.social_post_variants enable row level security;

drop policy if exists "Admins and editors manage social post variants" on public.social_post_variants;
create policy "Admins and editors manage social post variants"
  on public.social_post_variants for all
  to authenticated
  using (public.is_admin_or_editor())
  with check (public.is_admin_or_editor());

-- 4. Social Publishing Audit Logs
create table if not exists public.social_publish_logs (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.social_posts(id) on delete set null,
  variant_id uuid references public.social_post_variants(id) on delete set null,
  platform text not null check (platform in ('facebook', 'linkedin', 'instagram', 'x', 'system')),
  action text not null,
  status text not null check (status in ('success', 'failed', 'skipped', 'info')),
  request_summary jsonb not null default '{}'::jsonb,
  response_summary jsonb not null default '{}'::jsonb,
  error_message text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_social_publish_logs_created_at
  on public.social_publish_logs (created_at desc);

alter table public.social_publish_logs enable row level security;

drop policy if exists "Admins and editors view social publish logs" on public.social_publish_logs;
create policy "Admins and editors view social publish logs"
  on public.social_publish_logs for all
  to authenticated
  using (public.is_admin_or_editor())
  with check (public.is_admin_or_editor());

-- 5. Social Analytics Snapshots (Real API metrics only when authorized; never fabricated)
create table if not exists public.social_analytics_snapshots (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.social_posts(id) on delete cascade,
  variant_id uuid references public.social_post_variants(id) on delete cascade,
  platform text not null check (platform in ('facebook', 'linkedin', 'instagram', 'x')),
  external_post_id text,
  impressions integer,
  clicks integer,
  reactions integer,
  comments integer,
  shares integer,
  ga4_sessions integer,
  metrics_available boolean not null default false,
  source_label text not null default 'not_connected',
  raw_payload jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now()
);

create index if not exists idx_social_analytics_snapshots_fetched_at
  on public.social_analytics_snapshots (fetched_at desc);

alter table public.social_analytics_snapshots enable row level security;

drop policy if exists "Admins and editors manage social analytics snapshots" on public.social_analytics_snapshots;
create policy "Admins and editors manage social analytics snapshots"
  on public.social_analytics_snapshots for all
  to authenticated
  using (public.is_admin_or_editor())
  with check (public.is_admin_or_editor());
