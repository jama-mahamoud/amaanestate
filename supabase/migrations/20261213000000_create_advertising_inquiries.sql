-- ============================================================================
-- AMAAN ESTATE (https://www.amaanestate.com)
-- Migration: Advertising & Commercial Partnership Inquiries
-- Safe and idempotent to run on existing Supabase databases.
-- Does NOT modify or delete any existing tables or records.
-- ============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.advertising_inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  company_name text not null,
  business_email text not null,
  website_url text,
  country text not null,
  service_interest text not null check (
    service_interest in (
      'featured_business',
      'sponsored_article',
      'featured_property',
      'market_research',
      'custom_partnership'
    )
  ),
  estimated_budget text not null,
  campaign_details text not null,
  status text not null default 'new' check (
    status in ('new', 'reviewing', 'quoted', 'accepted', 'declined', 'archived')
  ),
  quoted_amount text not null default '',
  admin_notes text not null default '',
  source_path text not null default '/advertise',
  submission_fingerprint text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_advertising_inquiries_status_created
  on public.advertising_inquiries (status, created_at desc);

create index if not exists idx_advertising_inquiries_email_created
  on public.advertising_inquiries (lower(business_email), created_at desc);

create index if not exists idx_advertising_inquiries_fingerprint_created
  on public.advertising_inquiries (submission_fingerprint, created_at desc);

drop trigger if exists trg_advertising_inquiries_updated_at on public.advertising_inquiries;
create trigger trg_advertising_inquiries_updated_at
  before update on public.advertising_inquiries
  for each row execute function public.set_updated_at();

alter table public.advertising_inquiries enable row level security;

drop policy if exists "Public can submit validated advertising inquiries" on public.advertising_inquiries;
create policy "Public can submit validated advertising inquiries"
  on public.advertising_inquiries for insert
  to anon, authenticated
  with check (
    char_length(trim(full_name)) >= 2
    and char_length(trim(company_name)) >= 2
    and business_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    and char_length(trim(country)) >= 2
    and char_length(trim(estimated_budget)) >= 2
    and char_length(trim(campaign_details)) >= 10
    and status = 'new'
  );

drop policy if exists "Only admins and editors can read advertising inquiries" on public.advertising_inquiries;
create policy "Only admins and editors can read advertising inquiries"
  on public.advertising_inquiries for select
  to authenticated
  using (public.is_admin_or_editor());

drop policy if exists "Only admins and editors can update advertising inquiries" on public.advertising_inquiries;
create policy "Only admins and editors can update advertising inquiries"
  on public.advertising_inquiries for update
  to authenticated
  using (public.is_admin_or_editor())
  with check (public.is_admin_or_editor());

drop policy if exists "Only admins can delete advertising inquiries" on public.advertising_inquiries;
create policy "Only admins can delete advertising inquiries"
  on public.advertising_inquiries for delete
  to authenticated
  using (public.is_admin());
