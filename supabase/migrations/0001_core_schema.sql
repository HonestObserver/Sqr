-- 0001_core_schema.sql
-- Sqr core identity, membership, and workspace schema.
-- Ledger identity (group_members.id) is separate from auth identity (auth.users.id).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.rail_code as enum (
  'upi', 'venmo', 'cashapp', 'paypal', 'sepa_epc', 'pix', 'paynow'
);

create type public.org_plan as enum ('free', 'commercial');

create type public.org_role as enum ('owner', 'admin', 'treasurer', 'auditor', 'member');

create type public.group_type as enum ('group', 'direct');

create type public.member_status as enum ('active', 'placeholder', 'left', 'deleted');

create type public.split_type as enum ('equal', 'exact', 'percentage', 'shares');

create type public.settlement_mode as enum ('simplified', 'pairwise');

-- ---------------------------------------------------------------------------
-- profiles (mirrors auth.users; PII lives here)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  avatar_url text,
  default_currency char(3) not null default 'INR',
  dpdp_consent_version text,
  dpdp_consent_at timestamptz,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- payment_handles (global, multi-rail ready)
-- ---------------------------------------------------------------------------
create table public.payment_handles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  rail public.rail_code not null,
  handle_value text not null,
  display_label text,
  country_code char(2) not null default 'IN',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index payment_handles_one_default_per_rail
  on public.payment_handles (profile_id, rail)
  where is_default = true;

create index payment_handles_profile_idx on public.payment_handles (profile_id);

-- ---------------------------------------------------------------------------
-- organizations & organization_members (Commercial tier ready)
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  plan public.org_plan not null default 'free',
  gstin text,
  brand_color text,
  logo_url text,
  require_utr boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.organization_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.org_role not null,
  primary key (org_id, profile_id)
);

create index organization_members_profile_idx
  on public.organization_members (profile_id);

-- ---------------------------------------------------------------------------
-- groups
-- ---------------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete set null,
  name text not null,
  type public.group_type not null default 'group',
  invite_code text not null unique,
  base_currency char(3) not null default 'INR',
  default_settlement_mode public.settlement_mode not null default 'simplified',
  is_archived boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index groups_org_idx on public.groups (org_id);

-- ---------------------------------------------------------------------------
-- group_members (the true ledger identity)
-- ---------------------------------------------------------------------------
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  display_name text not null,
  status public.member_status not null default 'active',
  is_admin boolean not null default false,
  joined_at timestamptz not null default now(),
  claimed_at timestamptz
);

create unique index group_members_one_profile_per_group
  on public.group_members (group_id, profile_id)
  where profile_id is not null;

create index group_members_profile_idx
  on public.group_members (profile_id)
  where profile_id is not null;

create index group_members_group_idx on public.group_members (group_id);
